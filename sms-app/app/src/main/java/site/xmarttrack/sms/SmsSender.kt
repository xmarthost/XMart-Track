package site.xmarttrack.sms

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.SmsManager
import android.telephony.SubscriptionManager

/** Sends one SMS from the chosen SIM; the result comes back to [SmsResultReceiver]. */
object SmsSender {

    private fun smsManager(context: Context, slot: Int): SmsManager {
        val base = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(SmsManager::class.java)
        } else {
            @Suppress("DEPRECATION")
            SmsManager.getDefault()
        }
        if (slot < 0 || context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) {
            return base
        }
        val subscriptions = context.getSystemService(SubscriptionManager::class.java)
        val info = subscriptions?.getActiveSubscriptionInfoForSimSlotIndex(slot) ?: return base
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            base.createForSubscriptionId(info.subscriptionId)
        } else {
            @Suppress("DEPRECATION")
            SmsManager.getSmsManagerForSubscriptionId(info.subscriptionId)
        }
    }

    private var requestCode = 0

    private fun resultIntent(context: Context, action: String, key: String, serverId: Long): PendingIntent {
        val intent = Intent(context, SmsResultReceiver::class.java)
            .setAction(action)
            .putExtra(SmsResultReceiver.EXTRA_KEY, key)
            .putExtra(SmsResultReceiver.EXTRA_SERVER_ID, serverId)
        synchronized(this) { requestCode += 1 }
        return PendingIntent.getBroadcast(
            context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /**
     * Sends [message] to [phone] and writes it into the history. [serverId] is 0 for a test SMS.
     * Returns false (and records the error) when the phone cannot send at all.
     */
    fun send(context: Context, phone: String, message: String, serverId: Long): Boolean {
        val key = if (serverId > 0) "s$serverId" else "t${System.currentTimeMillis()}"
        val now = System.currentTimeMillis()
        val entry = History.Entry(key, serverId, phone, message, now, History.STATUS_SENDING, "", now)
        if (!History.claim(context, entry)) {
            // already sent (it came by push and by the connection): tell the server again, do not resend
            val known = History.find(context, key)
            if (serverId > 0 && known != null && known.status != History.STATUS_SENDING) {
                Reports.add(context, Reports.Report(serverId, known.status, known.error))
            }
            return true
        }
        if (context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            fail(context, key, serverId, "No permission to send SMS: open XMart SMS and allow SMS")
            return false
        }
        return try {
            val manager = smsManager(context, Prefs(context).slot)
            val parts = manager.divideMessage(message)
            val sent = resultIntent(context, SmsResultReceiver.ACTION_SENT, key, serverId)
            val delivered = resultIntent(context, SmsResultReceiver.ACTION_DELIVERED, key, serverId)
            if (parts.size > 1) {
                // the result of the last part stands for the whole message
                val sentList = ArrayList<PendingIntent?>(List(parts.size) { null })
                val deliveredList = ArrayList<PendingIntent?>(List(parts.size) { null })
                sentList[parts.size - 1] = sent
                deliveredList[parts.size - 1] = delivered
                manager.sendMultipartTextMessage(phone, null, parts, sentList, deliveredList)
            } else {
                manager.sendTextMessage(phone, null, message, sent, delivered)
            }
            true
        } catch (e: Exception) {
            fail(context, key, serverId, e.message ?: e.toString())
            false
        }
    }

    fun fail(context: Context, key: String, serverId: Long, error: String) {
        History.update(context, key, History.STATUS_FAILED, error)
        if (serverId > 0) Reports.add(context, Reports.Report(serverId, History.STATUS_FAILED, error))
    }
}
