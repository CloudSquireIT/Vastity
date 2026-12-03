package app.vastity;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Su Android l'equivalente della Dynamic Island: una notifica fissa con il conto alla rovescia
 * (cronometro di sistema) fino all'inizio dell'evento, che si chiude da sola quando l'evento finisce.
 */
@CapacitorPlugin(name = "LiveActivity")
public class LiveActivityPlugin extends Plugin {
    private static final String CHANNEL = "vastity_countdown";
    private static final int ID = 4242;

    private boolean enabled() {
        return Build.VERSION.SDK_INT >= 24 && NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", enabled());
        call.resolve(r);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!enabled()) { call.reject("Notifiche non attive"); return; }
        String title = call.getString("title");
        Double start = call.getDouble("start"), end = call.getDouble("end");
        if (title == null || start == null || end == null) { call.reject("Dati mancanti"); return; }
        long now = System.currentTimeMillis(), s = start.longValue(), e = Math.max(end.longValue(), s + 60_000);
        if (e <= now) { call.reject("Evento già concluso"); return; }
        Context ctx = getContext();
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, call.getString("channel", "Countdown"), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("vastity://alerts"), ctx, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        String sub = s > now ? call.getString("startsIn", "") : call.getString("liveNow", "");
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_vastity)
            .setContentTitle(title)
            .setContentText(call.getString("detail", ""))
            .setSubText(sub)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(ctx, 8, open, flags))
            .setWhen(s > now ? s : e)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setTimeoutAfter(e - now);
        try {
            NotificationManagerCompat.from(ctx).notify(ID, b.build());
            JSObject r = new JSObject();
            r.put("id", String.valueOf(ID));
            call.resolve(r);
        } catch (SecurityException ex) {
            call.reject("Permesso notifiche mancante");
        }
    }

    @PluginMethod
    public void end(PluginCall call) {
        NotificationManagerCompat.from(getContext()).cancel(ID);
        call.resolve();
    }
}
