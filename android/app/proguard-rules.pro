# Keep the JavaScript bridge methods called from the web page.
-keepclassmembers class com.bhartiedu.portal.MainActivity$Bridge { @android.webkit.JavascriptInterface <methods>; }
