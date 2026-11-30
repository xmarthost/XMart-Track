package site.xmarttrack.sms

import android.Manifest
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/**
 * Phone settings that decide whether XMart SMS keeps sending with the screen off. Each check says if
 * it is fine and opens the right settings page to fix it.
 */
object Checks {

    data class Check(val title: String, val help: String, val ok: Boolean?, val fix: (Context) -> Unit)

    private fun open(context: Context, vararg intents: Intent) {
        for (intent in intents) {
            try {
                context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            } catch (_: Exception) {
            }
        }
    }

    private fun appDetails(context: Context) =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))

    fun batteryOk(context: Context) =
        context.getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(context.packageName) == true

    /** auto-start / background activity pages of phone makers that stop background apps */
    private fun makerIntents(): List<Intent> {
        val components = listOf(
            // Tecno / Infinix / itel (HiOS, XOS): Phone Master → Auto-start
            "com.transsion.phonemaster" to "com.cyin.himgr.autostart.AutoStartActivity",
            "com.transsion.phonemanager" to "com.itel.autobootmanager.activity.AutoBootMgrActivity",
            "com.transsion.phonemaster" to "com.cyin.himgr.powermanager.views.activity.PowerManagerActivity",
            "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
            "com.coloros.safecenter" to "com.coloros.safecenter.startupapp.StartupAppListActivity",
            "com.oplus.safecenter" to "com.oplus.safecenter.permission.startup.StartupAppListActivity",
            "com.oppo.safe" to "com.oppo.safe.permission.startup.StartupAppListActivity",
            "com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity",
            "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
            "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager",
            "com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
            "com.samsung.android.lool" to "com.samsung.android.sm.ui.battery.BatteryActivity",
        )
        return components.map { (pkg, cls) -> Intent().setComponent(ComponentName(pkg, cls)) }
    }

    fun all(context: Context): List<Check> {
        val list = mutableListOf<Check>()
        list.add(Check(
            "Send SMS permission",
            "Needed to send the alert SMS from this phone's SIM.",
            context.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED,
        ) { open(it, appDetails(it)) })
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val nm = context.getSystemService(NotificationManager::class.java)
            list.add(Check(
                "Notification",
                "The small XMart SMS notification keeps the gateway running.",
                nm?.areNotificationsEnabled() == true,
            ) { open(it, Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, it.packageName), appDetails(it)) })
        }
        list.add(Check(
            "Battery: Unrestricted",
            "Otherwise Android stops the gateway when the screen is off.",
            batteryOk(context),
        ) {
            open(it, Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${it.packageName}")),
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), appDetails(it))
        })
        val cm = context.getSystemService(ConnectivityManager::class.java)
        list.add(Check(
            "Background data",
            "Mobile data / Wi-Fi must stay allowed in the background (Data saver).",
            cm?.restrictBackgroundStatus != ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED,
        ) {
            open(it, Intent(Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS, Uri.parse("package:${it.packageName}")),
                appDetails(it))
        })
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            list.add(Check(
                "Alarms & reminders",
                "Lets XMart SMS wake the phone every 5 minutes to check that it still runs.",
                GatewayService.canUseAlarmClock(context),
            ) {
                open(it, Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${it.packageName}")),
                    appDetails(it))
            })
        }
        list.add(Check(
            "Auto-start & background activity",
            "Tecno / Infinix / Realme / Oppo / Xiaomi / Vivo: allow Auto-start and background activity. Also lock the app in recent apps.",
            null,
        ) {
            // Phone Master (Tecno / Infinix / itel) or the maker's security app, else the app's settings
            val launchers = listOf("com.transsion.phonemaster", "com.transsion.phonemanager", "com.coloros.safecenter",
                "com.oplus.safecenter", "com.miui.securitycenter", "com.iqoo.secure")
                .mapNotNull { pkg -> it.packageManager.getLaunchIntentForPackage(pkg) }
            open(it, *(makerIntents() + launchers + appDetails(it)).toTypedArray())
        })
        return list
    }
}
