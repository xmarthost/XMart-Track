package site.xmarttrack.sms

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** Full history of the SMS sent from this phone: filters, search by number or text, 50 at a time. */
class HistoryActivity : Activity() {

    private val teal = Color.parseColor("#0A4A55")
    private val muted = Color.parseColor("#64748B")
    private lateinit var list: LinearLayout
    private lateinit var filters: LinearLayout
    private var filter: String? = null
    private var query = ""
    private var shown = PAGE

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    private fun text(value: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(color)
        if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.parseColor("#EEF3F6")) }
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(teal)
            setPadding(dp(8), dp(12), dp(16), dp(12))
        }
        header.addView(text("←", 24f, Color.WHITE, true).apply {
            setPadding(dp(12), 0, dp(12), dp(2))
            setOnClickListener { finish() }
        })
        header.addView(text("Sent SMS", 20f, Color.WHITE, true))
        root.addView(header)

        val scroll = ScrollView(this).apply { layoutParams = LinearLayout.LayoutParams(-1, 0, 1f) }
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(16))
            background = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(18).toFloat() }
            layoutParams = LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(12), dp(12), dp(12), dp(24)) }
        }
        val search = EditText(this).apply {
            hint = "Search number or text"
            textSize = 15f
            setSingleLine()
            setPadding(dp(14), dp(10), dp(14), dp(10))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#F8FAFC")); cornerRadius = dp(12).toFloat(); setStroke(dp(1), Color.parseColor("#E2E8F0"))
            }
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
                override fun afterTextChanged(s: Editable?) {
                    query = s?.toString()?.trim()?.lowercase() ?: ""
                    shown = PAGE
                    render()
                }
            })
        }
        card.addView(search)
        filters = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(10), 0, dp(4)) }
        card.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(filters) })
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        card.addView(list)
        scroll.addView(card)
        root.addView(scroll)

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
            header.setPadding(dp(8), dp(12) + top, dp(16), dp(12))
            view.setPadding(0, 0, 0, bottom)
            insets
        }
        setContentView(root)
    }

    override fun onResume() {
        super.onResume()
        History.listener = { render() }
        render()
    }

    override fun onPause() {
        History.listener = null
        super.onPause()
    }

    private fun render() {
        val all = History.all(this)
        filters.removeAllViews()
        listOf(
            null to "All ${all.size}",
            History.STATUS_DELIVERED to "Delivered ${all.count { it.status == History.STATUS_DELIVERED }}",
            History.STATUS_SENT to "Sent ${all.count { it.status == History.STATUS_SENT }}",
            History.STATUS_FAILED to "Failed ${all.count { it.status == History.STATUS_FAILED }}",
        ).forEach { (value, caption) ->
            val active = filter == value
            filters.addView(text(caption, 13f, if (active) Color.WHITE else teal, true).apply {
                setPadding(dp(14), dp(7), dp(14), dp(7))
                background = GradientDrawable().apply {
                    cornerRadius = dp(16).toFloat()
                    setColor(if (active) teal else Color.WHITE)
                    setStroke(dp(1), teal)
                }
                layoutParams = LinearLayout.LayoutParams(-2, -2).apply { rightMargin = dp(8) }
                setOnClickListener { filter = value; shown = PAGE; render() }
            })
        }
        val items = all.filter { filter == null || it.status == filter }
            .filter { query.isEmpty() || it.phone.lowercase().contains(query) || it.message.lowercase().contains(query) }
        list.removeAllViews()
        if (items.isEmpty()) {
            list.addView(text("Nothing here.", 13f, muted).apply { setPadding(0, dp(14), 0, dp(4)) })
            return
        }
        items.take(shown).forEachIndexed { index, entry ->
            if (index > 0) list.addView(HistoryRows.divider(this))
            list.addView(HistoryRows.row(this, entry))
        }
        if (items.size > shown) {
            list.addView(text("Show more (${items.size - shown} older)", 15f, teal, true).apply {
                gravity = Gravity.CENTER
                setPadding(0, dp(14), 0, dp(8))
                setOnClickListener { shown += PAGE; render() }
            })
        }
    }

    companion object {
        private const val PAGE = 50
    }
}
