package site.xmarttrack.app

import android.content.Context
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
      if (XmVoice.chosen(applicationContext, data)) XmVoice.speak(applicationContext, data)
      return
    }
    super.onMessageReceived(remoteMessage)
  }
}

object XmVoice {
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
    if (!url.isNullOrBlank() && play(url)) return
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
