package site.xmarttrack.sms

import android.app.Application

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        Push.init(this)
    }
}
