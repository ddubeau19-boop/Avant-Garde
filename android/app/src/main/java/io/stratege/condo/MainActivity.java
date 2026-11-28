package io.stratege.condo;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Coquille Android de l'app web servie par le worker (pga.stratege.io).
 * Le contenu reste en ligne : une mise à jour du worker se voit dans l'app
 * sans republier l'APK.
 */
public class MainActivity extends Activity {

    private static final int REQ_FILE = 1;
    private static final int REQ_CAMERA_PERMISSION = 2;

    private WebView webView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private WebChromeClient.FileChooserParams pendingParams;
    private Uri cameraOutputUri;

    // Les rapports (.docx/.xlsx) sont des liens blob: créés par la page ; le
    // DownloadListener ne peut pas les lire. On les intercepte côté page et on
    // les passe en base64 au pont natif.
    private static final String BLOB_DOWNLOAD_HOOK =
        "(function(){if(window.__csDl)return;window.__csDl=true;" +
        "document.addEventListener('click',function(e){" +
        "var a=e.target&&e.target.closest&&e.target.closest('a[download]');" +
        "if(!a||!a.href||a.href.indexOf('blob:')!==0)return;" +
        "e.preventDefault();var name=a.getAttribute('download')||'fichier';" +
        "fetch(a.href).then(function(r){return r.blob();}).then(function(b){" +
        "var fr=new FileReader();fr.onload=function(){" +
        "var s=String(fr.result);AndroidBridge.save(s.substring(s.indexOf(',')+1),name,b.type||'');};" +
        "fr.readAsDataURL(b);}).catch(function(){AndroidBridge.fail();});" +
        "},true);})();";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0A0A0A);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setCacheMode(isOnline() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new AppClient());
        webView.setWebChromeClient(new AppChrome());
        webView.setDownloadListener((url, ua, disposition, mime, length) -> openExternally(Uri.parse(url)));

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            Uri data = getIntent() != null ? getIntent().getData() : null;
            webView.loadUrl(data != null && BuildConfig.APP_HOST.equals(data.getHost())
                ? data.toString() : BuildConfig.START_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    private boolean isOnline() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        @SuppressWarnings("deprecation") NetworkInfo ni = cm != null ? cm.getActiveNetworkInfo() : null;
        return ni != null && ni.isConnected();
    }

    private void openExternally(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Aucune application pour ouvrir ce lien.", Toast.LENGTH_SHORT).show();
        }
    }

    /* ---------------- Navigation ---------------- */

    private class AppClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme();
            if (("https".equals(scheme) || "http".equals(scheme))
                && BuildConfig.APP_HOST.equals(uri.getHost())) {
                return false; // reste dans l'app
            }
            openExternally(uri); // autres sites, mailto:, tel:…
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            view.getSettings().setCacheMode(isOnline()
                ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(BLOB_DOWNLOAD_HOOK, null);
        }
    }

    /* ---------------- Photos (input type=file) ---------------- */

    private class AppChrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
            pendingFileCallback = callback;
            pendingParams = params;
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_PERMISSION);
            } else {
                launchChooser(true);
            }
            return true;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == REQ_CAMERA_PERMISSION && pendingFileCallback != null) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            launchChooser(granted);
        }
    }

    private void launchChooser(boolean cameraAllowed) {
        Intent camera = null;
        cameraOutputUri = null;
        if (cameraAllowed) {
            try {
                File dir = new File(getCacheDir(), "photos");
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("photos");
                File out = File.createTempFile("photo-", ".jpg", dir);
                cameraOutputUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", out);
                camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                camera.putExtra(MediaStore.EXTRA_OUTPUT, cameraOutputUri);
                camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (IOException e) {
                camera = null;
                cameraOutputUri = null;
            }
        }

        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType("image/*");
        if (pendingParams != null && pendingParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
            pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }

        Intent toLaunch;
        boolean captureOnly = pendingParams != null && pendingParams.isCaptureEnabled();
        if (camera != null && captureOnly) {
            toLaunch = camera; // capture="environment" : appareil photo direct
        } else {
            toLaunch = Intent.createChooser(pick, "Ajouter une photo");
            if (camera != null) toLaunch.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
        }
        try {
            startActivityForResult(toLaunch, REQ_FILE);
        } catch (ActivityNotFoundException e) {
            pendingFileCallback.onReceiveValue(null);
            pendingFileCallback = null;
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE || pendingFileCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                result = new Uri[n];
                for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            } else if (cameraOutputUri != null) {
                result = new Uri[]{cameraOutputUri};
            }
        }
        pendingFileCallback.onReceiveValue(result);
        pendingFileCallback = null;
        pendingParams = null;
    }

    /* ---------------- Téléchargement des rapports ---------------- */

    private class Bridge {
        @JavascriptInterface
        public void save(String base64, String name, String mime) {
            runOnUiThread(() -> saveDownload(base64, name, mime));
        }

        @JavascriptInterface
        public void fail() {
            runOnUiThread(() -> Toast.makeText(MainActivity.this,
                "Téléchargement impossible.", Toast.LENGTH_SHORT).show());
        }
    }

    private void saveDownload(String base64, String name, String mime) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (mime == null || mime.isEmpty()) {
            String ext = MimeTypeMap.getFileExtensionFromUrl(safe);
            String guess = ext != null ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) : null;
            mime = guess != null ? guess : "application/octet-stream";
        }
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Uri uri;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.IS_PENDING, 1);
                uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IOException("MediaStore");
                try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                    if (os == null) throw new IOException("stream");
                    os.write(bytes);
                }
                v.clear();
                v.put(MediaStore.Downloads.IS_PENDING, 0);
                getContentResolver().update(uri, v, null, null);
            } else {
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                File out = new File(dir, safe);
                try (FileOutputStream fos = new FileOutputStream(out)) { fos.write(bytes); }
                uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", out);
            }
            Toast.makeText(this, "Enregistré dans Téléchargements : " + safe, Toast.LENGTH_LONG).show();
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, mime);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try { startActivity(view); } catch (ActivityNotFoundException ignored) { }
        } catch (IOException | IllegalArgumentException e) {
            Toast.makeText(this, "Téléchargement impossible.", Toast.LENGTH_SHORT).show();
        }
    }
}
