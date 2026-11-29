package site.xmarttrack.sms

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Results waiting to be told to the server (sent / delivered / failed). Kept on disk so a result is
 * not lost when the internet is down for a moment; the service sends them on its next round.
 */
object Reports {
    data class Report(val id: Long, val status: String, val error: String)

    private val lock = Any()

    private fun prefs(context: Context) = context.getSharedPreferences("xmart_sms_reports", Context.MODE_PRIVATE)

    fun add(context: Context, report: Report) {
        synchronized(lock) {
            val array = JSONArray(prefs(context).getString("list", "[]"))
            array.put(JSONObject().put("id", report.id).put("status", report.status).put("error", report.error))
            prefs(context).edit().putString("list", array.toString()).apply()
        }
        GatewayService.wake()
    }

    /** takes all waiting reports; put them back with [restore] when sending fails */
    fun takeAll(context: Context): List<Report> {
        synchronized(lock) {
            val array = JSONArray(prefs(context).getString("list", "[]"))
            prefs(context).edit().putString("list", "[]").apply()
            return (0 until array.length()).map {
                val o = array.getJSONObject(it)
                Report(o.getLong("id"), o.getString("status"), o.optString("error"))
            }
        }
    }

    fun restore(context: Context, reports: List<Report>) {
        reports.forEach { add(context, it) }
    }
}
