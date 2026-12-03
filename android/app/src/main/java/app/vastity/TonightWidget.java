package app.vastity;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * Widget «Stanotte» per la schermata Home: punteggio della notte, Luna e conto alla rovescia
 * fino al prossimo evento (o passaggio della ISS). Il conto alla rovescia è un Chronometer di sistema,
 * quindi scorre da solo senza tenere sveglia l'app.
 */
public class TonightWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static void updateAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, TonightWidget.class));
        if (ids.length == 0) return;
        RemoteViews v = build(ctx);
        for (int id : ids) mgr.updateAppWidget(id, v);
    }

    private static JSONObject nextEvent(JSONObject d, long now) {
        JSONObject best = null;
        for (String k : new String[] { "next", "iss" }) {
            JSONObject e = d.optJSONObject(k);
            if (e == null || e.optLong("end") <= now) continue;
            if (best == null || e.optLong("at") < best.optLong("at")) best = e;
        }
        return best;
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_tonight);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("vastity://tonight"), ctx, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 7, open, flags));
        String json = ctx.getSharedPreferences(WidgetsPlugin.PREFS, Context.MODE_PRIVATE).getString("tonight", null);
        if (json == null) {
            v.setTextViewText(R.id.w_score, "✦");
            v.setTextViewText(R.id.w_label, "Vastity");
            v.setViewVisibility(R.id.w_event, View.GONE);
            v.setViewVisibility(R.id.w_timer, View.GONE);
            return v;
        }
        try {
            JSONObject d = new JSONObject(json);
            JSONObject labels = d.optJSONObject("labels");
            v.setTextViewText(R.id.w_score, String.valueOf(d.optInt("score")));
            v.setTextViewText(R.id.w_label, d.optString("label"));
            v.setTextViewText(R.id.w_place, d.optString("place"));
            v.setTextViewText(R.id.w_moon, d.optString("moonPhase") + " · " + d.optInt("moonIllum") + "%");
            long now = System.currentTimeMillis();
            JSONObject e = nextEvent(d, now);
            if (e == null) {
                v.setViewVisibility(R.id.w_event, View.GONE);
                v.setViewVisibility(R.id.w_timer, View.GONE);
            } else {
                v.setViewVisibility(R.id.w_event, View.VISIBLE);
                v.setTextViewText(R.id.w_event, e.optString("title"));
                long at = e.optLong("at");
                if (at > now && Build.VERSION.SDK_INT >= 24) {
                    v.setViewVisibility(R.id.w_timer, View.VISIBLE);
                    v.setChronometer(R.id.w_timer, SystemClock.elapsedRealtime() + (at - now), null, true);
                    v.setChronometerCountDown(R.id.w_timer, true);
                } else {
                    v.setViewVisibility(R.id.w_timer, View.GONE);
                    if (at <= now && labels != null) v.setTextViewText(R.id.w_event, e.optString("title") + " · " + labels.optString("now"));
                }
            }
        } catch (Exception ignored) { }
        return v;
    }
}
