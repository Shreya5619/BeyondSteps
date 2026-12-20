package com.beyondsteps.watch

import android.Manifest
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.res.painterResource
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
import org.json.JSONObject
import com.google.zxing.BarcodeFormat
import com.google.zxing.MultiFormatWriter
import com.google.zxing.EncodeHintType

private val Mint = Color(0xFF9BE8B3)
private val CardGreen = Color(0xFF101A14)
private val RingGray = Color(0xFF414141)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState); setContent { WatchApp() } }
    private fun startTracking() { ContextCompat.startForegroundService(this, Intent(this, JourneyService::class.java)) }
    private fun stopTracking() { stopService(Intent(this, JourneyService::class.java)); getSharedPreferences("watch_session", MODE_PRIVATE).edit().putBoolean("recording", false).apply() }

    @Composable private fun WatchApp() {
        val scope = rememberCoroutineScope()
        var code by remember { mutableStateOf("") }
        var session by remember { mutableStateOf(WatchApi.session()) }
        var error by remember { mutableStateOf("") }
        var state by remember { mutableStateOf("Ready") }
        var distance by remember { mutableStateOf(0.0) }
        var destinationDistance by remember { mutableStateOf(0) }
        var stepCount by remember { mutableStateOf(0L) }
        var durationMinutes by remember { mutableStateOf(0L) }
        var recording by remember { mutableStateOf(getSharedPreferences("watch_session", MODE_PRIVATE).getBoolean("recording", false)) }
        var syncing by remember { mutableStateOf(false) }
        var status by remember { mutableStateOf<JSONObject?>(null) }
        var routeMap by remember { mutableStateOf<androidx.compose.ui.graphics.ImageBitmap?>(null) }
        var routeMapMessage by remember { mutableStateOf("Loading AWS walking route…") }
        var coupon by remember { mutableStateOf("") }
        var couponExpires by remember { mutableStateOf(0L) }
        var rewardChecked by remember { mutableStateOf(false) }
        val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
            if (result[Manifest.permission.ACCESS_FINE_LOCATION] == true && (result[Manifest.permission.ACTIVITY_RECOGNITION] == true || ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACTIVITY_RECOGNITION) == android.content.pm.PackageManager.PERMISSION_GRANTED)) { try { startTracking(); recording = true; state = "GPS starting" } catch (e: Exception) { error = e.message ?: "Could not start tracking" } } else error = "Location and activity permissions are needed to record this walk."
        }
        LaunchedEffect(session?.journeyId) {
            val active = session ?: return@LaunchedEffect
            rewardChecked = false
            var lastMapRefresh = 0L
            while (true) {
                try {
                    val snapshot = withContext(Dispatchers.IO) { WatchApi.status(active) }
                    status = snapshot
                    if (routeMap == null || System.currentTimeMillis() - lastMapRefresh >= 60000) try {
                        val map = withContext(Dispatchers.IO) { WatchApi.map(active) }
                        val bytes = android.util.Base64.decode(map.getString("image"), android.util.Base64.DEFAULT)
                        val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                        if (decoded != null) { routeMap = decoded; routeMapMessage = ""; lastMapRefresh = System.currentTimeMillis() }
                    } catch (e: Exception) { if (routeMap == null) routeMapMessage = if (e is WatchApiFailure && e.status == 404) "Waiting for walking route…" else "Route map unavailable · retrying" }
                    distance = snapshot.optDouble("distance")
                    destinationDistance = snapshot.optInt("destinationDistanceM", 0)
                    stepCount = snapshot.optLong("steps")
                    val started = snapshot.optLong("startedAt")
                    durationMinutes = if (started > 0) ((System.currentTimeMillis() - started) / 60000).coerceAtLeast(0) else 0
                    recording = getSharedPreferences("watch_session", MODE_PRIVATE).getBoolean("recording", false)
                    val arrived = snapshot.optLong("arrivedAt") > 0
                    val terminal = snapshot.optString("state") in listOf("cancelled", "expired", "used")
                    if (arrived && !rewardChecked) {
                        rewardChecked = true
                        stopTracking(); recording = false
                        try {
                            val reward = withContext(Dispatchers.IO) { WatchApi.reward(active) }
                            coupon = reward.optString("code")
                            couponExpires = reward.optLong("expiresAt")
                            state = if (coupon.isNotBlank()) "Reward unlocked" else reward.optString("verificationStatus", "Arrival confirmed")
                        } catch (e: Exception) { state = e.message ?: snapshot.optString("verificationStatus", "Arrival confirmed") }
                    } else if (snapshot.optBoolean("ended")) { state = "Tracking stopped"; stopTracking(); recording = false }
                    else if (terminal) { state = "Journey ended"; stopTracking(); recording = false }
                    else state = if (recording) "GPS active" else "Paired · ready"
                    if (arrived || snapshot.optBoolean("ended") || terminal) break
                } catch (_: Exception) { state = "GPS active · sync pending" }
                delay(12000)
            }
        }
        MaterialTheme {
            Column(Modifier.fillMaxSize().background(Color.Black).verticalScroll(rememberScrollState()).padding(horizontal = 9.dp, vertical = 3.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Image(painter = painterResource(R.drawable.beyondsteps_logo), contentDescription = "BeyondSteps", modifier = Modifier.size(22.dp))
                if (session == null) {
                    Text("Pair your walk", fontSize = 18.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                    Text("Enter the 6-digit code shown on your phone.", fontSize = 10.sp, textAlign = TextAlign.Center)
                    Text(code.padEnd(6, '·'), fontSize = 20.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                    val keys = listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("⌫", "0", "C"))
                    keys.forEach { row -> Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { row.forEach { key -> Button(modifier = Modifier.width(42.dp).height(32.dp), onClick = { code = when (key) { "C" -> ""; "⌫" -> code.dropLast(1); else -> (code + key).take(6) } }, shape = CircleShape) { Text(key, fontSize = 13.sp) } } } }
                    Button(enabled = code.length == 6 && !syncing, onClick = { syncing = true; error = ""; scope.launch { try { val paired = withContext(Dispatchers.IO) { WatchApi.pair(code) }; WatchApi.save(paired); session = paired; code = "" } catch (e: Exception) { error = e.message ?: "Could not pair. Check the code and try again." } finally { syncing = false } } }, shape = CircleShape) { Text(if (syncing) "Connecting…" else "Connect") }
                } else {
                    val active = session!!
                    val progress = (distance / (active.targetKm * 1000.0)).toFloat().coerceIn(0f, 1f)
                    val arrived = (status?.optLong("arrivedAt", 0L) ?: 0L) > 0L
                    if (arrived) {
                        RewardScreen(active.deal, coupon, couponExpires, state, onRefresh = { scope.launch { syncing = true; try { val reward = withContext(Dispatchers.IO) { WatchApi.reward(active) }; coupon = reward.optString("code"); couponExpires = reward.optLong("expiresAt"); error = "" } catch (e: Exception) { error = e.message ?: "Could not refresh coupon" } finally { syncing = false } } })
                    } else {
                        if (!recording) Button(modifier = Modifier.fillMaxWidth(.8f).height(32.dp), onClick = { val permissions = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACTIVITY_RECOGNITION); if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS); permissionLauncher.launch(permissions.toTypedArray()) }, shape = CircleShape) { Text("Start journey", fontSize = 11.sp, maxLines = 1, softWrap = false) }
                        OutlinedButton(modifier = Modifier.fillMaxWidth(.8f).height(32.dp), enabled = !syncing, onClick = { syncing = true; error = ""; scope.launch { try { val result = withContext(Dispatchers.IO) { WatchApi.simulateArrival(active) }; stopTracking(); recording = false; rewardChecked = true; coupon = result.optString("code"); couponExpires = result.optLong("expiresAt"); status = result; state = "Reward unlocked" } catch (e: Exception) { error = e.message ?: "Could not simulate arrival" } finally { syncing = false } } }, shape = CircleShape) { Text("Simulate arrival", fontSize = 10.sp, maxLines = 1, softWrap = false) }
                        ProgressCard(active.title, distance, active.targetKm, progress, state)
                        if (routeMap != null) Image(bitmap = routeMap!!, contentDescription = "Amazon Location map showing the planned walking route", modifier = Modifier.fillMaxWidth(.9f).height(128.dp).clip(RoundedCornerShape(18.dp)))
                        else Text(routeMapMessage, fontSize = 9.sp, color = Color.LightGray, textAlign = TextAlign.Center)
                        DirectionCard(status?.optString("nextDirection", "Continue straight") ?: "Continue straight", status?.optInt("nextTurnDistanceM", destinationDistance) ?: destinationDistance, destinationDistance, active.targetKm, distance)
                        Text("$stepCount steps · $durationMinutes min", fontSize = 10.sp, textAlign = TextAlign.Center, color = Color.LightGray)
                        Spacer(Modifier.height(3.dp))
                        OutlinedButton(onClick = { scope.launch { syncing = true; try { withContext(Dispatchers.IO) { WatchApi.disconnect(active) }; stopTracking(); WatchApi.clear(); session = null; state = "Disconnected" } catch (e: Exception) { error = e.message ?: "Could not disconnect." } finally { syncing = false } } }, shape = CircleShape) { Text(if (recording) "Switch to phone" else "Disconnect watch", fontSize = 10.sp) }
                    }
                }
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colors.error, fontSize = 10.sp, textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable private fun ProgressCard(title: String, distance: Double, targetKm: Double, progress: Float, state: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(176.dp).clip(CircleShape).background(CardGreen).border(4.dp, RingGray, CircleShape), contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(112.dp)) { drawArc(RingGray.copy(alpha = .55f), -90f, 360f, false, style = Stroke(7.dp.toPx())); drawArc(Mint, -90f, 360f * progress, false, style = Stroke(7.dp.toPx(), cap = StrokeCap.Round)) }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(title, fontSize = 12.sp, color = Color.LightGray, maxLines = 1)
                Text("${"%.2f".format(java.util.Locale.US, distance / 1000)}", fontSize = 27.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Text("/ ${"%.1f".format(java.util.Locale.US, targetKm)} km", fontSize = 11.sp, color = Color.LightGray)
                Spacer(Modifier.height(7.dp)); Text("${state.take(23)}", fontSize = 9.sp, color = Mint, maxLines = 1)
            }
        }
        Text("Journey tracking", fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 3.dp, bottom = 5.dp))
    }
}

@Composable private fun DirectionCard(direction: String, turnDistanceM: Int, distanceM: Int, targetKm: Double, distanceWalked: Double) {
    val remaining = (targetKm * 1000 - distanceWalked).coerceAtLeast(0.0)
    val eta = (remaining / 75.0).toInt().coerceAtLeast(1)
    val shownDistance = if (turnDistanceM > 0) turnDistanceM else if (distanceM > 0) distanceM else remaining.toInt()
    val arrow = if (direction.contains("right", true)) "↱" else if (direction.contains("left", true)) "↰" else "↑"
    Column(Modifier.fillMaxWidth().padding(horizontal = 3.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(154.dp).clip(CircleShape).background(CardGreen).border(4.dp, RingGray, CircleShape), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Next direction", fontSize = 12.sp, color = Color.LightGray)
                Text(arrow, fontSize = 35.sp, color = Mint, fontWeight = FontWeight.Bold, lineHeight = 38.sp)
                Text(if (distanceM > 0) "$shownDistance m" else "${(shownDistance / 1000.0).let { "%.1f".format(java.util.Locale.US, it) }} km", fontSize = 25.sp, color = Color.White, fontWeight = FontWeight.Bold)
                Text(direction, fontSize = 12.sp, color = Color.White, maxLines = 1)
                Text("ETA: $eta min", fontSize = 11.sp, color = Color.LightGray)
            }
        }
        Text("Turn-by-turn navigation", fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 3.dp, bottom = 5.dp))
    }
}

private fun couponQr(code: String): androidx.compose.ui.graphics.ImageBitmap {
    val matrix = MultiFormatWriter().encode(code, BarcodeFormat.QR_CODE, 320, 320, mapOf(EncodeHintType.MARGIN to 1))
    val bitmap = Bitmap.createBitmap(matrix.width, matrix.height, Bitmap.Config.ARGB_8888)
    for (y in 0 until matrix.height) for (x in 0 until matrix.width) bitmap.setPixel(x, y, if (matrix[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE)
    return bitmap.asImageBitmap()
}

@Composable private fun RewardScreen(deal: String, coupon: String, expiresAt: Long, state: String, onRefresh: () -> Unit) {
    Text("✦ Reward unlocked!", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Mint, textAlign = TextAlign.Center)
    Text(deal, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Color.White, textAlign = TextAlign.Center)
    if (coupon.isNotBlank()) {
        val qr = remember(coupon) { couponQr(coupon) }
        Image(bitmap = qr, contentDescription = "Coupon QR code for $coupon", modifier = Modifier.size(132.dp).background(Color.White).padding(5.dp))
        Text(coupon.chunked(8).joinToString(" "), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.White, textAlign = TextAlign.Center)
        Text("Valid until ${java.text.SimpleDateFormat("h:mm a", java.util.Locale.getDefault()).format(java.util.Date(expiresAt))}", fontSize = 10.sp, color = Color.LightGray)
        OutlinedButton(modifier = Modifier.height(30.dp), onClick = onRefresh, shape = CircleShape) { Text("Refresh code", fontSize = 10.sp) }
    } else Text(state, fontSize = 11.sp, color = Color.LightGray, textAlign = TextAlign.Center)
}
