package site.xmarttrack.sms

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Receives the SMS pushed by the server (high priority: delivered even when the phone sleeps). */
class PushService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        val prefs = Prefs(this)
        prefs.pushToken = token
        prefs.pushRegistered = ""
        GatewayService.wake()
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val prefs = Prefs(this)
        if (!prefs.enabled) return
        prefs.lastPush = System.currentTimeMillis()
        val data = message.data
        val id = data["id"]?.toLongOrNull() ?: 0L
        val phone = data["phone"]
        val text = data["message"]
        val created = data["created"]?.toLongOrNull() ?: 0L
        // an alert older than 5 minutes (phone was off or offline) is not sent: its time is old news;
        // the server drops it too, so it never comes back by the connection either
        val stale = created > 0 && System.currentTimeMillis() - created > MAX_AGE_MS
        if (data["type"] == "sms" && id > 0 && phone != null && text != null && !stale) {
            SmsSender.send(this, phone, text, id)
        }
        // a high-priority push may start the gateway again if the phone had stopped it
        try {
            GatewayService.start(this)
        } catch (_: Exception) {
        }
        GatewayService.kick()
    }

    companion object {
        const val MAX_AGE_MS = 5 * 60_000L
    }
}
