import UIKit
import Capacitor
#if canImport(WidgetKit)
import WidgetKit
#endif

/// Scrive i dati del widget «Stanotte» nel gruppo condiviso con l'estensione e chiede a iOS di ridisegnarlo.
@objc(WidgetsPlugin)
public class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetsPlugin"
    public let jsName = "Widgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
    ]
    static let group = "group.app.vastity"

    @objc func update(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { call.reject("Dati mancanti"); return }
        guard let d = UserDefaults(suiteName: WidgetsPlugin.group) else { call.reject("Gruppo condiviso non disponibile"); return }
        d.set(json, forKey: "tonight")
        #if canImport(WidgetKit)
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        #endif
        call.resolve()
    }
}
