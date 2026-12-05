plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val firebaseApiKey = providers.gradleProperty("FIREBASE_API_KEY")
    .orElse(providers.environmentVariable("FIREBASE_API_KEY"))
    .getOrElse("")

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
        buildConfigField("String", "ADMIN_API_BASE_URL", "\"https://discover.nexaurenstory.com/api/v1/discover\"")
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

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}
