package com.beyondsteps.watch

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.location.Location
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.health.services.client.HealthServices
import androidx.health.services.client.data.DataType
import androidx.health.services.client.data.ExerciseConfig
import androidx.health.services.client.data.ExerciseType
import androidx.health.services.client.ExerciseUpdateCallback
import androidx.health.services.client.data.ExerciseUpdate
import androidx.health.services.client.data.ExerciseLapSummary
import androidx.health.services.client.data.Availability
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.location.LocationRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.guava.await
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import kotlin.math.min

class JourneyService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val locationClient by lazy { LocationServices.getFusedLocationProviderClient(this) }
    private val exerciseClient by lazy { HealthServices.getClient(this).exerciseClient }
    private val prefs by lazy { getSharedPreferences("watch_session", MODE_PRIVATE) }
    private var callback: LocationCallback? = null
    private var lastLocation: Location? = null
    private var sequence = 0L
    private var steps = 0L
    private var backoffMs = 5000L
    private var started = false
    private val stepCallback = object : ExerciseUpdateCallback {
        override fun onRegistered() = Unit
        override fun onRegistrationFailed(throwable: Throwable) = Unit
        override fun onExerciseUpdateReceived(update: ExerciseUpdate) {
            update.latestMetrics.getData(DataType.STEPS_TOTAL)?.let { steps = it.total; prefs.edit().putLong("steps", steps).apply() }
        }
        override fun onLapSummaryReceived(lapSummary: ExerciseLapSummary) = Unit
        override fun onAvailabilityChanged(dataType: DataType<*, *>, availability: Availability) = Unit
    }

    override fun onCreate() { super.onCreate(); sequence = prefs.getLong("sequence", 0); steps = prefs.getLong("steps", 0); createChannel(); startForeground(9, notification("Connecting to journey")); prefs.edit().putBoolean("recording", true).apply() }
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopJourney(); return START_NOT_STICKY }
        val session = WatchApi.session() ?: run { stopSelf(); return START_NOT_STICKY }
        if (started) return START_STICKY
        started = true
        scope.launch { startLocations(); launch { beginExercise() }; syncLoop(session) }
        return START_STICKY
    }
    private suspend fun beginExercise() {
        try {
            val capabilities = exerciseClient.getCapabilitiesAsync().await()
            val supported = capabilities.getExerciseTypeCapabilities(ExerciseType.WALKING).supportedDataTypes
            val data = if (DataType.STEPS_TOTAL in supported) setOf(DataType.STEPS_TOTAL) else emptySet()
            if (data.isNotEmpty()) exerciseClient.setUpdateCallback(stepCallback)
            exerciseClient.startExerciseAsync(ExerciseConfig.builder(ExerciseType.WALKING).setDataTypes(data).setIsAutoPauseAndResumeEnabled(false).build()).await()
        } catch (_: Exception) { updateNotification("Location journey active · steps unavailable") }
    }
    @Suppress("MissingPermission")
    private fun startLocations() {
        if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) { updateNotification("Location permission unavailable · tracking paused"); return }
        val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 12000).setMinUpdateIntervalMillis(9000).build()
        callback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) { result.locations.forEach(::enqueue); result.lastLocation?.let { updateNotification("Recording · ${"%.2f".format(Locale.US, prefs.getFloat("distance", 0f) / 1000)} km · $steps steps") } }
        }
        callback?.let { locationClient.requestLocationUpdates(request, it, mainLooper) }
    }
    private fun enqueue(location: Location) {
        val previous = lastLocation
        lastLocation = location
        val distance = (prefs.getFloat("distance", 0f) + if (previous == null) 0f else previous.distanceTo(location)).coerceAtMost(100000f)
        prefs.edit().putFloat("distance", distance).apply()
        sequence++; prefs.edit().putLong("sequence", sequence).apply()
        val time = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date(location.time))
        val sample = JSONObject().put("sampleId", UUID.randomUUID().toString()).put("sequenceNumber", sequence).put("latitude", location.latitude).put("longitude", location.longitude).put("accuracyMeters", location.accuracy.toDouble()).put("timestamp", time).put("cumulativeDistanceMeters", distance.toDouble()).put("cumulativeSteps", steps)
        val queue = JSONArray(prefs.getString("queue", "[]")); queue.put(sample); prefs.edit().putString("queue", queue.toString()).apply()
    }
    private suspend fun syncLoop(session: WatchSession) {
        while (scope.isActive) {
            try {
                val pending = JSONArray(prefs.getString("queue", "[]")); if (pending.length() > 0) {
                    val batch = JSONArray(); for (i in 0 until min(24, pending.length())) batch.put(pending.getJSONObject(i))
                    WatchApi.upload(session, batch)
                    val remaining = JSONArray(); for (i in batch.length() until pending.length()) remaining.put(pending.getJSONObject(i)); prefs.edit().putString("queue", remaining.toString()).apply(); backoffMs = 5000L; updateNotification("Synced · ${pending.length() - batch.length()} queued")
                }
                var status = WatchApi.status(session); if (status.optBoolean("arrivalEligible")) status = WatchApi.arrive(session); sendBroadcast(Intent(ACTION_STATUS).setPackage(packageName).putExtra("distance", status.optDouble("distance")).putExtra("steps", status.optLong("steps")).putExtra("state", status.optString("state")))
                if (status.optBoolean("ended") || status.optBoolean("arrivedAt") || status.optString("state") in listOf("cancelled", "expired", "used")) { stopJourney(); return }
                delay(12000)
            } catch (error: Exception) { if (error is WatchApiFailure && error.status in listOf(401, 403, 409)) { stopJourney(); return }; updateNotification("Recording offline · will retry"); delay(backoffMs); backoffMs = min(backoffMs * 2, 300000L) }
        }
    }
    private fun stopJourney() { prefs.edit().putBoolean("recording", false).apply(); callback?.let { locationClient.removeLocationUpdates(it) }; scope.launch { try { exerciseClient.endExerciseAsync().await(); exerciseClient.clearUpdateCallbackAsync(stepCallback).await() } catch (_: Exception) { } }; stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() }
    private fun createChannel() { if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.watch_channel), NotificationManager.IMPORTANCE_LOW)) }
    private fun notification(text: String): Notification = NotificationCompat.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("BeyondSteps journey").setContentText(text).setOngoing(true).build()
    private fun updateNotification(text: String) { getSystemService(NotificationManager::class.java).notify(9, notification(text)) }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onDestroy() { prefs.edit().putBoolean("recording", false).apply(); callback?.let { locationClient.removeLocationUpdates(it) }; scope.cancel(); super.onDestroy() }
    companion object { const val ACTION_STOP = "com.beyondsteps.watch.STOP"; const val ACTION_STATUS = "com.beyondsteps.watch.STATUS"; const val CHANNEL = "journey_tracking" }
}
