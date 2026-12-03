package app.vastity;

import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // plugin nativi di Vastity (prima di super.onCreate, che crea il ponte con la WebView)
        registerPlugin(PlacesPlugin.class);
        registerPlugin(FoldPlugin.class);
        registerPlugin(DeviceStatePlugin.class);
        registerPlugin(WidgetsPlugin.class);
        registerPlugin(LiveActivityPlugin.class);
        registerPlugin(IntentsPlugin.class);
        registerPlugin(CloudSyncPlugin.class);
        super.onCreate(savedInstanceState);
        // In background Android può terminare il processo che disegna la WebView per liberare memoria.
        // Senza questo gestore l'intera app si chiuderebbe: invece si ricrea l'attività e la web app
        // riprende da dove era (istantanea salvata quando è andata in secondo piano).
        if (bridge != null) {
            bridge.addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    try {
                        if (webView.getParent() instanceof android.view.ViewGroup) ((android.view.ViewGroup) webView.getParent()).removeView(webView);
                        webView.destroy();
                    } catch (Exception ignored) { }
                    runOnUiThread(MainActivity.this::recreate);
                    return true;
                }
            });
        }
    }
}
