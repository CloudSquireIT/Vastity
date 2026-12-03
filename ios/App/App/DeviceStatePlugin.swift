import UIKit
import Capacitor

/// Stato del telefono che conta per la grafica e la leggibilità: risparmio energetico, temperatura
/// (thermal state) e dimensione del testo scelta nelle impostazioni (Dynamic Type).
@objc(DeviceStatePlugin)
public class DeviceStatePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeviceStatePlugin"
    public let jsName = "DeviceState"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(changed), name: Notification.Name.NSProcessInfoPowerStateDidChange, object: nil)
        nc.addObserver(self, selector: #selector(changed), name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(changed), name: UIContentSizeCategory.didChangeNotification, object: nil)
    }

    private func snapshot() -> [String: Any] {
        let p = ProcessInfo.processInfo
        let thermal: String
        switch p.thermalState {
        case .nominal: thermal = "nominal"
        case .fair: thermal = "fair"
        case .serious: thermal = "serious"
        case .critical: thermal = "critical"
        @unknown default: thermal = "nominal"
        }
        var scale = 1.0
        let run = { (c: UIContentSizeCategory) -> Double in
            switch c {
            case .extraSmall: return 0.82
            case .small: return 0.88
            case .medium: return 0.94
            case .large: return 1.0
            case .extraLarge: return 1.12
            case .extraExtraLarge: return 1.24
            case .extraExtraExtraLarge: return 1.35
            case .accessibilityMedium: return 1.6
            case .accessibilityLarge: return 1.9
            case .accessibilityExtraLarge: return 2.35
            case .accessibilityExtraExtraLarge: return 2.75
            case .accessibilityExtraExtraExtraLarge: return 3.1
            default: return 1.0
            }
        }
        if Thread.isMainThread { scale = run(UIApplication.shared.preferredContentSizeCategory) }
        else { DispatchQueue.main.sync { scale = run(UIApplication.shared.preferredContentSizeCategory) } }
        return ["lowPower": p.isLowPowerModeEnabled, "thermal": thermal, "fontScale": scale]
    }

    @objc func changed() {
        let s = snapshot()
        DispatchQueue.main.async { self.notifyListeners("change", data: s) }
    }

    @objc func get(_ call: CAPPluginCall) {
        call.resolve(snapshot())
    }
}
