plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.bhartiedu.portal"          // code package (the word "in" is reserved in Kotlin, so the code lives in com.bhartiedu.portal)
    compileSdk = 34

    defaultConfig {
        applicationId = "in.bhartiedu.portal"   // the app's id on the phone / Play Store
        minSdk = 29                              // Android 10+ (saves PDFs straight to Downloads without extra permission)
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.1")
    implementation("androidx.core:core-splashscreen:1.0.1")
}
