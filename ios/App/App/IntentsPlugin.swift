import UIKit
import Capacitor
import CoreSpotlight
import UniformTypeIdentifiers
#if canImport(AppIntents)
import AppIntents
#endif

/// Azioni che arrivano da fuori dell'app: Siri e Comandi rapidi, risultati di Spotlight, widget e link vastity://.
/// Se l'app sta ancora caricando, l'azione resta in attesa finché la parte web non la chiede.
@objc(IntentsPlugin)
public class IntentsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "IntentsPlugin"
    public let jsName = "Intents"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "indexSpotlight", returnType: CAPPluginReturnPromise),
    ]
    static weak var shared: IntentsPlugin?
    static var queued: [String: Any]?

    override public func load() { IntentsPlugin.shared = self }

    /// Consegna un'azione alla parte web (o la mette in attesa).
    static func dispatch(_ action: [String: Any]) {
        DispatchQueue.main.async {
            if let p = shared, p.hasListeners("action") { p.notifyListeners("action", data: action) }
            else { queued = action }
        }
    }

    /// vastity://tonight, vastity://search?q=Giove, vastity://object?id=body:jupiter
    @discardableResult static func handle(url: URL) -> Bool {
        guard url.scheme == "vastity" else { return false }
        var action: [String: Any] = ["type": url.host ?? "open"]
        for q in URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? [] { action[q.name] = q.value ?? "" }
        dispatch(action)
        return true
    }

    @discardableResult static func handle(activity: NSUserActivity) -> Bool {
        if activity.activityType == CSSearchableItemActionType, let id = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String {
            dispatch(["type": "object", "id": id]); return true
        }
        return false
    }

    @objc func pending(_ call: CAPPluginCall) {
        let a = IntentsPlugin.queued
        IntentsPlugin.queued = nil
        call.resolve(["action": a as Any])
    }

    /// Indicizza in Spotlight gli oggetti principali (pianeti, stelle brillanti, costellazioni, Messier).
    @objc func indexSpotlight(_ call: CAPPluginCall) {
        guard let items = call.getArray("items") as? [[String: Any]] else { call.reject("Dati mancanti"); return }
        let list: [CSSearchableItem] = items.compactMap { it in
            guard let id = it["id"] as? String, let title = it["title"] as? String else { return nil }
            let attrs = CSSearchableItemAttributeSet(contentType: .text)
            attrs.title = title
            attrs.contentDescription = it["subtitle"] as? String
            attrs.keywords = (it["keywords"] as? String)?.split(separator: " ").map(String.init)
            return CSSearchableItem(uniqueIdentifier: id, domainIdentifier: "app.vastity.sky", attributeSet: attrs)
        }
        let index = CSSearchableIndex.default()
        index.deleteSearchableItems(withDomainIdentifiers: ["app.vastity.sky"]) { _ in
            index.indexSearchableItems(list) { err in
                if let err = err { call.reject(err.localizedDescription) } else { call.resolve(["count": list.count]) }
            }
        }
    }
}

// MARK: - Siri e Comandi rapidi (iOS 16+)

#if canImport(AppIntents)
@available(iOS 16.0, *)
struct OpenTonightIntent: AppIntent {
    static var title: LocalizedStringResource = "Tonight's sky"
    static var description = IntentDescription("Is tonight worth it? Score, Moon and what to look at.")
    static var openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult {
        IntentsPlugin.dispatch(["type": "tonight"])
        return .result()
    }
}

@available(iOS 16.0, *)
struct SearchSkyIntent: AppIntent {
    static var title: LocalizedStringResource = "Find in the sky"
    static var description = IntentDescription("Shows a planet, star, constellation or galaxy in the sky.")
    static var openAppWhenRun = true
    @Parameter(title: "Object") var name: String
    @MainActor func perform() async throws -> some IntentResult {
        IntentsPlugin.dispatch(["type": "search", "q": name])
        return .result()
    }
}

@available(iOS 16.0, *)
struct NextEventIntent: AppIntent {
    static var title: LocalizedStringResource = "Next sky event"
    static var description = IntentDescription("Tells you the next ISS pass or sky event, without opening the app.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let lang = Locale.preferredLanguages.first?.prefix(2) ?? "en"
        guard let s = UserDefaults(suiteName: WidgetsPlugin.group)?.string(forKey: "tonight"),
              let d = s.data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else {
            return .result(dialog: IntentDialog(stringLiteral: lang == "it" ? "Apri Vastity una volta per calcolare il cielo." : lang == "fr" ? "Ouvrez Vastity une fois pour calculer le ciel." : lang == "es" ? "Abre Vastity una vez para calcular el cielo." : lang == "de" ? "Öffne Vastity einmal, um den Himmel zu berechnen." : "Open Vastity once to work out the sky."))
        }
        let now = Date().timeIntervalSince1970 * 1000
        let events = [o["iss"], o["next"]].compactMap { $0 as? [String: Any] }.filter { (($0["end"] as? Double) ?? 0) > now }
            .sorted { (($0["at"] as? Double) ?? 0) < (($1["at"] as? Double) ?? 0) }
        let score = o["score"] as? Int ?? 0
        guard let e = events.first, let at = e["at"] as? Double, let title = e["title"] as? String else {
            return .result(dialog: IntentDialog(stringLiteral: lang == "it" ? "Stanotte: \(score) su 100. Nessun evento in arrivo." : lang == "fr" ? "Cette nuit : \(score) sur 100. Aucun événement à venir." : lang == "es" ? "Esta noche: \(score) sobre 100. No hay eventos próximos." : lang == "de" ? "Heute Nacht: \(score) von 100. Keine anstehenden Ereignisse." : "Tonight: \(score) out of 100. No upcoming events."))
        }
        let f = DateFormatter()
        f.locale = Locale(identifier: Locale.preferredLanguages.first ?? "en")
        f.doesRelativeDateFormatting = true
        f.dateStyle = .short; f.timeStyle = .short
        let when = f.string(from: Date(timeIntervalSince1970: at / 1000))
        let detail = (e["detail"] as? String) ?? ""
        return .result(dialog: IntentDialog(stringLiteral: "\(title): \(when). \(detail)"))
    }
}

@available(iOS 16.0, *)
struct VastityShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenTonightIntent(), phrases: [
            "Is tonight worth it with \(.applicationName)",
            "Tonight's sky in \(.applicationName)",
            "Com'è il cielo stasera con \(.applicationName)",
            "Le ciel de ce soir avec \(.applicationName)",
            "El cielo de esta noche en \(.applicationName)",
            "Der Himmel heute Nacht in \(.applicationName)",
        ], shortTitle: "Tonight", systemImageName: "moon.stars")
        AppShortcut(intent: NextEventIntent(), phrases: [
            "Next sky event in \(.applicationName)",
            "When does the ISS pass with \(.applicationName)",
            "Prossimo evento del cielo con \(.applicationName)",
            "Quando passa la ISS con \(.applicationName)",
            "Prochain événement du ciel avec \(.applicationName)",
            "Próximo evento del cielo en \(.applicationName)",
            "Cuándo pasa la ISS con \(.applicationName)",
            "Nächstes Himmelsereignis in \(.applicationName)",
            "Wann kommt die ISS mit \(.applicationName)",
        ], shortTitle: "Next event", systemImageName: "sparkles")
        AppShortcut(intent: SearchSkyIntent(), phrases: [
            "Find in the sky with \(.applicationName)",
            "Cerca nel cielo con \(.applicationName)",
            "Chercher dans le ciel avec \(.applicationName)",
            "Buscar en el cielo con \(.applicationName)",
            "Am Himmel suchen mit \(.applicationName)",
        ], shortTitle: "Find", systemImageName: "magnifyingglass")
    }
}
#endif
