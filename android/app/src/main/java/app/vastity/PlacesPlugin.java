package app.vastity;

import android.location.Address;
import android.location.Geocoder;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Ricerca di luoghi e indirizzi e nome reale di un punto GPS con il geocodificatore di Android. */
@CapacitorPlugin(name = "Places")
public class PlacesPlugin extends Plugin {

    private Geocoder geocoder(String lang) {
        return new Geocoder(getContext(), lang != null ? new Locale(lang) : Locale.getDefault());
    }

    private static String join(List<String> parts) {
        StringBuilder b = new StringBuilder();
        for (String s : parts) {
            if (s == null || s.isEmpty() || b.indexOf(s) >= 0) continue;
            if (b.length() > 0) b.append(", ");
            b.append(s);
        }
        return b.toString();
    }

    private static JSObject describe(Address a, boolean town) {
        String street = a.getThoroughfare() != null ? a.getThoroughfare() + (a.getSubThoroughfare() != null ? " " + a.getSubThoroughfare() : "") : null;
        String name = town ? firstOf(a.getLocality(), a.getSubAdminArea(), a.getAdminArea(), a.getFeatureName())
                           : firstOf(a.getFeatureName(), street, a.getLocality(), a.getAdminArea(), a.getCountryName());
        List<String> parts = new ArrayList<>();
        if (!town && street != null && !street.equals(name)) parts.add(street);
        if (!town && a.getLocality() != null && !a.getLocality().equals(name)) parts.add(a.getLocality());
        parts.add(a.getAdminArea());
        parts.add(a.getCountryName());
        JSObject o = new JSObject();
        o.put("name", name != null ? name : "");
        o.put("detail", join(parts));
        o.put("lat", a.getLatitude());
        o.put("lon", a.getLongitude());
        return o;
    }

    private static String firstOf(String... v) {
        for (String s : v) if (s != null && !s.isEmpty()) return s;
        return null;
    }

    @PluginMethod
    public void search(PluginCall call) {
        String q = call.getString("query", "");
        String lang = call.getString("lang");
        if (q.trim().isEmpty() || !Geocoder.isPresent()) { JSObject r = new JSObject(); r.put("results", new JSArray()); call.resolve(r); return; }
        new Thread(() -> {
            try {
                @SuppressWarnings("deprecation")
                List<Address> list = geocoder(lang).getFromLocationName(q, 8);
                JSArray arr = new JSArray();
                if (list != null) for (Address a : list) if (a.hasLatitude() && a.hasLongitude()) arr.put(describe(a, false));
                JSObject r = new JSObject();
                r.put("results", arr);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("ricerca non disponibile", e);
            }
        }).start();
    }

    @PluginMethod
    public void reverse(PluginCall call) {
        Double lat = call.getDouble("lat"), lon = call.getDouble("lon");
        String lang = call.getString("lang");
        if (lat == null || lon == null || !Geocoder.isPresent()) { call.reject("non disponibile"); return; }
        new Thread(() -> {
            try {
                @SuppressWarnings("deprecation")
                List<Address> list = geocoder(lang).getFromLocation(lat, lon, 1);
                if (list == null || list.isEmpty()) { call.reject("nessun luogo"); return; }
                JSObject o = describe(list.get(0), true);
                o.put("lat", lat);
                o.put("lon", lon);
                call.resolve(o);
            } catch (Exception e) {
                call.reject("non disponibile", e);
            }
        }).start();
    }
}
