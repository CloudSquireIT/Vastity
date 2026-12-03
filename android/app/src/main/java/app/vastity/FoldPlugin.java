package app.vastity;

import android.graphics.Rect;

import androidx.core.content.ContextCompat;
import androidx.core.util.Consumer;
import androidx.window.java.layout.WindowInfoTrackerCallbackAdapter;
import androidx.window.layout.DisplayFeature;
import androidx.window.layout.FoldingFeature;
import androidx.window.layout.WindowInfoTracker;
import androidx.window.layout.WindowLayoutInfo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Piega e cerniera dei telefoni pieghevoli e a doppio schermo (Jetpack WindowManager). */
@CapacitorPlugin(name = "Fold")
public class FoldPlugin extends Plugin {
    private WindowInfoTrackerCallbackAdapter tracker;
    private JSObject last = none();
    private final Consumer<WindowLayoutInfo> listener = this::onLayout;

    private static JSObject none() {
        JSObject o = new JSObject();
        o.put("state", "none");
        return o;
    }

    @Override
    public void load() {
        try {
            tracker = new WindowInfoTrackerCallbackAdapter(WindowInfoTracker.getOrCreate(getActivity()));
            tracker.addWindowLayoutInfoListener(getActivity(), ContextCompat.getMainExecutor(getContext()), listener);
        } catch (Throwable t) {
            tracker = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (tracker != null) tracker.removeWindowLayoutInfoListener(listener);
    }

    private void onLayout(WindowLayoutInfo info) {
        JSObject o = none();
        for (DisplayFeature f : info.getDisplayFeatures()) {
            if (!(f instanceof FoldingFeature)) continue;
            FoldingFeature ff = (FoldingFeature) f;
            Rect b = ff.getBounds();
            o.put("state", ff.getState() == FoldingFeature.State.HALF_OPENED ? "half" : "flat");
            o.put("orientation", ff.getOrientation() == FoldingFeature.Orientation.VERTICAL ? "vertical" : "horizontal");
            o.put("separating", ff.isSeparating());
            o.put("left", b.left);
            o.put("top", b.top);
            o.put("right", b.right);
            o.put("bottom", b.bottom);
            break;
        }
        last = o;
        notifyListeners("fold", o);
    }

    @PluginMethod
    public void get(PluginCall call) {
        call.resolve(last);
    }
}
