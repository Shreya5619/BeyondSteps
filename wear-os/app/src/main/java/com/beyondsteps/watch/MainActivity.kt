package com.beyondsteps.watch

import android.Manifest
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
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

private val Mint = Color(0xFF9BE8B3)
private val CardGreen = Color(0xFF101A14)
private val RingGray = Color(0xFF414141)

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
        var destinationDistance by remember { mutableStateOf(0) }
        var stepCount by remember { mutableStateOf(0L) }
        var durationMinutes by remember { mutableStateOf(0L) }
        var recording by remember { mutableStateOf(getSharedPreferences("watch_session", MODE_PRIVATE).getBoolean("recording", false)) }
        var syncing by remember { mutableStateOf(false) }
        var status by remember { mutableStateOf<JSONObject?>(null) }
        var coupon by remember { mutableStateOf("") }
        var couponExpires by remember { mutableStateOf(0L) }
        var rewardChecked by remember { mutableStateOf(false) }
        val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
            if (result[Manifest.permission.ACCESS_FINE_LOCATION] == true) { startTracking(); recording = true; state = "Recording" } else error = "Location permission is needed to record this walk."
        }
        LaunchedEffect(session?.journeyId) {
            val active = session ?: return@LaunchedEffect
            rewardChecked = false
            while (true) {
                try {
                    val snapshot = withContext(Dispatchers.IO) { WatchApi.status(active) }
                    status = snapshot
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
                        if (snapshot.optBoolean("simulated")) state = "Simulated arrival · no code"
                        else try {
                            val reward = withContext(Dispatchers.IO) { WatchApi.reward(active) }
                            coupon = reward.optString("code")
                            couponExpires = reward.optLong("expiresAt")
                            state = if (coupon.isNotBlank()) "Reward unlocked" else reward.optString("verificationStatus", "Arrival confirmed")
                        } catch (e: Exception) { state = e.message ?: snapshot.optString("verificationStatus", "Arrival confirmed") }
                    } else if (snapshot.optBoolean("ended")) { state = if (snapshot.optBoolean("simulated")) "Simulated arrival · no code" else "Tracking stopped"; stopTracking(); recording = false }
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
                    ProgressCard(active.title, distance, active.targetKm, progress, state)
                    DirectionCard(status?.optString("nextDirection", "Continue straight") ?: "Continue straight", status?.optInt("nextTurnDistanceM", destinationDistance) ?: destinationDistance, destinationDistance, active.targetKm, distance)
                    if (coupon.isNotBlank()) RewardCard(active.deal, coupon, couponExpires)
                    else if ((status?.optLong("arrivedAt", 0L) ?: 0L) > 0L) RewardCard(active.deal, "", 0L, status?.optString("verificationStatus", "Arrival confirmed") ?: "Arrival confirmed")
                    Text("$stepCount steps · $durationMinutes min", fontSize = 10.sp, textAlign = TextAlign.Center, color = Color.LightGray)
                    Spacer(Modifier.height(3.dp))
                    if (!recording && (status?.optLong("arrivedAt", 0L) ?: 0L) == 0L) Button(modifier = Modifier.fillMaxWidth(.8f).height(32.dp), onClick = { val permissions = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACTIVITY_RECOGNITION); if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS); permissionLauncher.launch(permissions.toTypedArray()) }, shape = CircleShape) { Text("Start journey", fontSize = 11.sp, maxLines = 1, softWrap = false) }
                    OutlinedButton(onClick = { scope.launch { syncing = true; try { withContext(Dispatchers.IO) { WatchApi.disconnect(active) }; stopTracking(); WatchApi.clear(); session = null; state = "Disconnected" } catch (e: Exception) { error = e.message ?: "Could not disconnect." } finally { syncing = false } } }, shape = CircleShape) { Text(if (recording) "Switch to phone" else "Disconnect watch", fontSize = 10.sp) }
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

@Composable private fun RewardCard(deal: String, coupon: String, expiresAt: Long, note: String = "Enjoy your meal!") {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(154.dp).clip(CircleShape).background(CardGreen).border(4.dp, RingGray, CircleShape), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text("✦", fontSize = 27.sp, color = Mint)
                Text(if (coupon.isBlank()) "Arrival confirmed" else "Reward unlocked!", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color.White, textAlign = TextAlign.Center)
                Text(deal, fontSize = 20.sp, color = Mint, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center, maxLines = 2)
                Text(note, fontSize = 11.sp, color = Color.LightGray, textAlign = TextAlign.Center, maxLines = 2)
                if (coupon.isNotBlank()) { Spacer(Modifier.height(4.dp)); Text("COUPON CODE", fontSize = 8.sp, color = Color.LightGray); Text(coupon, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color.White, letterSpacing = 1.sp) }
            }
        }
        Text("Reward completion", fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 3.dp, bottom = 5.dp))
    }
}
