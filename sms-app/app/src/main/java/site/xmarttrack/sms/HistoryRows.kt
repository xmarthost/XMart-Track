package site.xmarttrack.sms

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** One SMS in the history list (main screen and the full history page). */
object HistoryRows {

    private val green = Color.parseColor("#16A34A")
    private val red = Color.parseColor("#DC2626")
    private val amber = Color.parseColor("#D97706")
    private val accent = Color.parseColor("#0EA5A4")
    private val muted = Color.parseColor("#64748B")

    private fun dp(context: Context, value: Int) = (value * context.resources.displayMetrics.density).toInt()

    private fun text(context: Context, value: String, size: Float, color: Int, bold: Boolean = false) =
        TextView(context).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        }

    fun divider(context: Context) = View(context).apply {
        setBackgroundColor(Color.parseColor("#E2E8F0"))
        layoutParams = LinearLayout.LayoutParams(-1, dp(context, 1))
    }

    fun row(context: Context, entry: History.Entry): View {
        val time = SimpleDateFormat("dd MMM, HH:mm:ss", Locale.getDefault())
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(context, 12), 0, dp(context, 12))
        }
        val top = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        top.addView(text(context, entry.phone, 15f, Color.parseColor("#0F172A"), true).apply {
            layoutParams = LinearLayout.LayoutParams(0, -2, 1f)
        })
        val (caption, color) = when (entry.status) {
            History.STATUS_DELIVERED -> "Delivered ✓✓" to green
            History.STATUS_SENT -> "Sent ✓" to accent
            History.STATUS_FAILED -> "Failed" to red
            else -> "Sending…" to amber
        }
        top.addView(text(context, caption, 12f, color, true).apply {
            setPadding(dp(context, 10), dp(context, 4), dp(context, 10), dp(context, 4))
            background = GradientDrawable().apply {
                setColor(Color.argb(28, Color.red(color), Color.green(color), Color.blue(color)))
                cornerRadius = dp(context, 12).toFloat()
            }
        })
        row.addView(top)
        row.addView(text(context, entry.message, 13.5f, Color.parseColor("#334155")).apply {
            maxLines = 4
            setPadding(0, dp(context, 4), 0, dp(context, 2))
        })
        val meta = time.format(Date(entry.time)) + (if (entry.serverId == 0L) " · test" else "") +
            (if (entry.error.isNotEmpty()) " · ${entry.error}" else "")
        row.addView(text(context, meta, 12f, if (entry.status == History.STATUS_FAILED) red else muted))
        return row
    }
}
