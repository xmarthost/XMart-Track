package site.xmarttrack.sms

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging

/**
 * Instant delivery: the server pushes each SMS through Firebase Cloud Messaging (Google Play services
 * keeps that connection for the whole phone, also with the screen off), like the Traccar SMS gateway.
 * The app's own connection stays as the backup.
 */
object Push {

    fun init(context: Context) {
        if (BuildConfig.FIREBASE_APPID.isEmpty() || FirebaseApp.getApps(context).isNotEmpty()) return
        try {
            FirebaseApp.initializeApp(
                context,
                FirebaseOptions.Builder()
                    .setApplicationId(BuildConfig.FIREBASE_APPID)
                    .setApiKey(BuildConfig.FIREBASE_APIKEY)
                    .setProjectId(BuildConfig.FIREBASE_PROJECTID)
                    .setGcmSenderId(BuildConfig.FIREBASE_SENDERID)
                    .build(),
            )
        } catch (e: Exception) {
            Prefs(context).pushError = "Push could not start: ${e.message}"
        }
    }

    /** asks Firebase for this phone's token; it is given to the server by [ensureRegistered] */
    fun refreshToken(context: Context) {
        init(context)
        if (FirebaseApp.getApps(context).isEmpty()) return
        try {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->
                    val prefs = Prefs(context)
                    if (token != prefs.pushToken) prefs.pushToken = token
                    GatewayService.wake()
                }
                .addOnFailureListener { e -> Prefs(context).pushError = "No push token: ${e.message}" }
        } catch (e: Exception) {
            Prefs(context).pushError = "No push token: ${e.message}"
        }
    }

    /** called from the gateway's worker thread: tells the server the token when it changed */
    fun ensureRegistered(context: Context, api: Api) {
        val prefs = Prefs(context)
        val token = prefs.pushToken
        if (token.isEmpty()) {
            refreshToken(context)
            return
        }
        val key = "$token|${prefs.baseUrl()}|${prefs.token}"
        if (prefs.pushRegistered == key) return
        try {
            val serverCanPush = api.register(token)
            prefs.pushRegistered = key
            prefs.pushError = if (serverCanPush) "" else "The server has no Firebase key: push is off, the connection is used"
        } catch (e: Exception) {
            prefs.pushError = "Push not registered yet: ${e.message}"
        }
    }

    fun active(context: Context): Boolean {
        val prefs = Prefs(context)
        return prefs.pushToken.isNotEmpty() && prefs.pushRegistered.startsWith(prefs.pushToken) && prefs.pushError.isEmpty()
    }
}
