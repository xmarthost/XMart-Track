package site.xmarttrack.sms

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.Settings
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * New versions: every XMart SMS build publishes update.json and XMartSMS.apk on the GitHub release
 * "sms-latest". The app checks it when opened, offers the update and installs the downloaded APK.
 */
object Updater {
    private const val RELEASES = "https://github.com/xmarthost/XMart-Track/releases/download"
    private const val RELEASE = "$RELEASES/sms-latest"

    data class Update(val versionCode: Int, val versionName: String, val notes: List<String>)

    /** blocking: call from a background thread */
    fun check(): Update? {
        val connection = URL("$RELEASE/update.json?t=${System.currentTimeMillis()}").openConnection() as HttpURLConnection
        connection.connectTimeout = 15_000
        connection.readTimeout = 15_000
        connection.instanceFollowRedirects = true
        try {
            if (connection.responseCode != 200) return null
            val json = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
            val code = json.optInt("versionCode")
            if (code <= BuildConfig.VERSION_CODE) return null
            val notesArray = json.optJSONArray("notes")
            val notes = (0 until (notesArray?.length() ?: 0)).map { notesArray!!.getString(it) }
                .map { it.replace(Regex("https?://\\S+"), "").trim() }
                .filter { it.isNotEmpty() && !it.lowercase().startsWith("co-authored-by") && !it.lowercase().startsWith("claude-session") }
                .take(6)
            return Update(code, json.optString("versionName"), notes)
        } finally {
            connection.disconnect()
        }
    }

    /** starts the download; returns the download id */
    fun download(context: Context, update: Update): Long {
        // the build's own release (sms-v<code>): its link never changes, unlike sms-latest which GitHub
        // may still serve as the previous file for a few minutes after a new build
        val request = DownloadManager.Request(Uri.parse("$RELEASES/sms-v${update.versionCode}/XMartSMS.apk"))
            .setTitle("XMart SMS ${update.versionName}")
            .setMimeType("application/vnd.android.package-archive")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalFilesDir(
                context, Environment.DIRECTORY_DOWNLOADS, "XMartSMS-${update.versionCode}-${System.currentTimeMillis()}.apk",
            )
        return context.getSystemService(DownloadManager::class.java).enqueue(request)
    }

    /** version code inside a downloaded APK, or 0 when it cannot be read */
    private fun apkVersion(context: Context, path: String?): Long {
        if (path == null) return 0
        val info = context.packageManager.getPackageArchiveInfo(path, 0) ?: return 0
        return info.longVersionCode
    }

    /** null while downloading, true when done (installer opened), false when failed or not newer */
    fun finishIfDone(context: Context, id: Long): Boolean? {
        val manager = context.getSystemService(DownloadManager::class.java)
        manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
            if (!cursor.moveToFirst()) return false
            when (cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))) {
                DownloadManager.STATUS_SUCCESSFUL -> {
                    val local = cursor.getString(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_LOCAL_URI))
                    val path = local?.let { Uri.parse(it).path }
                    val code = apkVersion(context, path)
                    if (code in 1..BuildConfig.VERSION_CODE.toLong()) {
                        return false // an old file came down: do not reinstall the same version
                    }
                    install(context, manager.getUriForDownloadedFile(id))
                    return true
                }
                DownloadManager.STATUS_FAILED -> return false
            }
        }
        return null
    }

    private fun install(context: Context, uri: Uri) {
        if (!context.packageManager.canRequestPackageInstalls()) {
            // Android asks once to allow installing updates from XMart SMS
            context.startActivity(
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
            return
        }
        context.startActivity(
            Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }
}
