// XMart SMS: sends the SMS alerts of an XMart Track server from this phone's SIM.
// versionName comes from sms-app/VERSION; versionCode from -PversionCode (the GitHub build number).
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val appVersion = rootProject.file("VERSION").readText().trim()

// Firebase (instant SMS by push) without the google-services plugin: the values are read from
// app/google-services.json, using the entry for site.xmarttrack.sms when the project has one.
@Suppress("UNCHECKED_CAST")
val firebase: Map<String, String> = run {
    val file = file("google-services.json")
    if (!file.exists()) return@run emptyMap()
    val json = groovy.json.JsonSlurper().parse(file) as Map<String, Any>
    val project = json["project_info"] as Map<String, Any>
    val clients = json["client"] as List<Map<String, Any>>
    val client = clients.firstOrNull {
        ((it["client_info"] as Map<String, Any>)["android_client_info"] as Map<String, Any>)["package_name"] == "site.xmarttrack.sms"
    } ?: clients.first()
    mapOf(
        "projectId" to project["project_id"].toString(),
        "senderId" to project["project_number"].toString(),
        "appId" to (client["client_info"] as Map<String, Any>)["mobilesdk_app_id"].toString(),
        "apiKey" to ((client["api_key"] as List<Map<String, Any>>).first()["current_key"]).toString(),
    )
}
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
        listOf("projectId", "senderId", "appId", "apiKey").forEach {
            buildConfigField("String", "FIREBASE_${it.uppercase()}", "\"${firebase[it] ?: ""}\"")
        }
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

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
}
