package app.vastity;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.PowerManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Risparmio energetico, temperatura del telefono e dimensione del testo di sistema. */
@CapacitorPlugin(name = "DeviceState")
public class DeviceStatePlugin extends Plugin {
    private BroadcastReceiver receiver;

    @Override
    public void load() {
        receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { notifyListeners("change", snapshot()); }
        };
        getContext().registerReceiver(receiver, new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));
        if (Build.VERSION.SDK_INT >= 29) {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            if (pm != null) pm.addThermalStatusListener(getContext().getMainExecutor(), s -> notifyListeners("change", snapshot()));
        }
    }

    @Override
    protected void handleOnDestroy() {
        try { getContext().unregisterReceiver(receiver); } catch (Exception ignored) { }
    }

    private JSObject snapshot() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        String thermal = "nominal";
        if (pm != null && Build.VERSION.SDK_INT >= 29) {
            int s = pm.getCurrentThermalStatus();
            thermal = s >= PowerManager.THERMAL_STATUS_CRITICAL ? "critical" : s >= PowerManager.THERMAL_STATUS_SEVERE ? "serious" : s >= PowerManager.THERMAL_STATUS_MODERATE ? "fair" : "nominal";
        }
        JSObject o = new JSObject();
        o.put("lowPower", pm != null && pm.isPowerSaveMode());
        o.put("thermal", thermal);
        o.put("fontScale", getContext().getResources().getConfiguration().fontScale);
        return o;
    }

    @PluginMethod
    public void get(PluginCall call) {
        call.resolve(snapshot());
    }
}
