package br.com.se7.meuponto;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JsPromptResult;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "sistema-escolar-ten-mu.vercel.app";
    private static final String URL = "https://" + HOST + "/index.html";
    private static final String GPS_REQUEST = "SE7_POINT_GPS_V1";
    private static final int LOCATION_PERMISSION = 41;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private JsPromptResult pending;
    private CancellationSignal cancellation;
    private final Runnable timeout = () -> finishLocation("");

    private static boolean trusted(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setFitsSystemWindows(true);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " SE7MeuPonto/1");
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                return request.isForMainFrame() && !trusted(request.getUrl().toString());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsPrompt(WebView view, String url, String message,
                    String defaultValue, JsPromptResult result) {
                if (!GPS_REQUEST.equals(message) || !trusted(url) || !trusted(web.getUrl())) return false;
                if (pending != null) { result.confirm(""); return true; }
                pending = result;
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    locate();
                } else {
                    requestPermissions(new String[] {Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_PERMISSION);
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(URL);
    }

    private void locate() {
        LocationManager manager = getSystemService(LocationManager.class);
        if (manager == null || !manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            finishLocation("");
            return;
        }
        cancellation = new CancellationSignal();
        handler.postDelayed(timeout, 9000);
        try {
            manager.getCurrentLocation(LocationManager.GPS_PROVIDER, cancellation, getMainExecutor(), location -> {
                if (location == null || location.isFromMockProvider() || !location.hasAccuracy()) {
                    finishLocation("");
                    return;
                }
                try {
                    JSONObject result = new JSONObject();
                    result.put("latitude", location.getLatitude());
                    result.put("longitude", location.getLongitude());
                    result.put("accuracy", location.getAccuracy());
                    result.put("capturedAt", location.getTime());
                    finishLocation(result.toString());
                } catch (org.json.JSONException error) {
                    finishLocation("");
                }
            });
        } catch (SecurityException | IllegalArgumentException error) {
            finishLocation("");
        }
    }

    private void finishLocation(String value) {
        handler.removeCallbacks(timeout);
        if (cancellation != null) cancellation.cancel();
        cancellation = null;
        JsPromptResult result = pending;
        pending = null;
        if (result != null) result.confirm(trusted(web.getUrl()) ? value : "");
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != LOCATION_PERMISSION || pending == null) return;
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            locate();
        } else {
            finishLocation("");
        }
    }

    @Override public void onDestroy() {
        finishLocation("");
        web.destroy();
        super.onDestroy();
    }
}
