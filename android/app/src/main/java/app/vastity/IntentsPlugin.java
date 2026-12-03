package app.vastity;

import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Azioni che arrivano da fuori dell'app: scorciatoie dell'icona (pressione lunga), widget e link vastity://.
 * Se l'app sta ancora caricando, l'azione resta in attesa finché la parte web non la chiede.
 */
@CapacitorPlugin(name = "Intents")
public class IntentsPlugin extends Plugin {
    private static JSObject queued;
    private static IntentsPlugin shared;

    @Override
    public void load() {
        shared = this;
        Intent i = getActivity() != null ? getActivity().getIntent() : null;
        if (i != null) handle(i);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handle(intent);
    }

    static void handle(Intent intent) {
        Uri u = intent.getData();
        if (u == null || !"vastity".equals(u.getScheme())) return;
        JSObject a = new JSObject();
        a.put("type", u.getHost() == null ? "open" : u.getHost());
        for (String k : u.getQueryParameterNames()) a.put(k, u.getQueryParameter(k));
        intent.setData(null);
        if (shared != null && shared.hasListeners("action")) shared.notifyListeners("action", a);
        else queued = a;
    }

    @PluginMethod
    public void pending(PluginCall call) {
        JSObject r = new JSObject();
        r.put("action", queued);
        queued = null;
        call.resolve(r);
    }

    /** Spotlight esiste solo su iOS: qui non serve fare nulla. */
    @PluginMethod
    public void indexSpotlight(PluginCall call) {
        JSObject r = new JSObject();
        r.put("count", 0);
        call.resolve(r);
    }
}
