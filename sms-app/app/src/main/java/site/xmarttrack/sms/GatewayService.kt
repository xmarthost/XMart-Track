package site.xmarttrack.sms

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Runs in the background (with a small permanent notification): asks the server for SMS to send,
 * sends them from this phone's SIM and reports the results. The server holds each request open for
 * up to 25 seconds, so an alert is sent within a second or two of happening.
 */
class GatewayService : Service() {

    @Volatile
    private var running = false
    private var worker: Thread? = null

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
            worker = Thread(::loop, "xmart-sms").also { it.start() }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        worker?.interrupt()
        instance = null
        super.onDestroy()
    }

    private fun online(): Boolean {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return true
        val network = cm.activeNetwork ?: return false
        return cm.getNetworkCapabilities(network) != null
    }

    private fun loop() {
        val prefs = Prefs(this)
        val api = Api(prefs)
        val power = getSystemService(PowerManager::class.java)
        val wakeLock = power?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "XMartSMS:send")
        var failures = 0
        while (running) {
            try {
                if (!online()) {
                    status(prefs, "Waiting for internet…")
                    sleep(10_000)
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
                if (jobs.isNotEmpty()) {
                    wakeLock?.acquire(60_000)
                    try {
                        jobs.forEach { SmsSender.send(this, it.phone, it.message, it.id) }
                    } finally {
                        if (wakeLock?.isHeld == true) wakeLock.release()
                    }
                }
                status(prefs, null)
            } catch (e: InterruptedException) {
                break
            } catch (e: Exception) {
                failures += 1
                prefs.lastError = e.message ?: e.toString()
                status(prefs, prefs.lastError)
                // wrong token: no point asking every few seconds
                val wait = if (e is Api.AuthException) 60_000L else minOf(60_000L, 3_000L * failures)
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
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("XMart SMS is sending alerts")
            .setContentText(text)
            .setContentIntent(open)
            .setOngoing(true)
            .build()
    }

    companion object {
        private const val CHANNEL = "gateway"
        private const val NOTIFICATION_ID = 1
        private val lock = Any()

        @Volatile
        private var instance: GatewayService? = null

        val isRunning: Boolean get() = instance != null

        fun start(context: Context) {
            context.startForegroundService(Intent(context, GatewayService::class.java))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, GatewayService::class.java))
        }

        /** a new result is waiting: report it now instead of after the long poll */
        fun wake() {
            synchronized(lock) { (lock as Object).notifyAll() }
        }
    }
}
