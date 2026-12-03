package app.vastity;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // plugin nativi di Vastity (prima di super.onCreate, che crea il ponte con la WebView)
        registerPlugin(PlacesPlugin.class);
        registerPlugin(FoldPlugin.class);
        registerPlugin(DeviceStatePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
