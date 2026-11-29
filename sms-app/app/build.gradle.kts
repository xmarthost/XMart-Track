// XMart SMS: sends the SMS alerts of an XMart Track server from this phone's SIM.
// versionName comes from sms-app/VERSION; versionCode from -PversionCode (the GitHub build number).
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val appVersion = rootProject.file("VERSION").readText().trim()
val appVersionCode = (findProperty("versionCode") as String?)?.toIntOrNull() ?: 1

android {
    namespace = "site.xmarttrack.sms"
    compileSdk = 35

    defaultConfig {
        applicationId = "site.xmarttrack.sms"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersion
    }

    signingConfigs {
        create("release") {
            // fixed key in the repository: every build can update the previous one in place
            storeFile = rootProject.file("xmart-sms.keystore")
            storePassword = "xmartsms"
            keyAlias = "xmartsms"
            keyPassword = "xmartsms"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
