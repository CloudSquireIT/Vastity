import WidgetKit
import SwiftUI

/// Widget «Stanotte» per la schermata Home e la schermata di blocco.
/// I dati li scrive l'app (plugin Widgets) nel gruppo condiviso a ogni apertura: punteggio della notte,
/// fase della Luna, prossimo evento e prossimo passaggio della ISS. I conti alla rovescia sono costruiti
/// su orari fissi, quindi iOS li fa scorrere da solo senza svegliare l'app.
let vastityAppGroup = "group.app.vastity"

struct TonightData: Codable {
    struct Event: Codable { let title: String; let detail: String; let at: Double; let end: Double; let symbol: String }
    struct Labels: Codable { let tonight: String; let next: String; let iss: String; let open: String; let moon: String; let best: String; let now: String }
    let updated: Double
    let place: String
    let score: Int
    let label: String
    let best: Double
    let moonPhase: String
    let moonIllum: Int
    let next: Event?
    let iss: Event?
    let labels: Labels

    static func load() -> TonightData? {
        guard let s = UserDefaults(suiteName: vastityAppGroup)?.string(forKey: "tonight"),
              let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(TonightData.self, from: d)
    }
}

struct TonightEntry: TimelineEntry {
    let date: Date
    let data: TonightData?
}

struct TonightProvider: TimelineProvider {
    func placeholder(in context: Context) -> TonightEntry { TonightEntry(date: Date(), data: nil) }
    func getSnapshot(in context: Context, completion: @escaping (TonightEntry) -> Void) {
        completion(TonightEntry(date: Date(), data: TonightData.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<TonightEntry>) -> Void) {
        let data = TonightData.load()
        let now = Date()
        // nuove voci quando un evento inizia o finisce, così il widget passa al successivo
        var dates: [Date] = [now]
        for e in [data?.next, data?.iss].compactMap({ $0 }) {
            for t in [e.at, e.end] { let d = Date(timeIntervalSince1970: t / 1000); if d > now { dates.append(d) } }
        }
        let entries = Array(Set(dates)).sorted().map { TonightEntry(date: $0, data: data) }
        completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(3600))))
    }
}

private enum WPalette {
    static let accent = Color(red: 0x8f / 255, green: 0xb4 / 255, blue: 0xff / 255)
    static let ink2 = Color(red: 230 / 255, green: 236 / 255, blue: 255 / 255).opacity(0.72)
    static let top = Color(red: 0x0b / 255, green: 0x12 / 255, blue: 0x2a / 255)
    static let bottom = Color(red: 0x03 / 255, green: 0x05 / 255, blue: 0x0c / 255)
}

/// Evento ancora da vedere (o in corso) nel momento della voce.
private func upcoming(_ e: TonightData.Event?, at date: Date) -> TonightData.Event? {
    guard let e = e, Date(timeIntervalSince1970: e.end / 1000) > date else { return nil }
    return e
}

private struct EventLine: View {
    let e: TonightData.Event
    let date: Date
    let labels: TonightData.Labels
    var body: some View {
        let start = Date(timeIntervalSince1970: e.at / 1000)
        HStack(spacing: 6) {
            Image(systemName: e.symbol).foregroundStyle(WPalette.accent).font(.caption)
            VStack(alignment: .leading, spacing: 1) {
                Text(e.title).font(.caption.weight(.semibold)).lineLimit(1)
                if start > date {
                    Text(start, style: .relative).font(.caption2.monospacedDigit()).foregroundStyle(WPalette.ink2)
                } else {
                    Text(labels.now).font(.caption2).foregroundStyle(WPalette.accent)
                }
            }
        }
    }
}

private struct ScoreRing: View {
    let score: Int
    var body: some View {
        ZStack {
            Circle().stroke(Color.white.opacity(0.12), lineWidth: 5)
            Circle().trim(from: 0, to: CGFloat(max(0, min(100, score))) / 100)
                .stroke(WPalette.accent, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(score)").font(.system(.title3, design: .rounded).weight(.semibold)).monospacedDigit()
        }
    }
}

struct TonightWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TonightEntry

    var body: some View {
        if let d = entry.data {
            content(d)
        } else {
            VStack(spacing: 4) {
                Image(systemName: "sparkles").foregroundStyle(WPalette.accent)
                Text("Vastity").font(.headline)
            }
        }
    }

    @ViewBuilder
    func content(_ d: TonightData) -> some View {
        let next = upcoming(d.iss, at: entry.date).flatMap { iss in
            upcoming(d.next, at: entry.date).map { $0.at < iss.at ? $0 : iss } ?? iss
        } ?? upcoming(d.next, at: entry.date)
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(d.score), in: 0...100) { Image(systemName: "moon.stars") } currentValueLabel: { Text("\(d.score)") }
                .gaugeStyle(.accessoryCircular)
        case .accessoryInline:
            if let e = next, Date(timeIntervalSince1970: e.at / 1000) > entry.date {
                Text("\(Image(systemName: e.symbol)) \(e.title) \(Date(timeIntervalSince1970: e.at / 1000), style: .relative)")
            } else {
                Text("\(Image(systemName: "moon.stars")) \(d.labels.tonight) \(d.score)/100")
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text("\(d.labels.tonight) · \(d.score)/100").font(.headline).lineLimit(1)
                if let e = next {
                    Text(e.title).font(.caption).lineLimit(1)
                    let start = Date(timeIntervalSince1970: e.at / 1000)
                    if start > entry.date { Text(start, style: .timer).font(.caption.monospacedDigit()) } else { Text(d.labels.now).font(.caption) }
                } else {
                    Text("\(d.moonPhase) · \(d.moonIllum)%").font(.caption).lineLimit(1)
                }
            }
        case .systemMedium:
            HStack(spacing: 14) {
                VStack(spacing: 6) {
                    ScoreRing(score: d.score).frame(width: 62, height: 62)
                    Text(d.label).font(.caption2.weight(.semibold)).lineLimit(1)
                }
                VStack(alignment: .leading, spacing: 6) {
                    Text(d.place).font(.caption2).foregroundStyle(WPalette.ink2).lineLimit(1)
                    Label("\(d.moonPhase) · \(d.moonIllum)%", systemImage: "moon").font(.caption).lineLimit(1)
                    if let e = upcoming(d.next, at: entry.date) { EventLine(e: e, date: entry.date, labels: d.labels) }
                    if let e = upcoming(d.iss, at: entry.date) { EventLine(e: e, date: entry.date, labels: d.labels) }
                }
                Spacer(minLength: 0)
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    ScoreRing(score: d.score).frame(width: 48, height: 48)
                    Spacer()
                    Image(systemName: "moon.stars").foregroundStyle(WPalette.accent)
                }
                Text(d.label).font(.caption.weight(.semibold)).lineLimit(1)
                if let e = next { EventLine(e: e, date: entry.date, labels: d.labels) }
                else { Text("\(d.moonPhase) · \(d.moonIllum)%").font(.caption2).foregroundStyle(WPalette.ink2).lineLimit(1) }
            }
        }
    }
}

private extension View {
    /// Sfondo notturno su iOS 17+ (containerBackground), oppure un normale sfondo prima.
    @ViewBuilder func nightBackground(_ family: WidgetFamily) -> some View {
        let isAccessory = family == .accessoryCircular || family == .accessoryInline || family == .accessoryRectangular
        if #available(iOSApplicationExtension 17.0, *) {
            if isAccessory { self.containerBackground(for: .widget) { Color.clear } }
            else { self.containerBackground(for: .widget) { LinearGradient(colors: [WPalette.top, WPalette.bottom], startPoint: .top, endPoint: .bottom) } }
        } else if isAccessory {
            self
        } else {
            self.padding().background(LinearGradient(colors: [WPalette.top, WPalette.bottom], startPoint: .top, endPoint: .bottom))
        }
    }
}

private struct FamilyAware: View {
    @Environment(\.widgetFamily) var family
    let entry: TonightEntry
    var body: some View {
        TonightWidgetView(entry: entry)
            .foregroundStyle(.white)
            .nightBackground(family)
            .widgetURL(URL(string: "vastity://tonight"))
    }
}

private func widgetDescription() -> String {
    let l = Locale.preferredLanguages.first?.prefix(2) ?? "en"
    switch l {
    case "it": return "Il punteggio della notte, la Luna e il prossimo evento del cielo."
    case "fr": return "La note de la nuit, la Lune et le prochain événement du ciel."
    case "es": return "La puntuación de la noche, la Luna y el próximo evento del cielo."
    case "de": return "Die Bewertung der Nacht, der Mond und das nächste Himmelsereignis."
    default: return "Tonight's score, the Moon and the next sky event."
    }
}

struct VastityTonightWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "VastityTonight", provider: TonightProvider()) { entry in
            FamilyAware(entry: entry)
        }
        .configurationDisplayName("Vastity")
        .description(widgetDescription())
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}
