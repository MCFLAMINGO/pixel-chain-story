package app.pixel.hold;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Native Android hold. Chain and sealed node key live in app-private storage,
 * not in a browser tab.
 */
public class MainActivity extends Activity {
    private File holdDir;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        holdDir = new File(getFilesDir(), "pixel-hold");
        if (!holdDir.exists() && !holdDir.mkdirs()) {
            throw new RuntimeException("could not create hold folder");
        }
        WebView view = new WebView(this);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(true);
        view.setWebViewClient(new WebViewClient());
        view.addJavascriptInterface(new HoldBridge(), "PixelHoldNative");
        view.loadUrl("file:///android_asset/index.html");
        setContentView(view);
    }

    private File safeFile(String name) {
        if (name == null || name.contains("..") || name.contains("/") || name.contains("\\")) {
            throw new IllegalArgumentException("bad hold file name");
        }
        return new File(holdDir, name);
    }

    public class HoldBridge {
        @JavascriptInterface
        public String read(String name) {
            try {
                File file = safeFile(name);
                if (!file.isFile()) return "";
                FileInputStream in = new FileInputStream(file);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
                in.close();
                return out.toString(StandardCharsets.UTF_8.name());
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void write(String name, String contents) {
            try {
                File file = safeFile(name);
                File tmp = new File(holdDir, name + ".tmp");
                FileOutputStream out = new FileOutputStream(tmp);
                out.write(contents.getBytes(StandardCharsets.UTF_8));
                out.close();
                if (file.exists() && !file.delete()) {
                    throw new RuntimeException("could not replace " + name);
                }
                if (!tmp.renameTo(file)) {
                    throw new RuntimeException("could not keep " + name);
                }
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }

        @JavascriptInterface
        public String platform() {
            return "android";
        }
    }
}
