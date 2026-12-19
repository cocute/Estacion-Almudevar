package es.almudevar.estacion;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Visor de la web de la estación: una sola pantalla con un WebView. */
public class Main extends Activity {
  static final String URL = "https://cocute.github.io/Estacion-Almudevar/";
  static final String ERR = "<html><body style=\"font-family:sans-serif;text-align:center;padding-top:40vh;background:#e8edf0;color:#13232c\">"
      + "<p>Sin conexión con la estación.</p><button style=\"font-size:16px;padding:8px 16px\" onclick=\"location.href='" + URL + "?r='+Date.now()\">Reintentar</button></body></html>";
  WebView w;

  /** La web con un parámetro distinto cada vez, para saltarse la caché y ver siempre la última versión. */
  static String url() { return URL + "?t=" + System.currentTimeMillis(); }
  long pausa;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    FrameLayout f = new FrameLayout(this);
    // Deja hueco para la barra de estado y la de navegación (Android 15 dibuja la app a pantalla completa)
    f.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
      @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets i) {
        v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
        return i;
      }
    });
    w = new WebView(this);
    WebSettings s = w.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    w.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (r.getUrl().toString().startsWith(URL)) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL(null, ERR, "text/html", "utf-8", null);
      }
    });
    // La web llama a App.cerrar() desde su botón ✕ para cerrar la app del todo
    w.addJavascriptInterface(new Object() {
      @JavascriptInterface public void cerrar() {
        runOnUiThread(new Runnable() { @Override public void run() { finishAndRemoveTask(); } });
      }
    }, "App");
    f.addView(w);
    setContentView(f);
    if (b == null || w.restoreState(b) == null) w.loadUrl(url());
  }

  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); w.saveState(b); }

  @Override protected void onPause() { super.onPause(); w.onPause(); w.pauseTimers(); pausa = SystemClock.elapsedRealtime(); }

  @Override protected void onResume() {
    super.onResume();
    w.resumeTimers();
    w.onResume();
    // Si la app estuvo más de 5 minutos en segundo plano, vuelve a cargar la web (última versión)
    if (pausa > 0 && SystemClock.elapsedRealtime() - pausa > 300000) w.loadUrl(url());
  }

  @Override protected void onDestroy() { w.destroy(); super.onDestroy(); }
}
