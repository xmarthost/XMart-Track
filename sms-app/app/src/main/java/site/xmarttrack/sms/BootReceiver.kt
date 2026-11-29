package site.xmarttrack.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Starts the gateway again after the phone restarts or the app is updated. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (Prefs(context).enabled) GatewayService.start(context)
    }
}
