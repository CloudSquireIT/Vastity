package app.vastity;

import android.content.Context;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Salva i dati del widget «Stanotte» (scritti dall'app a ogni apertura) e ridisegna i widget. */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {
    static final String PREFS = "vastity_widget";

    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.reject("Dati mancanti"); return; }
        Context ctx = getContext();
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("tonight", json).apply();
        TonightWidget.updateAll(ctx);
        call.resolve();
    }
}
