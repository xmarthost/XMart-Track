package site.xmarttrack.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

// XMart voice alerts: the server sends a separate data-only message (xmSpeakUr / xmSpeakHi / xmSpeakEn) for the
// alerts the user chose in Me -> Voice alerts; the phone speaks it, also when the app is closed. Every other
// message goes to Expo's notification handling as before.
class XmVoiceMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    if (data.containsKey("xmSpeakUr") || data.containsKey("xmSpeakEn")) {
      // every voice alert, road alerts too: only the vehicles chosen on this phone (Voice alerts -> My vehicles)
      if (XmVoice.chosen(applicationContext, data) && XmVoice.first(applicationContext, data)) {
        if (!data["xmMapsUrl"].isNullOrBlank()) XmVoice.mapsNotice(applicationContext, data)
        // the phone's own rules: silent, vibrate or Do Not Disturb = no voice; a late alert is not spoken
        if (XmVoice.soundAllowed(applicationContext) && XmVoice.onTime(remoteMessage.sentTime)) XmVoice.speak(applicationContext, data)
      }
      return
    }
    super.onMessageReceived(remoteMessage)
  }
}

object XmVoice {
  // the phone on silent / vibrate, or Do Not Disturb on: no voice (as with any other sound)
  fun soundAllowed(context: Context): Boolean {
    return try {
      val audio = context.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
      if (audio.ringerMode != android.media.AudioManager.RINGER_MODE_NORMAL) return false
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val filter = manager.currentInterruptionFilter
      filter == NotificationManager.INTERRUPTION_FILTER_ALL || filter == NotificationManager.INTERRUPTION_FILTER_UNKNOWN
    } catch (e: Exception) {
      true
    }
  }

  // spoken only within a minute of the server sending it (the ignition went on / off just now); later is pointless
  private const val MAX_LATE_MS = 90_000L

  // Firebase's own send time (not the VPS clock). A phone whose clock is set wrong by hand (over 10 minutes off)
  // must not lose every alert: then the message's 60-second lifetime at Firebase is the only limit.
  fun onTime(sentTime: Long): Boolean {
    if (sentTime <= 0) return true
    val late = System.currentTimeMillis() - sentTime
    if (late < -CLOCK_WRONG_MS || late > CLOCK_WRONG_MS) return true
    return late <= MAX_LATE_MS
  }

  private const val CLOCK_WRONG_MS = 10 * 60_000L

  // the same alert arriving again (Firebase can deliver a message twice) is spoken once
  @Synchronized
  fun first(context: Context, data: Map<String, String>): Boolean {
    val key = data["xmKey"] ?: return true
    return try {
      val prefs = context.getSharedPreferences("xm_voice", Context.MODE_PRIVATE)
      val seen = (prefs.getString("keys", "") ?: "").split(",").filter { it.isNotEmpty() }
      if (seen.contains(key)) return false
      prefs.edit().putString("keys", (seen.takeLast(49) + key).joinToString(",")).apply()
      true
    } catch (e: Exception) {
      true
    }
  }

  // the vehicles chosen on this phone (app: Voice alerts -> My vehicles), per account; no choice = all vehicles
  fun chosen(context: Context, data: Map<String, String>): Boolean {
    val device = data["xmDeviceId"]?.toLongOrNull() ?: return true
    val user = data["xmUserId"] ?: return true
    return try {
      val file = java.io.File(context.filesDir, "voice-cars.json")
      if (!file.exists()) return true
      val all = org.json.JSONObject(file.readText())
      val ids = all.optJSONArray(user) ?: return true
      (0 until ids.length()).any { ids.optLong(it) == device }
    } catch (e: Exception) {
      true
    }
  }

  private const val CHANNEL = "xm_alerts"

  // a visible notification with a "Google Maps" button (e.g. the other route before a jam); tapping it opens the link
  fun mapsNotice(context: Context, data: Map<String, String>) {
    try {
      val url = data["xmMapsUrl"] ?: return
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.getNotificationChannel(CHANNEL) == null) {
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Vehicle alerts", NotificationManager.IMPORTANCE_HIGH))
      }
      val english = data["xmSpeakLang"] == "en"
      val text = (if (english) data["xmSpeakEn"] else data["xmSpeakUr"]) ?: data["xmSpeakEn"] ?: data["xmSpeakUr"] ?: ""
      val title = data["xmTitle"]?.takeIf { it.isNotBlank() } ?: "XMart Track"
      val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val id = (System.currentTimeMillis() % Int.MAX_VALUE).toInt()
      val tap = PendingIntent.getActivity(
        context, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      var icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      if (icon == 0) icon = context.applicationInfo.icon
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, CHANNEL)
      } else {
        @Suppress("DEPRECATION") Notification.Builder(context).setPriority(Notification.PRIORITY_HIGH)
      }
      builder
        .setSmallIcon(icon)
        .setContentTitle(title)
        .setContentText(text)
        .setStyle(Notification.BigTextStyle().bigText(text))
        .setAutoCancel(true)
        .setContentIntent(tap)
        .addAction(Notification.Action.Builder(Icon.createWithResource(context, icon), "Google Maps", tap).build())
      manager.notify("xm-road", id, builder.build())
    } catch (e: Exception) {
      // a notice only; the voice still speaks
    }
  }

  private val urdu = Locale("ur", "PK")
  private val hindi = Locale("hi", "IN")

  private fun usable(tts: TextToSpeech, locale: Locale): Boolean {
    val result = tts.isLanguageAvailable(locale)
    return result >= TextToSpeech.LANG_AVAILABLE
  }

  // runs on the Firebase worker thread: waits (at most 25 s) until the sentence was spoken so Android does not
  // stop the app's process in the middle
  // the administrator's online Urdu voice (Google / Microsoft): the server made the MP3, the phone plays it.
  // Returns false when it could not be played, then the phone's own voice speaks instead.
  private fun play(url: String): Boolean {
    val done = CountDownLatch(1)
    var ok = false
    val player = MediaPlayer()
    try {
      player.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
      )
      player.setDataSource(url)
      player.setOnCompletionListener { ok = true; done.countDown() }
      player.setOnErrorListener { _, _, _ -> done.countDown(); true }
      player.prepare()
      player.start()
      done.await(30, TimeUnit.SECONDS)
      return ok
    } catch (e: Exception) {
      return false
    } finally {
      try { player.release() } catch (e: Exception) {}
    }
  }

  fun speak(context: Context, data: Map<String, String>) {
    val url = data["xmSpeakUrl"]
    // the AI sound; one more try after a short wait (mobile data can drop for a moment) before the phone voice
    if (!url.isNullOrBlank()) {
      if (play(url)) return
      try { Thread.sleep(1500) } catch (e: InterruptedException) {}
      if (play(url)) return
    }
    val ready = CountDownLatch(1)
    val done = CountDownLatch(1)
    var ok = false
    lateinit var tts: TextToSpeech
    tts = TextToSpeech(context) { status ->
      ok = status == TextToSpeech.SUCCESS
      ready.countDown()
    }
    try {
      if (!ready.await(8, TimeUnit.SECONDS) || !ok) return
      val english = data["xmSpeakLang"] == "en"
      // the voice chosen in the app (Voice Alerts screen); its language picks the text
      val chosen = data["xmSpeakVoice"]?.let { name ->
        try { tts.voices?.firstOrNull { it.name == name } } catch (e: Exception) { null }
      }
      if (chosen != null) {
        val lang = chosen.locale.language
        val text = when (lang) {
          "ur" -> data["xmSpeakUr"]
          "hi" -> data["xmSpeakHi"]
          else -> data["xmSpeakEn"]
        }
        if (!text.isNullOrBlank()) {
          tts.voice = chosen
          say(tts, text, done)
          return
        }
      }
      val (locale, text) = when {
        !english && data["xmSpeakUr"] != null && usable(tts, urdu) -> urdu to data["xmSpeakUr"]
        !english && data["xmSpeakHi"] != null && usable(tts, hindi) -> hindi to data["xmSpeakHi"]
        else -> Locale.US to (data["xmSpeakEn"] ?: data["xmSpeakUr"])
      }
      if (text.isNullOrBlank()) return
      tts.language = locale
      say(tts, text, done)
    } finally {
      tts.shutdown()
    }
  }

  private fun say(tts: TextToSpeech, text: String, done: CountDownLatch) {
    tts.setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    )
    tts.setSpeechRate(1.0f)
    tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(utteranceId: String?) {}
      override fun onDone(utteranceId: String?) { if (utteranceId != "xm-pause") done.countDown() }
      @Deprecated("Deprecated in Java")
      override fun onError(utteranceId: String?) { if (utteranceId != "xm-pause") done.countDown() }
    })
    // a short silence first, so the start of the sentence is not cut off
    tts.playSilentUtterance(400, TextToSpeech.QUEUE_ADD, "xm-pause")
    tts.speak(text, TextToSpeech.QUEUE_ADD, Bundle(), "xm" + System.currentTimeMillis())
    done.await(25, TimeUnit.SECONDS)
  }
}
