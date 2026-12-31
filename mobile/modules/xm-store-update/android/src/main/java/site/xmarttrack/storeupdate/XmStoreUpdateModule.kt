package site.xmarttrack.storeupdate

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Google Play itself answers whether a newer version of this app is live for this phone (so the app never
// offers an update that Play does not have yet). Works only for an app installed from Google Play.
class XmStoreUpdateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("XmStoreUpdate")

    AsyncFunction("check") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "no app context", null)
        return@AsyncFunction
      }
      try {
        AppUpdateManagerFactory.create(context).appUpdateInfo
          .addOnSuccessListener { info ->
            promise.resolve(
              mapOf(
                "available" to (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE),
                "versionCode" to info.availableVersionCode(),
                "staleDays" to (info.clientVersionStalenessDays() ?: -1)
              )
            )
          }
          .addOnFailureListener { e -> promise.reject("ERR_PLAY_UPDATE", e.message ?: "Play update check failed", e) }
      } catch (e: Exception) {
        promise.reject("ERR_PLAY_UPDATE", e.message ?: "Play update check failed", e)
      }
    }
  }
}
