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
        if (data["type"] == "sms" && id > 0 && phone != null && text != null) {
            SmsSender.send(this, phone, text, id)
        }
        // a high-priority push may start the gateway again if the phone had stopped it
        try {
            GatewayService.start(this)
        } catch (_: Exception) {
        }
        GatewayService.kick()
    }
}
