package site.xmarttrack.sms

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Every SMS this phone sent for the server (and test SMS), newest first, kept in a small JSON file:
 * number, text, time, status (sending, sent, delivered, failed) and the error.
 */
object History {
    const val MAX = 1000

    data class Entry(
        val key: String,
        val serverId: Long,
        val phone: String,
        val message: String,
        val time: Long,
        var status: String,
        var error: String,
        var updated: Long,
    )

    private val lock = Any()
    private var entries: MutableList<Entry>? = null
    private val main = Handler(Looper.getMainLooper())

    /** the screen listens to show changes at once */
    @Volatile
    var listener: (() -> Unit)? = null

    private fun file(context: Context) = File(context.filesDir, "history.json")

    private fun load(context: Context): MutableList<Entry> {
        entries?.let { return it }
        val list = mutableListOf<Entry>()
        try {
            val f = file(context)
            if (f.exists()) {
                val array = JSONArray(f.readText())
                for (i in 0 until array.length()) {
                    val o = array.getJSONObject(i)
                    list.add(
                        Entry(
                            o.optString("key"), o.optLong("serverId"), o.optString("phone"),
                            o.optString("message"), o.optLong("time"), o.optString("status"),
                            o.optString("error"), o.optLong("updated"),
                        ),
                    )
                }
            }
        } catch (e: Exception) {
            // a damaged file starts a new history
        }
        entries = list
        return list
    }

    private fun save(context: Context, list: List<Entry>) {
        val array = JSONArray()
        list.forEach {
            array.put(
                JSONObject()
                    .put("key", it.key).put("serverId", it.serverId).put("phone", it.phone)
                    .put("message", it.message).put("time", it.time).put("status", it.status)
                    .put("error", it.error).put("updated", it.updated),
            )
        }
        val f = file(context)
        val tmp = File(f.parentFile, "history.tmp")
        tmp.writeText(array.toString())
        tmp.renameTo(f)
    }

    private fun changed() {
        main.post { listener?.invoke() }
    }

    fun add(context: Context, entry: Entry) {
        synchronized(lock) {
            val list = load(context)
            if (list.none { it.key == entry.key }) {
                list.add(0, entry)
                while (list.size > MAX) list.removeAt(list.size - 1)
                save(context, list)
            }
        }
        changed()
    }

    fun update(context: Context, key: String, status: String, error: String) {
        synchronized(lock) {
            val list = load(context)
            val entry = list.firstOrNull { it.key == key } ?: return
            // a late "sent" never replaces "delivered"
            if (entry.status == STATUS_DELIVERED && status == STATUS_SENT) return
            entry.status = status
            entry.error = error
            entry.updated = System.currentTimeMillis()
            save(context, list)
        }
        changed()
    }

    fun all(context: Context): List<Entry> = synchronized(lock) { load(context).toList() }

    fun clear(context: Context) {
        synchronized(lock) {
            val list = load(context)
            list.clear()
            save(context, list)
        }
        changed()
    }

    fun countToday(context: Context, status: String? = null): Int {
        val start = java.util.Calendar.getInstance().apply {
            set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0)
            set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
        }.timeInMillis
        return all(context).count { it.time >= start && (status == null || it.status == status) }
    }

    const val STATUS_SENDING = "sending"
    const val STATUS_SENT = "sent"
    const val STATUS_DELIVERED = "delivered"
    const val STATUS_FAILED = "failed"
}
