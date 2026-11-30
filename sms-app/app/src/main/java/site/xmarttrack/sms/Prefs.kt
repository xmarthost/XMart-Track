package site.xmarttrack.sms

import android.content.Context

/** Settings of the gateway, kept on the phone. */
class Prefs(context: Context) {
    private val prefs = context.getSharedPreferences("xmart_sms", Context.MODE_PRIVATE)

    var server: String
        get() = prefs.getString("server", DEFAULT_SERVER) ?: DEFAULT_SERVER
        set(value) = prefs.edit().putString("server", value).apply()

    var token: String
        get() = prefs.getString("token", "") ?: ""
        set(value) = prefs.edit().putString("token", value).apply()

    /** -1 = phone default SIM, 0 = SIM 1, 1 = SIM 2 */
    var slot: Int
        get() = prefs.getInt("slot", -1)
        set(value) = prefs.edit().putInt("slot", value).apply()

    /** the service should run (also restarted after a reboot) */
    var enabled: Boolean
        get() = prefs.getBoolean("enabled", false)
        set(value) = prefs.edit().putBoolean("enabled", value).apply()

    var lastContact: Long
        get() = prefs.getLong("lastContact", 0)
        set(value) = prefs.edit().putLong("lastContact", value).apply()

    var lastError: String
        get() = prefs.getString("lastError", "") ?: ""
        set(value) = prefs.edit().putString("lastError", value).apply()

    /** server address with https:// and no trailing slash */
    /** Firebase token of this phone and the one the server has (push delivery) */
    var pushToken: String
        get() = prefs.getString("pushToken", "") ?: ""
        set(value) = prefs.edit().putString("pushToken", value).apply()
    var pushRegistered: String
        get() = prefs.getString("pushRegistered", "") ?: ""
        set(value) = prefs.edit().putString("pushRegistered", value).apply()
    var pushError: String
        get() = prefs.getString("pushError", "") ?: ""
        set(value) = prefs.edit().putString("pushError", value).apply()
    var lastPush: Long
        get() = prefs.getLong("lastPush", 0)
        set(value) = prefs.edit().putLong("lastPush", value).apply()

    fun baseUrl(): String {
        var url = server.trim().trimEnd('/')
        if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://$url"
        return url
    }

    companion object {
        const val DEFAULT_SERVER = "https://xmarttrack.site"
    }
}
