import Foundation
#if canImport(ActivityKit)
import ActivityKit

/// Dati di un'attività in tempo reale di Vastity (passaggio della ISS o evento del cielo).
/// Condivisi tra l'app e l'estensione che disegna la Dynamic Island e la schermata di blocco.
@available(iOS 16.1, *)
struct VastityActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// "upcoming" prima dell'inizio, "live" durante, "done" a evento concluso.
        var phase: String
    }

    /// "iss" o "event"
    var kind: String
    var title: String
    /// es. "da NO a SE · max 62°"
    var detail: String
    var start: Date
    var end: Date
    /// nome di un simbolo SF
    var symbol: String
    /// testi già tradotti dall'app
    var startsIn: String
    var liveNow: String
    var finished: String
}
#endif
