plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val firebaseApiKey = providers.gradleProperty("FIREBASE_API_KEY")
    .orElse(providers.environmentVariable("FIREBASE_API_KEY"))
    .getOrElse("")
val googleWebClientId = providers.gradleProperty("GOOGLE_WEB_CLIENT_ID")
    .orElse(providers.environmentVariable("GOOGLE_WEB_CLIENT_ID"))
    .getOrElse("")

val adminApiBaseUrl = providers.gradleProperty("ADMIN_API_BASE_URL")
    .orElse(providers.environmentVariable("ADMIN_API_BASE_URL"))
    .getOrElse("https://discover.nexaurenstory.com/api/v1/discover")

val releaseStorePath = providers.gradleProperty("NEXAUREN_ADMIN_KEYSTORE_FILE")
    .orElse(providers.environmentVariable("NEXAUREN_ADMIN_KEYSTORE_FILE")).orNull
val releaseStorePassword = providers.gradleProperty("NEXAUREN_ADMIN_KEYSTORE_PASSWORD")
    .orElse(providers.environmentVariable("NEXAUREN_ADMIN_KEYSTORE_PASSWORD")).orNull
val releaseKeyAlias = providers.gradleProperty("NEXAUREN_ADMIN_KEY_ALIAS")
    .orElse(providers.environmentVariable("NEXAUREN_ADMIN_KEY_ALIAS")).orNull
val releaseKeyPassword = providers.gradleProperty("NEXAUREN_ADMIN_KEY_PASSWORD")
    .orElse(providers.environmentVariable("NEXAUREN_ADMIN_KEY_PASSWORD")).orNull
val releaseSigningValues = listOf(releaseStorePath, releaseStorePassword, releaseKeyAlias, releaseKeyPassword)
val hasAnyReleaseSigningValue = releaseSigningValues.any { !it.isNullOrBlank() }
val hasCompleteReleaseSigning = releaseSigningValues.all { !it.isNullOrBlank() }
if (hasAnyReleaseSigningValue && !hasCompleteReleaseSigning) {
    throw GradleException("Release signing is incomplete. Configure all Nexauren Admin signing values.")
}
if (hasCompleteReleaseSigning && !file(releaseStorePath!!).isFile) {
    throw GradleException("The configured Nexauren Admin release keystore file does not exist.")
}

android {
    namespace = "com.nexauren.admin"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.nexauren.admin"
        minSdk = 23
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "FIREBASE_API_KEY", "\"$firebaseApiKey\"")
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"$googleWebClientId\"")
        buildConfigField("String", "ADMIN_API_BASE_URL", "\"$adminApiBaseUrl\"")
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

    signingConfigs {
        create("nexaurenRelease") {
            if (hasCompleteReleaseSigning) {
                storeFile = file(releaseStorePath!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
                storeType = "PKCS12"
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".staging"
            versionNameSuffix = "-staging"
        }
        release {
            isMinifyEnabled = false
            signingConfig = if (hasCompleteReleaseSigning) {
                signingConfigs.getByName("nexaurenRelease")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }
}

dependencies {
    implementation("com.google.android.gms:play-services-auth:21.4.0")
}
