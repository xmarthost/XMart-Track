package site.xmarttrack.sms

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.telephony.SmsManager

/** The phone network's answer for each SMS: sent (left the phone) and delivered (reached the number). */
class SmsResultReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val key = intent.getStringExtra(EXTRA_KEY) ?: return
        val serverId = intent.getLongExtra(EXTRA_SERVER_ID, 0)
        when (intent.action) {
            ACTION_SENT -> {
                if (resultCode == Activity.RESULT_OK) {
                    History.update(context, key, History.STATUS_SENT, "")
                    if (serverId > 0) Reports.add(context, Reports.Report(serverId, History.STATUS_SENT, ""))
                } else {
                    SmsSender.fail(context, key, serverId, errorText(resultCode))
                }
            }
            ACTION_DELIVERED -> {
                // the delivery report carries the network status in a PDU; reaching here means it arrived
                History.update(context, key, History.STATUS_DELIVERED, "")
                if (serverId > 0) Reports.add(context, Reports.Report(serverId, History.STATUS_DELIVERED, ""))
            }
        }
    }

    private fun errorText(code: Int): String = when (code) {
        SmsManager.RESULT_ERROR_NO_SERVICE -> "No mobile signal"
        SmsManager.RESULT_ERROR_RADIO_OFF -> "Phone in airplane mode / SIM off"
        SmsManager.RESULT_ERROR_NULL_PDU -> "Message could not be built"
        SmsManager.RESULT_ERROR_LIMIT_EXCEEDED -> "Android SMS limit: you pressed Deny (or the limit was reached)"
        124, 122, 102 /* modem: generic error, access barred, network reject */ ->
            "SIM network refused the SMS (code $code): check this SIM's balance / SMS package or operator block"
        120, 128 /* SIM absent, subscription not available */ ->
            "Chosen SIM is not in the phone (code $code)"
        SmsManager.RESULT_ERROR_SHORT_CODE_NOT_ALLOWED, SmsManager.RESULT_ERROR_SHORT_CODE_NEVER_ALLOWED ->
            "Short code not allowed"
        SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "Network refused the SMS (balance / SMS package?)"
        else -> "SMS failed (code $code)"
    }

    companion object {
        const val ACTION_SENT = "site.xmarttrack.sms.SENT"
        const val ACTION_DELIVERED = "site.xmarttrack.sms.DELIVERED"
        const val EXTRA_KEY = "key"
        const val EXTRA_SERVER_ID = "serverId"
    }
}
