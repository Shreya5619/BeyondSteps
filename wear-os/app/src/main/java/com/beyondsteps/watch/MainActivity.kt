package com.beyondsteps.watch

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.wear.compose.material.Button
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.OutlinedButton
import androidx.wear.compose.material.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState); setContent { WatchApp() } }
    private fun startTracking() { ContextCompat.startForegroundService(this, Intent(this, JourneyService::class.java)) }
    private fun stopTracking() { startService(Intent(this, JourneyService::class.java).setAction(JourneyService.ACTION_STOP)) }

    @Composable private fun WatchApp() {
        val scope = rememberCoroutineScope()
        var code by remember { mutableStateOf("") }
        var session by remember { mutableStateOf(WatchApi.session()) }
        var error by remember { mutableStateOf("") }
        var state by remember { mutableStateOf("Ready") }
        var distance by remember { mutableStateOf(0.0) }
        var stepCount by remember { mutableStateOf(0L) }
        var durationMinutes by remember { mutableStateOf(0L) }
        var recording by remember { mutableStateOf(getSharedPreferences("watch_session", MODE_PRIVATE).getBoolean("recording", false)) }
        var syncing by remember { mutableStateOf(false) }
        val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
            if (result[Manifest.permission.ACCESS_FINE_LOCATION] == true) { startTracking(); recording = true; state = "Recording" } else error = "Location permission is needed to record this walk."
        }
        LaunchedEffect(session?.journeyId) {
            val active = session ?: return@LaunchedEffect
            while (true) {
                try { val status = withContext(Dispatchers.IO) { WatchApi.status(active) }; distance = status.optDouble("distance"); stepCount = status.optLong("steps"); val started = status.optLong("startedAt"); durationMinutes = if (started > 0) ((System.currentTimeMillis() - started) / 60000).coerceAtLeast(0) else 0; recording = getSharedPreferences("watch_session", MODE_PRIVATE).getBoolean("recording", false); state = if (status.optBoolean("arrivedAt")) "Arrival · ${status.optString("verificationStatus", "checked")}" else if (status.optBoolean("ended")) "Tracking stopped" else if (status.optString("state") in listOf("cancelled", "expired", "used")) "Journey ended" else if (recording) "Recording" else "Paired · ready"; if (status.optBoolean("ended") || status.optBoolean("arrivedAt") || status.optString("state") in listOf("cancelled", "expired", "used")) { stopTracking(); recording = false; break } }
                catch (_: Exception) { state = "Recording · sync pending" }
                delay(12000)
            }
        }
        MaterialTheme {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 14.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text("BEYONDSTEPS", color = MaterialTheme.colors.primary, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                Spacer(Modifier.height(7.dp))
                if (session == null) {
                    Text("Pair your walk", fontSize = 19.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(4.dp)); Text("Enter the 6-digit code shown on your phone.", fontSize = 11.sp, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp)); Text(code.padEnd(6, '·'), fontSize = 20.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                    val keys = listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("⌫", "0", "C"))
                    keys.forEach { row -> Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) { row.forEach { key -> Button(modifier = Modifier.width(42.dp).height(34.dp), onClick = { code = when (key) { "C" -> ""; "⌫" -> code.dropLast(1); else -> (code + key).take(6) } }, shape = CircleShape) { Text(key, fontSize = 13.sp) } } } }
                    Spacer(Modifier.height(5.dp))
                    Button(enabled = code.length == 6 && !syncing, onClick = { syncing = true; error = ""; scope.launch { try { val paired = withContext(Dispatchers.IO) { WatchApi.pair(code) }; WatchApi.save(paired); session = paired; code = "" } catch (e: Exception) { error = e.message ?: "Could not pair. Check the code and try again." } finally { syncing = false } } }, shape = CircleShape) { Text(if (syncing) "Connecting…" else "Connect") }
                } else {
                    Text(session!!.title, fontSize = 15.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, maxLines = 2)
                    Spacer(Modifier.height(5.dp)); Text("${"%.2f".format(java.util.Locale.US, distance / 1000)} km", fontSize = 27.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colors.primary)
                    Text("of ${"%.2f".format(java.util.Locale.US, session!!.targetKm)} km", fontSize = 11.sp)
                    Spacer(Modifier.height(4.dp)); Text("$stepCount steps · ${durationMinutes} min", fontSize = 11.sp, textAlign = TextAlign.Center); Text(state, fontSize = 10.sp, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    if (!recording) Button(onClick = { val permissions = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACTIVITY_RECOGNITION); if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS); permissionLauncher.launch(permissions.toTypedArray()) }, shape = CircleShape) { Text("Start journey") }
                    Spacer(Modifier.height(4.dp))
                    OutlinedButton(onClick = { scope.launch { syncing = true; try { withContext(Dispatchers.IO) { WatchApi.disconnect(session!!) }; stopTracking(); WatchApi.clear(); session = null; state = "Disconnected" } catch (e: Exception) { error = e.message ?: "Could not disconnect." } finally { syncing = false } } }, shape = CircleShape) { Text(if (recording) "Switch to phone" else "Disconnect watch") }
                }
                if (error.isNotBlank()) { Spacer(Modifier.height(6.dp)); Text(error, color = MaterialTheme.colors.error, fontSize = 10.sp, textAlign = TextAlign.Center) }
                Spacer(Modifier.height(3.dp)); Text("Keep this app installed and allow location while tracking. Offline samples sync when your watch reconnects.", fontSize = 9.sp, textAlign = TextAlign.Center, color = MaterialTheme.colors.onSurface.copy(alpha = .7f))
            }
        }
    }
}
