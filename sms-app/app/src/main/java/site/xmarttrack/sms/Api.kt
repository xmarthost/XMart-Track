package site.xmarttrack.sms

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Talks to the XMart Track server: takes waiting SMS and reports what happened to them. */
class Api(private val prefs: Prefs) {

    data class Job(val id: Long, val phone: String, val message: String)

    class AuthException(message: String) : IOException(message)

    private fun open(path: String, method: String, readTimeout: Int): HttpURLConnection {
        val connection = URL(prefs.baseUrl() + path).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 10_000
        connection.readTimeout = readTimeout
        connection.setRequestProperty("Authorization", prefs.token.trim())
        connection.setRequestProperty("Accept", "application/json")
        return connection
    }

    private fun check(connection: HttpURLConnection) {
        val code = connection.responseCode
        if (code == 401) throw AuthException("Wrong gateway token (web: Settings → Integrations → SMS gateway)")
        if (code == 404) throw IOException("Update the XMart Track server: this server does not know the XMart SMS app yet")
        if (code / 100 != 2) {
            val text = connection.errorStream?.bufferedReader()?.use { it.readText() }?.take(200) ?: ""
            throw IOException("Server answered $code $text".trim())
        }
    }

    /** the long-poll request in progress (the watchdog cuts it when the phone left it hanging) */
    @Volatile
    var current: HttpURLConnection? = null

    /** waits up to [waitSeconds] for work on the server */
    fun pending(waitSeconds: Int): List<Job> {
        val connection = open("/api/xmart/sms-gateway/pending?wait=$waitSeconds", "GET", (waitSeconds + 10) * 1000)
        current = connection
        try {
            check(connection)
            val text = connection.inputStream.bufferedReader().use { it.readText() }
            val array = JSONArray(text)
            return (0 until array.length()).map {
                val o = array.getJSONObject(it)
                Job(o.getLong("id"), o.getString("phone"), o.getString("message"))
            }
        } finally {
            current = null
            connection.disconnect()
        }
    }

    /** gives the server this phone's Firebase token; returns whether the server can push */
    fun register(pushToken: String): Boolean {
        val connection = open("/api/xmart/sms-gateway/register", "POST", 20_000)
        try {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(JSONObject().put("token", pushToken).toString().toByteArray()) }
            check(connection)
            val text = connection.inputStream.bufferedReader().use { it.readText() }
            return JSONObject(text).optBoolean("push", false)
        } finally {
            connection.disconnect()
        }
    }

    fun report(reports: List<Reports.Report>) {
        if (reports.isEmpty()) return
        val body = JSONArray()
        reports.forEach {
            body.put(JSONObject().put("id", it.id).put("status", it.status).put("error", it.error))
        }
        val connection = open("/api/xmart/sms-gateway/status", "POST", 20_000)
        try {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
            check(connection)
        } finally {
            connection.disconnect()
        }
    }
}
