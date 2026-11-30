package site.xmarttrack.sms

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Runs in the background with a small permanent notification: asks the server for SMS to send (the
 * server holds each request open up to 25 s, so an alert goes out within seconds), sends them from this
 * phone's SIM and reports the results.
 *
 * Screen off: Android puts the CPU and Wi-Fi to sleep, which stopped the connection until the screen
 * came on again. While the gateway runs it now keeps the CPU awake (partial wake lock) and Wi-Fi
 * awake (Wi-Fi lock), reconnects as soon as the network comes back, and an alarm every 10 minutes
 * restarts it if the phone stopped it.
 */
class GatewayService : Service() {

    @Volatile
    private var running = false
    private var worker: Thread? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = buildNotification("Starting…")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        if (!running) {
            running = true
            instance = this
            holdLocks()
            watchNetwork()
            worker = Thread(::loop, "xmart-sms").also { it.start() }
        } else {
            wake() // started again by the watchdog: check now
        }
        scheduleWatchdog(this)
        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // swiped away from recent apps: keep running (the watchdog restarts the service if it was stopped)
        scheduleWatchdog(this)
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        running = false
        worker?.interrupt()
        instance = null
        networkCallback?.let {
            try {
                getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(it)
            } catch (_: Exception) {
            }
        }
        if (wakeLock?.isHeld == true) wakeLock?.release()
        if (wifiLock?.isHeld == true) wifiLock?.release()
        super.onDestroy()
    }

    @Suppress("DEPRECATION", "WakelockTimeout")
    private fun holdLocks() {
        wakeLock = getSystemService(PowerManager::class.java)
            ?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "XMartSMS:gateway")
            ?.apply { setReferenceCounted(false); acquire() }
        val wifi = applicationContext.getSystemService(WifiManager::class.java)
        wifiLock = wifi?.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "XMartSMS:gateway")?.apply { setReferenceCounted(false); acquire() }
    }

    private fun watchNetwork() {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) = wake()
            override fun onLost(network: Network) = wake()
        }
        try {
            cm.registerDefaultNetworkCallback(callback)
            networkCallback = callback
        } catch (_: Exception) {
        }
    }

    private fun online(): Boolean {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return true
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun loop() {
        val prefs = Prefs(this)
        val api = Api(prefs)
        var failures = 0
        while (running) {
            try {
                if (!online()) {
                    prefs.lastError = "No internet on this phone"
                    status(prefs, "Waiting for internet…")
                    sleep(15_000)
                    continue
                }
                // results first, so the server knows what happened even after a network drop
                val reports = Reports.takeAll(this)
                try {
                    api.report(reports)
                } catch (e: Exception) {
                    Reports.restore(this, reports)
                    throw e
                }
                val jobs = api.pending(25)
                prefs.lastContact = System.currentTimeMillis()
                prefs.lastError = ""
                failures = 0
                jobs.forEach { SmsSender.send(this, it.phone, it.message, it.id) }
                status(prefs, null)
            } catch (e: InterruptedException) {
                break
            } catch (e: Exception) {
                failures += 1
                prefs.lastError = e.message ?: e.toString()
                status(prefs, prefs.lastError)
                // wrong token: no point asking every few seconds
                val wait = if (e is Api.AuthException) 60_000L else minOf(30_000L, 2_000L * failures)
                sleep(wait)
            }
        }
    }

    private fun sleep(ms: Long) {
        try {
            synchronized(lock) { (lock as Object).wait(ms) }
        } catch (e: InterruptedException) {
            running = false
        }
    }

    private fun status(prefs: Prefs, error: String?) {
        val time = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
        val sent = History.countToday(this)
        val text = error ?: "Connected · checked $time · $sent SMS today"
        getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, buildNotification(text))
        History.listener?.let { listener -> android.os.Handler(mainLooper).post { listener() } }
    }

    private fun createChannel() {
        val channel = NotificationChannel(CHANNEL, "XMart SMS gateway", NotificationManager.IMPORTANCE_LOW)
        channel.setShowBadge(false)
        getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
    }

    private fun buildNotification(text: String): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
        )
        val builder = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("XMart SMS is sending alerts")
            .setContentText(text)
            .setContentIntent(open)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return builder.build()
    }

    companion object {
        private const val CHANNEL = "gateway"
        private const val NOTIFICATION_ID = 1
        private const val WATCHDOG_MS = 10 * 60_000L
        private val lock = Any()

        @Volatile
        private var instance: GatewayService? = null

        val isRunning: Boolean get() = instance != null

        fun start(context: Context) {
            context.startForegroundService(Intent(context, GatewayService::class.java))
        }

        fun stop(context: Context) {
            cancelWatchdog(context)
            context.stopService(Intent(context, GatewayService::class.java))
        }

        /** a new result is waiting or the network changed: act now instead of after the wait */
        fun wake() {
            synchronized(lock) { (lock as Object).notifyAll() }
        }

        private fun watchdogIntent(context: Context) = PendingIntent.getBroadcast(
            context, 7, Intent(context, KeepAliveReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

        /** wakes the phone every 10 minutes (also in Doze) to check that the gateway still runs */
        fun scheduleWatchdog(context: Context) {
            val alarms = context.getSystemService(AlarmManager::class.java) ?: return
            alarms.setAndAllowWhileIdle(
                AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + WATCHDOG_MS,
                watchdogIntent(context),
            )
        }

        fun cancelWatchdog(context: Context) {
            context.getSystemService(AlarmManager::class.java)?.cancel(watchdogIntent(context))
        }
    }
}
