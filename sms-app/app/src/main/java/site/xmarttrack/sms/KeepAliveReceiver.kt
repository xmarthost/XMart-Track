package site.xmarttrack.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Watchdog alarm (every 10 minutes, also when the phone sleeps): restarts the gateway if it was stopped. */
class KeepAliveReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (!Prefs(context).enabled) return
        try {
            GatewayService.start(context) // running: it only checks the server right away
        } catch (e: Exception) {
            // Android refused to start it from the background: try again at the next alarm
            Prefs(context).lastError = "Android stopped XMart SMS; allow \"Unrestricted\" battery use"
            GatewayService.scheduleWatchdog(context)
        }
    }
}
