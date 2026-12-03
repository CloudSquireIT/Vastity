import UIKit
import Capacitor

/// View controller dell'app: registra i plugin nativi di Vastity (icona alternativa, dock in vetro liquido, attività in tempo reale).
class VastityViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppIconPlugin())
        bridge?.registerPluginInstance(GlassDockPlugin())
        bridge?.registerPluginInstance(LiveActivityPlugin())
        bridge?.registerPluginInstance(MotionPlugin())
        bridge?.registerPluginInstance(PlacesPlugin())
        bridge?.registerPluginInstance(DeviceStatePlugin())
        bridge?.registerPluginInstance(WidgetsPlugin())
        bridge?.registerPluginInstance(IntentsPlugin())
        bridge?.registerPluginInstance(CloudSyncPlugin())
    }
}
