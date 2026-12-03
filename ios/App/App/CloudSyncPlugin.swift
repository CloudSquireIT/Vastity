import UIKit
import Capacitor

/// Copia del diario, dei badge e dei luoghi preferiti in iCloud (archivio chiave-valore), così passano
/// da un iPhone/iPad all'altro e tornano dopo una reinstallazione. Esporta anche un file di backup.
@objc(CloudSyncPlugin)
public class CloudSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CloudSyncPlugin"
    public let jsName = "CloudSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
    ]
    private let store = NSUbiquitousKeyValueStore.default
    private let key = "vastity.backup.v1"

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(changed(_:)),
            name: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: store)
        store.synchronize()
    }

    @objc func changed(_ n: Notification) {
        if let json = store.string(forKey: key) { notifyListeners("change", data: ["json": json]) }
    }

    @objc func get(_ call: CAPPluginCall) {
        // senza account iCloud l'archivio resta locale: lo diciamo alla parte web
        let available = FileManager.default.ubiquityIdentityToken != nil
        call.resolve(["json": store.string(forKey: key) as Any, "available": available])
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { call.reject("Dati mancanti"); return }
        if json.utf8.count > 900_000 { call.reject("Troppo grande per iCloud"); return }
        store.set(json, forKey: key)
        store.synchronize()
        call.resolve()
    }

    /// Salva un file temporaneo e apre il pannello Condividi (File, AirDrop, Mail…).
    @objc func shareFile(_ call: CAPPluginCall) {
        // testo (backup JSON) oppure dati binari in base64 (immagine da condividere)
        guard let name = call.getString("name") else { call.reject("Dati mancanti"); return }
        let data: Data?
        if let b64 = call.getString("base64") { data = Data(base64Encoded: b64) } else { data = call.getString("text")?.data(using: .utf8) }
        guard let bytes = data else { call.reject("Dati mancanti"); return }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try bytes.write(to: url, options: .atomic) } catch { call.reject(error.localizedDescription); return }
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("Nessuna vista"); return }
            let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            if let pop = share.popoverPresentationController {
                pop.sourceView = vc.view
                pop.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            share.completionWithItemsHandler = { _, done, _, _ in call.resolve(["shared": done]) }
            vc.present(share, animated: true)
        }
    }
}
