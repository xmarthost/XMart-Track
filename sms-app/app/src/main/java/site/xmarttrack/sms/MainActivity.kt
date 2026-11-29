package site.xmarttrack.sms

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * XMart SMS main screen: connection status, setup (server address, gateway token, SIM), start / stop,
 * test SMS and the history of every SMS sent from this phone.
 */
class MainActivity : Activity() {

    private val teal = Color.parseColor("#0A4A55")
    private val accent = Color.parseColor("#0EA5A4")
    private val muted = Color.parseColor("#64748B")
    private val page = Color.parseColor("#F1F5F9")
    private val green = Color.parseColor("#16A34A")
    private val red = Color.parseColor("#DC2626")
    private val amber = Color.parseColor("#D97706")

    private lateinit var prefs: Prefs
    private lateinit var statusDot: View
    private lateinit var statusText: TextView
    private lateinit var statusDetail: TextView
    private lateinit var startButton: Button
    private lateinit var serverField: EditText
    private lateinit var tokenField: EditText
    private lateinit var historyBox: LinearLayout
    private lateinit var countsText: TextView
    private lateinit var updateBox: LinearLayout
    private val main = Handler(Looper.getMainLooper())
    private val time = SimpleDateFormat("dd MMM, HH:mm:ss", Locale.getDefault())
    private var downloadId = -1L

    private val dp: (Int) -> Int = { (it * resources.displayMetrics.density).toInt() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        setContentView(buildScreen())
        checkForUpdate()
    }

    override fun onResume() {
        super.onResume()
        History.listener = { refresh() }
        refresh()
        ticker.run()
    }

    override fun onPause() {
        History.listener = null
        main.removeCallbacks(ticker)
        super.onPause()
    }

    private val ticker = object : Runnable {
        override fun run() {
            refreshStatus()
            main.postDelayed(this, 5000)
        }
    }

    // ---------------------------------------------------------------- layout helpers

    private fun card(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(14), dp(16), dp(14))
        background = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(16).toFloat() }
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(12), dp(10), dp(12), 0) }
    }

    private fun text(value: String, size: Float = 14f, color: Int = Color.parseColor("#0F172A"), bold: Boolean = false) =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) typeface = Typeface.DEFAULT_BOLD
        }

    private fun button(label: String, color: Int = accent, outline: Boolean = false, onClick: () -> Unit) =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 15f
            setTextColor(if (outline) color else Color.WHITE)
            background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                if (outline) { setColor(Color.WHITE); setStroke(dp(2), color) } else setColor(color)
            }
            layoutParams = LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(10) }
            setOnClickListener { onClick() }
        }

    private fun field(hint: String, value: String, type: Int = InputType.TYPE_CLASS_TEXT) = EditText(this).apply {
        this.hint = hint
        setText(value)
        inputType = type
        textSize = 15f
        setSingleLine()
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4) }
    }

    private fun label(value: String) = text(value, 13f, muted, true).apply {
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) }
    }

    // ---------------------------------------------------------------- screen

    private fun buildScreen(): View {
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(page) }

        // header with the logo
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(teal)
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }
        header.addView(ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(dp(44), dp(44))
        })
        val titles = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), 0, 0, 0)
        }
        titles.addView(text("XMart SMS", 21f, Color.WHITE, true))
        titles.addView(text("Alert SMS from your SIM · v${BuildConfig.VERSION_NAME}", 12.5f, Color.parseColor("#B2E4E4")))
        header.addView(titles)
        root.addView(header)

        val scroll = ScrollView(this).apply { layoutParams = LinearLayout.LayoutParams(-1, 0, 1f) }
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, 0, 0, dp(24)) }
        scroll.addView(content)
        root.addView(scroll)

        // update banner (shown when GitHub has a newer build)
        updateBox = card().apply { visibility = View.GONE }
        content.addView(updateBox)

        // status
        val status = card()
        val statusRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        statusDot = View(this).apply { layoutParams = LinearLayout.LayoutParams(dp(14), dp(14)).apply { rightMargin = dp(10) } }
        statusText = text("", 18f, bold = true)
        statusRow.addView(statusDot)
        statusRow.addView(statusText)
        status.addView(statusRow)
        statusDetail = text("", 13f, muted)
        status.addView(statusDetail)
        countsText = text("", 13f, muted)
        status.addView(countsText)
        startButton = button("Start") { toggle() }
        status.addView(startButton)
        content.addView(status)

        // setup
        val setup = card()
        setup.addView(text("Setup", 16f, bold = true))
        setup.addView(text("From the web panel: Settings → Integrations → SMS gateway → \"XMart SMS app\".", 13f, muted))
        setup.addView(label("Server address"))
        serverField = field("https://xmarttrack.site", prefs.server, InputType.TYPE_TEXT_VARIATION_URI)
        setup.addView(serverField)
        setup.addView(label("Gateway token"))
        tokenField = field("Token from the web panel", prefs.token)
        setup.addView(tokenField)
        setup.addView(label("Send from"))
        val sims = RadioGroup(this).apply { orientation = RadioGroup.HORIZONTAL }
        listOf("Phone default" to -1, "SIM 1" to 0, "SIM 2" to 1).forEach { (name, slot) ->
            sims.addView(RadioButton(this).apply {
                text = name
                id = View.generateViewId()
                isChecked = prefs.slot == slot
                setOnClickListener { prefs.slot = slot }
            })
        }
        setup.addView(sims)
        setup.addView(button("Save", teal, outline = true) { saveSetup(true) })
        setup.addView(button("Keep running in the background (battery)", amber, outline = true) { askBattery() })
        setup.addView(button("Send a test SMS", accent, outline = true) { testSms() })
        content.addView(setup)

        // history
        val history = card()
        val historyHead = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        historyHead.addView(text("Sent SMS", 16f, bold = true).apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
        historyHead.addView(text("Clear", 14f, red, true).apply {
            setPadding(dp(12), dp(6), 0, dp(6))
            setOnClickListener {
                AlertDialog.Builder(this@MainActivity)
                    .setMessage("Clear the SMS history on this phone?")
                    .setPositiveButton("Clear") { _, _ -> History.clear(this@MainActivity) }
                    .setNegativeButton("Cancel", null)
                    .show()
            }
        })
        history.addView(historyHead)
        historyBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        history.addView(historyBox)
        content.addView(history)

        // Android 15 draws behind the status and navigation bars: keep the screen inside them
        root.setOnApplyWindowInsetsListener { view, insets ->
            val top: Int
            val bottom: Int
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
                top = bars.top
                bottom = bars.bottom
            } else {
                @Suppress("DEPRECATION")
                top = insets.systemWindowInsetTop
                @Suppress("DEPRECATION")
                bottom = insets.systemWindowInsetBottom
            }
            header.setPadding(dp(16), dp(14) + top, dp(16), dp(14))
            view.setPadding(0, 0, 0, bottom)
            insets
        }
        return root
    }

    // ---------------------------------------------------------------- actions

    private fun saveSetup(showToast: Boolean): Boolean {
        val server = serverField.text.toString().trim()
        val token = tokenField.text.toString().trim()
        if (server.isEmpty() || token.isEmpty()) {
            Toast.makeText(this, "Enter the server address and the gateway token", Toast.LENGTH_LONG).show()
            return false
        }
        prefs.server = server
        prefs.token = token
        prefs.lastError = ""
        if (showToast) Toast.makeText(this, "Saved", Toast.LENGTH_SHORT).show()
        if (GatewayService.isRunning) { GatewayService.stop(this); GatewayService.start(this) }
        return true
    }

    private val neededPermissions: Array<String>
        get() {
            val list = mutableListOf(Manifest.permission.SEND_SMS, Manifest.permission.READ_PHONE_STATE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) list.add(Manifest.permission.POST_NOTIFICATIONS)
            return list.toTypedArray()
        }

    private fun missingPermissions() = neededPermissions.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }

    private fun toggle() {
        if (GatewayService.isRunning || prefs.enabled) {
            prefs.enabled = false
            GatewayService.stop(this)
            main.postDelayed({ refreshStatus() }, 300)
            return
        }
        if (!saveSetup(false)) return
        val missing = missingPermissions()
        if (missing.isNotEmpty()) {
            requestPermissions(missing.toTypedArray(), REQUEST_START)
            return
        }
        start()
    }

    private fun start() {
        prefs.enabled = true
        GatewayService.start(this)
        main.postDelayed({ refreshStatus() }, 500)
        if (!isIgnoringBattery()) askBattery()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            AlertDialog.Builder(this)
                .setTitle("SMS permission needed")
                .setMessage("XMart SMS sends the alert SMS from this phone. Allow \"SMS\" in the app settings (on Xiaomi also \"Send SMS\" under Other permissions).")
                .setPositiveButton("Open settings") { _, _ ->
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                }
                .setNegativeButton("Later", null)
                .show()
            return
        }
        when (requestCode) {
            REQUEST_START -> start()
            REQUEST_TEST -> testSms()
        }
    }

    private fun isIgnoringBattery() =
        getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(packageName) == true

    private fun askBattery() {
        if (isIgnoringBattery()) {
            Toast.makeText(this, "Already allowed to run in the background", Toast.LENGTH_SHORT).show()
            return
        }
        try {
            startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
        } catch (e: Exception) {
            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        }
    }

    private fun testSms() {
        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(neededPermissions, REQUEST_TEST)
            return
        }
        val input = field("03001234567", "", InputType.TYPE_CLASS_PHONE)
        AlertDialog.Builder(this)
            .setTitle("Test SMS")
            .setMessage("Number to send a test SMS to:")
            .setView(LinearLayout(this).apply { setPadding(dp(20), 0, dp(20), 0); addView(input) })
            .setPositiveButton("Send") { _, _ ->
                val number = input.text.toString().trim()
                if (number.isNotEmpty()) {
                    SmsSender.send(this, number, "XMart SMS test: this phone can send your tracker alerts.", 0)
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    // ---------------------------------------------------------------- status and history

    private fun refresh() {
        refreshStatus()
        refreshHistory()
    }

    private fun refreshStatus() {
        val running = GatewayService.isRunning
        val error = prefs.lastError
        val contact = prefs.lastContact
        val connected = running && error.isEmpty() && System.currentTimeMillis() - contact < 90_000
        val color = when {
            !running -> red
            connected -> green
            else -> amber
        }
        statusDot.background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        statusText.text = when {
            !running -> "Stopped"
            connected -> "Connected · sending alerts"
            else -> "Connecting…"
        }
        statusText.setTextColor(color)
        statusDetail.text = when {
            error.isNotEmpty() -> error
            contact > 0 -> "Last contact with the server: ${time.format(Date(contact))}"
            else -> "Press Start after the setup below."
        }
        countsText.text = "Today: ${History.countToday(this)} SMS · ${History.countToday(this, History.STATUS_FAILED)} failed"
        startButton.text = if (running || prefs.enabled) "Stop" else "Start"
        startButton.background = GradientDrawable().apply {
            cornerRadius = dp(12).toFloat()
            setColor(if (running || prefs.enabled) red else accent)
        }
    }

    private fun refreshHistory() {
        historyBox.removeAllViews()
        val items = History.all(this).take(200)
        if (items.isEmpty()) {
            historyBox.addView(text("No SMS yet. Sent SMS show here with their status.", 13f, muted).apply {
                setPadding(0, dp(10), 0, dp(4))
            })
            return
        }
        items.forEach { entry ->
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, dp(10), 0, dp(10))
            }
            val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            top.addView(text(entry.phone, 15f, bold = true).apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
            val (label, color) = when (entry.status) {
                History.STATUS_DELIVERED -> "Delivered ✓✓" to green
                History.STATUS_SENT -> "Sent ✓" to green
                History.STATUS_FAILED -> "Failed" to red
                else -> "Sending…" to amber
            }
            top.addView(text(label, 13f, color, true))
            row.addView(top)
            row.addView(text(entry.message, 13.5f, Color.parseColor("#334155")).apply { maxLines = 4 })
            val meta = time.format(Date(entry.time)) + (if (entry.serverId == 0L) " · test" else "") +
                (if (entry.error.isNotEmpty()) " · ${entry.error}" else "")
            row.addView(text(meta, 12f, if (entry.status == History.STATUS_FAILED) red else muted))
            historyBox.addView(row)
            historyBox.addView(View(this).apply {
                setBackgroundColor(Color.parseColor("#E2E8F0"))
                layoutParams = LinearLayout.LayoutParams(-1, dp(1))
            })
        }
    }

    // ---------------------------------------------------------------- updates

    private fun checkForUpdate() {
        Thread {
            val update = try { Updater.check() } catch (e: Exception) { null }
            if (update != null) main.post { showUpdate(update) }
        }.start()
    }

    private fun showUpdate(update: Updater.Update) {
        updateBox.removeAllViews()
        updateBox.visibility = View.VISIBLE
        updateBox.addView(text("New version ${update.versionName} available", 16f, teal, true))
        update.notes.forEach { updateBox.addView(text("• $it", 13f, muted)) }
        val action = button("Update now", teal) {}
        action.setOnClickListener {
            action.isEnabled = false
            action.text = "Downloading…"
            downloadId = Updater.download(this, update)
            watchDownload(action)
        }
        updateBox.addView(action)
    }

    private fun watchDownload(action: Button) {
        main.postDelayed({
            when (Updater.finishIfDone(this, downloadId)) {
                null -> watchDownload(action)
                true -> { action.isEnabled = true; action.text = "Install" }
                false -> { action.isEnabled = true; action.text = "Download failed – try again" }
            }
        }, 1000)
    }

    companion object {
        private const val REQUEST_START = 1
        private const val REQUEST_TEST = 2
    }
}
