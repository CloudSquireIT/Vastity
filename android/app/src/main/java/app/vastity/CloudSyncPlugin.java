package app.vastity;

import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Su Android il diario torna con il backup automatico di Google (allowBackup); qui c'è solo
 * l'esportazione del file di backup tramite il pannello Condividi.
 */
@CapacitorPlugin(name = "CloudSync")
public class CloudSyncPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", false);
        call.resolve(r);
    }

    @PluginMethod
    public void set(PluginCall call) { call.resolve(); }

    @PluginMethod
    public void shareFile(PluginCall call) {
        // testo (backup JSON) oppure dati binari in base64 (immagine da condividere)
        String name = call.getString("name"), text = call.getString("text"), b64 = call.getString("base64");
        String mime = call.getString("mime", "application/json");
        if (name == null || (text == null && b64 == null)) { call.reject("Dati mancanti"); return; }
        try {
            byte[] bytes = b64 != null ? android.util.Base64.decode(b64, android.util.Base64.DEFAULT) : text.getBytes(StandardCharsets.UTF_8);
            File f = new File(getContext().getCacheDir(), name);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, name);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject r = new JSObject();
            r.put("shared", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
