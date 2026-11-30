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
 * XMart SMS main screen: status with today's counts, the phone settings that keep it working with the
 * screen off, setup (server, gateway token, SIM), test SMS and the history of every SMS sent.
 */
class MainActivity : Activity() {

    private val teal = Color.parseColor("#0A4A55")
    private val tealDark = Color.parseColor("#06343C")
    private val accent = Color.parseColor("#0EA5A4")
    private val ink = Color.parseColor("#0F172A")
    private val muted = Color.parseColor("#64748B")
    private val line = Color.parseColor("#E2E8F0")
    private val page = Color.parseColor("#EEF3F6")
    private val green = Color.parseColor("#16A34A")
    private val red = Color.parseColor("#DC2626")
    private val amber = Color.parseColor("#D97706")

    private lateinit var prefs: Prefs
    private lateinit var statusBadge: TextView
    private lateinit var statusText: TextView
    private lateinit var statusDetail: TextView
    private lateinit var startButton: Button
    private lateinit var sentTile: TextView
    private lateinit var deliveredTile: TextView
    private lateinit var failedTile: TextView
    private lateinit var checksBox: LinearLayout
    private lateinit var checksTitle: TextView
    private lateinit var serverField: EditText
    private lateinit var tokenField: EditText
    private lateinit var historyBox: LinearLayout
    private lateinit var filterRow: LinearLayout
    private lateinit var updateBox: LinearLayout
    private var filter: String? = null
    private val main = Handler(Looper.getMainLooper())
    private val time = SimpleDateFormat("dd MMM, HH:mm:ss", Locale.getDefault())
    private var downloadId = -1L

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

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
        refreshChecks()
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
            main.postDelayed(this, 3000)
        }
    }

    // ---------------------------------------------------------------- building blocks

    private fun rounded(color: Int, radius: Int, stroke: Int = 0, strokeColor: Int = 0) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(radius).toFloat()
        if (stroke > 0) setStroke(dp(stroke), strokeColor)
    }

    private fun card(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(16), dp(16), dp(16))
        background = rounded(Color.WHITE, 18)
        elevation = dp(1).toFloat()
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(14), dp(12), dp(14), 0) }
    }

    private fun text(value: String, size: Float = 14f, color: Int = ink, bold: Boolean = false) =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        }

    private fun title(value: String, sub: String? = null) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        addView(text(value, 17f, bold = true))
        if (sub != null) addView(text(sub, 13f, muted).apply { setPadding(0, dp(2), 0, 0) })
    }

    private fun button(label: String, color: Int = accent, outline: Boolean = false, height: Int = 50, onClick: () -> Unit) =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 15f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            stateListAnimator = null
            setTextColor(if (outline) color else Color.WHITE)
            background = if (outline) rounded(Color.WHITE, 14, 2, color) else rounded(color, 14)
            layoutParams = LinearLayout.LayoutParams(-1, dp(height)).apply { topMargin = dp(12) }
            setOnClickListener { onClick() }
        }

    private fun field(hint: String, value: String, type: Int = InputType.TYPE_CLASS_TEXT) = EditText(this).apply {
        this.hint = hint
        setText(value)
        inputType = type
        textSize = 15f
        setSingleLine()
        setTextColor(ink)
        setPadding(dp(14), dp(12), dp(14), dp(12))
        background = rounded(Color.parseColor("#F8FAFC"), 12, 1, line)
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) }
    }

    private fun label(value: String) = text(value, 13f, muted, true).apply {
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14) }
    }

    private fun tile(parent: LinearLayout, caption: String, color: Int): TextView {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(6), dp(10), dp(6), dp(10))
            background = rounded(Color.parseColor("#F8FAFC"), 14, 1, line)
            layoutParams = LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(4), 0, dp(4), 0) }
        }
        val value = text("0", 22f, color, true).apply { gravity = Gravity.CENTER }
        box.addView(value)
        box.addView(text(caption, 12f, muted).apply { gravity = Gravity.CENTER })
        parent.addView(box)
        return value
    }

    private fun divider() = View(this).apply {
        setBackgroundColor(line)
        layoutParams = LinearLayout.LayoutParams(-1, dp(1))
    }

    // ---------------------------------------------------------------- screen

    private fun buildScreen(): View {
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(page) }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(teal, tealDark))
            setPadding(dp(18), dp(16), dp(18), dp(18))
        }
        header.addView(ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
        })
        val titles = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(12), 0, 0, 0) }
        titles.addView(text("XMart SMS", 22f, Color.WHITE, true))
        titles.addView(text("Alert SMS from your SIM · v${BuildConfig.VERSION_NAME}", 12.5f, Color.parseColor("#B2E4E4")))
        header.addView(titles)
        root.addView(header)

        val scroll = ScrollView(this).apply { layoutParams = LinearLayout.LayoutParams(-1, 0, 1f) }
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(2), 0, dp(28)) }
        scroll.addView(content)
        root.addView(scroll)

        updateBox = card().apply { visibility = View.GONE }
        content.addView(updateBox)

        // status
        val status = card()
        val statusRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        statusBadge = text("", 22f, Color.WHITE, true).apply {
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(dp(52), dp(52)).apply { rightMargin = dp(14) }
        }
        val statusTexts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; layoutParams = LinearLayout.LayoutParams(0, -2, 1f) }
        statusText = text("", 19f, bold = true)
        statusDetail = text("", 13f, muted)
        statusTexts.addView(statusText)
        statusTexts.addView(statusDetail)
        statusRow.addView(statusBadge)
        statusRow.addView(statusTexts)
        status.addView(statusRow)
        val tiles = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14) }
        }
        sentTile = tile(tiles, "Sent today", teal)
        deliveredTile = tile(tiles, "Delivered", green)
        failedTile = tile(tiles, "Failed", red)
        status.addView(tiles)
        startButton = button("Start") { toggle() }
        status.addView(startButton)
        content.addView(status)

        // phone settings for screen off
        val checks = card()
        checksTitle = text("", 17f, bold = true)
        checks.addView(checksTitle)
        checks.addView(text("These settings keep SMS going when the screen is off. Keep the phone on the charger.", 13f, muted)
            .apply { setPadding(0, dp(2), 0, dp(4)) })
        checksBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        checks.addView(checksBox)
        content.addView(checks)

        // setup
        val setup = card()
        setup.addView(title("Setup", "Web panel: Settings → Integrations → SMS gateway → \"XMart SMS app\"."))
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
        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(button("Save", teal, outline = true) { saveSetup(true) }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(50), 1f).apply { topMargin = dp(12); rightMargin = dp(6) }
        })
        actions.addView(button("Test SMS", accent, outline = true) { testSms() }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(50), 1f).apply { topMargin = dp(12); leftMargin = dp(6) }
        })
        setup.addView(actions)
        content.addView(setup)

        // history
        val history = card()
        val head = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        head.addView(text("Sent SMS", 17f, bold = true).apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
        head.addView(text("Clear", 14f, red, true).apply {
            setPadding(dp(12), dp(6), 0, dp(6))
            setOnClickListener {
                AlertDialog.Builder(this@MainActivity)
                    .setMessage("Clear the SMS history on this phone?")
                    .setPositiveButton("Clear") { _, _ -> History.clear(this@MainActivity) }
                    .setNegativeButton("Cancel", null)
                    .show()
            }
        })
        history.addView(head)
        filterRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(8), 0, dp(4))
        }
        history.addView(filterRow)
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
            header.setPadding(dp(18), dp(16) + top, dp(18), dp(18))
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
        if (GatewayService.isRunning) GatewayService.wake()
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
        main.postDelayed({ refreshStatus(); refreshChecks() }, 500)
        if (!Checks.batteryOk(this)) {
            AlertDialog.Builder(this)
                .setTitle("Keep working with the screen off")
                .setMessage("Allow XMart SMS to run without battery limits, otherwise Android stops it when the screen turns off.")
                .setPositiveButton("Allow") { _, _ -> Checks.all(this).first { it.title.startsWith("Battery") }.fix(this) }
                .setNegativeButton("Later", null)
                .show()
        }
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

    // ---------------------------------------------------------------- status, checks, history

    private fun refresh() {
        refreshStatus()
        refreshHistory()
    }

    private fun ago(ms: Long): String {
        val s = (System.currentTimeMillis() - ms) / 1000
        return when {
            s < 5 -> "just now"
            s < 60 -> "$s s ago"
            s < 3600 -> "${s / 60} min ago"
            else -> time.format(Date(ms))
        }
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
        statusBadge.background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        statusBadge.text = when {
            !running -> "■"
            connected -> "✓"
            else -> "…"
        }
        statusText.text = when {
            !running -> "Stopped"
            connected -> "Connected"
            else -> "Connecting…"
        }
        statusText.setTextColor(color)
        statusDetail.text = when {
            !running -> "Press Start to send alert SMS from this phone."
            error.isNotEmpty() -> error
            contact > 0 -> "Sending alerts · last check ${ago(contact)}"
            else -> "Connecting to the server…"
        }
        sentTile.text = History.countToday(this).toString()
        deliveredTile.text = History.countToday(this, History.STATUS_DELIVERED).toString()
        failedTile.text = History.countToday(this, History.STATUS_FAILED).toString()
        val on = running || prefs.enabled
        startButton.text = if (on) "Stop" else "Start"
        startButton.background = rounded(if (on) red else accent, 14)
    }

    private fun refreshChecks() {
        checksBox.removeAllViews()
        val list = Checks.all(this)
        val problems = list.count { it.ok == false }
        checksTitle.text = if (problems == 0) "Screen off: ready ✓" else "Screen off: $problems setting${if (problems > 1) "s" else ""} to fix"
        checksTitle.setTextColor(if (problems == 0) green else amber)
        list.forEach { check ->
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(0, dp(10), 0, dp(10))
            }
            val (mark, color) = when (check.ok) {
                true -> "✓" to green
                false -> "!" to amber
                null -> "?" to muted
            }
            row.addView(text(mark, 15f, Color.WHITE, true).apply {
                gravity = Gravity.CENTER
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
                layoutParams = LinearLayout.LayoutParams(dp(28), dp(28)).apply { rightMargin = dp(12) }
            })
            val texts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; layoutParams = LinearLayout.LayoutParams(0, -2, 1f) }
            texts.addView(text(check.title, 14.5f, bold = true))
            texts.addView(text(check.help, 12.5f, muted))
            row.addView(texts)
            if (check.ok != true) {
                row.addView(text(if (check.ok == null) "Open" else "Fix", 14f, Color.WHITE, true).apply {
                    gravity = Gravity.CENTER
                    setPadding(dp(14), dp(8), dp(14), dp(8))
                    background = rounded(if (check.ok == null) teal else amber, 18)
                    layoutParams = LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(8) }
                    setOnClickListener { check.fix(this@MainActivity) }
                })
            }
            checksBox.addView(row)
        }
    }

    private fun refreshFilters(items: List<History.Entry>) {
        filterRow.removeAllViews()
        listOf(
            null to "All ${items.size}",
            History.STATUS_DELIVERED to "Delivered ${items.count { it.status == History.STATUS_DELIVERED }}",
            History.STATUS_FAILED to "Failed ${items.count { it.status == History.STATUS_FAILED }}",
        ).forEach { (value, caption) ->
            val active = filter == value
            filterRow.addView(text(caption, 13f, if (active) Color.WHITE else teal, true).apply {
                setPadding(dp(14), dp(7), dp(14), dp(7))
                background = if (active) rounded(teal, 16) else rounded(Color.WHITE, 16, 1, teal)
                layoutParams = LinearLayout.LayoutParams(-2, -2).apply { rightMargin = dp(8) }
                setOnClickListener { filter = value; refreshHistory() }
            })
        }
    }

    private fun refreshHistory() {
        historyBox.removeAllViews()
        val all = History.all(this)
        refreshFilters(all)
        val items = all.filter { filter == null || it.status == filter }.take(200)
        if (items.isEmpty()) {
            historyBox.addView(text(if (all.isEmpty()) "No SMS yet. Every SMS sent shows here with its status." else "Nothing here.", 13f, muted)
                .apply { setPadding(0, dp(12), 0, dp(4)) })
            return
        }
        items.forEachIndexed { index, entry ->
            if (index > 0) historyBox.addView(divider())
            val row = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(12), 0, dp(12)) }
            val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            top.addView(text(entry.phone, 15f, bold = true).apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
            val (caption, color) = when (entry.status) {
                History.STATUS_DELIVERED -> "Delivered ✓✓" to green
                History.STATUS_SENT -> "Sent ✓" to accent
                History.STATUS_FAILED -> "Failed" to red
                else -> "Sending…" to amber
            }
            top.addView(text(caption, 12f, color, true).apply {
                setPadding(dp(10), dp(4), dp(10), dp(4))
                background = rounded(Color.argb(28, Color.red(color), Color.green(color), Color.blue(color)), 12)
            })
            row.addView(top)
            row.addView(text(entry.message, 13.5f, Color.parseColor("#334155")).apply { maxLines = 4; setPadding(0, dp(4), 0, dp(2)) })
            val meta = time.format(Date(entry.time)) + (if (entry.serverId == 0L) " · test" else "") +
                (if (entry.error.isNotEmpty()) " · ${entry.error}" else "")
            row.addView(text(meta, 12f, if (entry.status == History.STATUS_FAILED) red else muted))
            historyBox.addView(row)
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
        updateBox.background = rounded(Color.parseColor("#ECFDF5"), 18, 1, Color.parseColor("#A7F3D0"))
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
