package com.beyondsteps.watch

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class WatchSession(val token: String, val deviceId: String, val journeyId: String, val title: String, val targetKm: Double, val deal: String)
class WatchApiFailure(val status: Int, message: String) : IllegalStateException(message)
object WatchApi {
    private val prefs get() = App.instance.getSharedPreferences("watch_session", Context.MODE_PRIVATE)
    fun session(): WatchSession? {
        val token = prefs.getString("token_cipher", null)?.let(SecureTokenStore::decrypt) ?: return null
        return WatchSession(token, prefs.getString("device", "") ?: "", prefs.getString("journey", "") ?: "", prefs.getString("title", "Journey") ?: "Journey", prefs.getFloat("target", 1f).toDouble(), prefs.getString("deal", "Reward unlocked") ?: "Reward unlocked")
    }
    fun save(session: WatchSession) { prefs.edit().putString("token_cipher", SecureTokenStore.encrypt(session.token)).putString("device", session.deviceId).putString("journey", session.journeyId).putString("title", session.title).putString("deal", session.deal).putFloat("target", session.targetKm.toFloat()).apply() }
    fun clear() { prefs.edit().clear().apply() }
    fun pair(code: String): WatchSession {
        val result = request("/pair", "POST", null, JSONObject().put("code", code))
        val journey = result.getJSONObject("journey")
        return WatchSession(result.getString("accessToken"), result.getString("deviceId"), journey.getString("id"), journey.optString("title", "Your walk"), journey.optDouble("targetKm", 1.0), journey.optString("deal", "Reward unlocked"))
    }
    fun status(session: WatchSession): JSONObject = request("/status", "GET", session.token, null)
    fun map(session: WatchSession): JSONObject = request("/map", "GET", session.token, null)
    fun arrive(session: WatchSession): JSONObject = request("/arrive", "POST", session.token, JSONObject())
    fun reward(session: WatchSession): JSONObject = request("/reward", "POST", session.token, JSONObject())
    fun simulateArrival(session: WatchSession): JSONObject = request("/simulate-arrival", "POST", session.token, JSONObject())
    fun disconnect(session: WatchSession) { request("/disconnect", "POST", session.token, JSONObject()) }
    fun upload(session: WatchSession, samples: JSONArray): JSONObject = request("/journeys/${session.journeyId}/samples", "POST", session.token, JSONObject().put("deviceId", session.deviceId).put("samples", samples))
    private fun request(path: String, method: String, token: String?, body: JSONObject?): JSONObject {
        val connection = (URL(BuildConfig.API_BASE_URL.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method; connectTimeout = 7000; readTimeout = 9000; setRequestProperty("Accept", "application/json")
            if (token != null) setRequestProperty("Authorization", "Bearer $token")
            if (body != null) { doOutput = true; setRequestProperty("Content-Type", "application/json"); outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) } }
        }
        try { val code = connection.responseCode; val stream = if (code in 200..299) connection.inputStream else connection.errorStream; val text = stream.bufferedReader().use { it.readText() }; if (code !in 200..299) throw WatchApiFailure(code, JSONObject(text).optString("message", "Request failed")); return JSONObject(text) } finally { connection.disconnect() }
    }
}
