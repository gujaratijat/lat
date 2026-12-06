package com.bhartiedu.portal

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen

class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    /** Opens the phone's file picker for <input type="file"> (Excel import, photos). */
    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val data = r.data
        val result = if (r.resultCode == RESULT_OK && data != null) WebChromeClient.FileChooserParams.parseResult(r.resultCode, data) else null
        fileCallback?.onReceiveValue(result)
        fileCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        web = WebView(this)
        setContentView(web)

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false      // 🔊 word audio
            allowFileAccess = false                       // (file:///android_asset/ still works)
            setSupportZoom(false)
            userAgentString = "$userAgentString BECApp/1.0"
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Bridge(), "AndroidBridge")

        val portalHost = Uri.parse(Config.PORTAL_URL).host
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.scheme == "file" || u.scheme == "blob" || u.scheme == "about" || u.host == portalHost) return false
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (e: Exception) { /* no app for this link */ }
                return true                                // Instagram link, tel:, mailto: ... open outside the app
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) view.loadUrl(Config.OFFLINE_URL)
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, p: WebChromeClient.FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = cb
                return try { pickFile.launch(p.createIntent()); true } catch (e: Exception) { fileCallback = null; false }
            }
        }
        web.setDownloadListener(DownloadListener { url, userAgent, disposition, mime, _ ->
            if (url.startsWith("blob:")) {
                // blobs only exist inside the page: the page itself calls AndroidBridge.saveFile (see js/pdf.js)
                Toast.makeText(this, "Please try the download again from the page", Toast.LENGTH_SHORT).show()
            } else {
                val req = DownloadManager.Request(Uri.parse(url))
                    .setMimeType(mime).addRequestHeader("User-Agent", userAgent)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, URLUtil.guessFileName(url, disposition, mime))
                (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
                Toast.makeText(this, "Downloading...", Toast.LENGTH_SHORT).show()
            }
        })

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(Config.PORTAL_URL)
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }
    override fun onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush() }
    override fun onResume() { super.onResume(); web.onResume() }

    /** Functions the web page can call: window.AndroidBridge.xxx(...) */
    inner class Bridge {
        /** Daily reminder at hour:minute India time. */
        @JavascriptInterface fun setReminder(hour: Int, minute: Int) {
            Reminder.save(this@MainActivity, hour, minute, true)
            Reminder.schedule(this@MainActivity)
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        @JavascriptInterface fun cancelReminder() { Reminder.cancel(this@MainActivity) }

        /** "Try again" button of the offline page. */
        @JavascriptInterface fun retry() { runOnUiThread { web.loadUrl(Config.PORTAL_URL) } }

        /** Saves a file created in the page (the PDF report) into the phone's Downloads folder and opens it. */
        @JavascriptInterface fun saveFile(name: String, mime: String, base64: String) {
            try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: throw IllegalStateException("cannot create file")
                contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Saved in Downloads: $name", Toast.LENGTH_LONG).show()
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                    } catch (e: Exception) { /* no PDF viewer installed: the file is still in Downloads */ }
                }
            } catch (e: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, "Could not save the file", Toast.LENGTH_LONG).show() }
            }
        }
    }
}
