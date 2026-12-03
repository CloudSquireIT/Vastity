import UIKit
import Capacitor
#if canImport(ActivityKit)
import ActivityKit
#endif

/// Attività in tempo reale (Dynamic Island e schermata di blocco) per i passaggi della ISS e gli
/// eventi del cielo. Il conto alla rovescia è costruito da orari fissi, quindi iOS lo fa avanzare
/// da solo anche con l'app in background; al ritorno nell'app la fase viene aggiornata o chiusa.
@objc(LiveActivityPlugin)
public class LiveActivityPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiveActivityPlugin"
    public let jsName = "LiveActivity"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(refresh), name: UIApplication.didBecomeActiveNotification, object: nil)
        refresh()
    }

    @objc func available(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            call.resolve(["available": ActivityAuthorizationInfo().areActivitiesEnabled])
            return
        }
        #endif
        call.resolve(["available": false])
    }

    @objc func start(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            guard let title = call.getString("title"),
                  let startMs = call.getDouble("start"), let endMs = call.getDouble("end") else {
                call.reject("Dati mancanti"); return
            }
            let start = Date(timeIntervalSince1970: startMs / 1000)
            let end = Date(timeIntervalSince1970: max(endMs, startMs + 60_000) / 1000)
            if end <= Date() { call.reject("Evento già concluso"); return }
            let attrs = VastityActivityAttributes(
                kind: call.getString("kind") ?? "event",
                title: title,
                detail: call.getString("detail") ?? "",
                start: start, end: end,
                symbol: call.getString("symbol") ?? "sparkles",
                startsIn: call.getString("startsIn") ?? "Inizia tra",
                liveNow: call.getString("liveNow") ?? "In corso",
                finished: call.getString("finished") ?? "Concluso")
            let state = VastityActivityAttributes.ContentState(phase: start <= Date() ? "live" : "upcoming")
            Task {
                // una sola attività alla volta: la nuova sostituisce la precedente
                for a in Activity<VastityActivityAttributes>.activities { await a.end(dismissalPolicy: .immediate) }
                do {
                    let activity: Activity<VastityActivityAttributes>
                    if #available(iOS 16.2, *) {
                        activity = try Activity.request(attributes: attrs, content: .init(state: state, staleDate: end))
                    } else {
                        activity = try Activity.request(attributes: attrs, contentState: state)
                    }
                    call.resolve(["id": activity.id])
                } catch {
                    call.reject(error.localizedDescription)
                }
            }
            return
        }
        #endif
        call.reject("Attività in tempo reale non disponibili")
    }

    @objc func end(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            Task {
                for a in Activity<VastityActivityAttributes>.activities { await a.end(dismissalPolicy: .immediate) }
                call.resolve()
            }
            return
        }
        #endif
        call.resolve()
    }

    /// Al ritorno nell'app: un evento iniziato passa a "in corso", uno finito viene chiuso.
    @objc func refresh() {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            Task {
                let now = Date()
                for a in Activity<VastityActivityAttributes>.activities {
                    if now >= a.attributes.end {
                        await a.end(dismissalPolicy: .after(now.addingTimeInterval(15 * 60)))
                    } else if now >= a.attributes.start, a.contentState.phase != "live" {
                        await a.update(using: .init(phase: "live"))
                    }
                }
            }
        }
        #endif
    }
}
