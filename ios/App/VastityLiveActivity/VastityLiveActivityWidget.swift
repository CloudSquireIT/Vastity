import ActivityKit
import WidgetKit
import SwiftUI

/// Colori dell'app (stessi valori del CSS: --accent, --ink-2, sfondo #03050c).
private enum Palette {
    static let accent = Color(red: 0x8f / 255, green: 0xb4 / 255, blue: 0xff / 255)
    static let ink2 = Color(red: 230 / 255, green: 236 / 255, blue: 255 / 255).opacity(0.72)
    static let night = Color(red: 0x03 / 255, green: 0x05 / 255, blue: 0x0c / 255)
}

/// Conto alla rovescia fino all'inizio, poi "In corso" con l'avanzamento, poi "Concluso".
/// Il timer è costruito su orari fissi: iOS lo aggiorna da solo, anche con l'app chiusa.
private struct Countdown: View {
    let attrs: VastityActivityAttributes
    let state: VastityActivityAttributes.ContentState
    let stale: Bool
    var compact = false

    var body: some View {
        let now = Date()
        if stale || state.phase == "done" || now >= attrs.end {
            Text(compact ? "✓" : attrs.finished)
        } else if state.phase == "live" || attrs.start <= now {
            if compact {
                Text(timerInterval: now...attrs.end, countsDown: true)
            } else {
                Text(attrs.liveNow)
            }
        } else {
            Text(timerInterval: now...attrs.start, countsDown: true)
        }
    }
}

struct VastityLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: VastityActivityAttributes.self) { context in
            LockScreenView(attrs: context.attributes, state: context.state, stale: context.isStale)
                .activityBackgroundTint(Palette.night.opacity(0.82))
                .activitySystemActionForegroundColor(Palette.accent)
        } dynamicIsland: { context in
            let a = context.attributes
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: a.symbol)
                        .font(.title2)
                        .foregroundStyle(Palette.accent)
                        .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Countdown(attrs: a, state: context.state, stale: context.isStale)
                        .font(.title3.monospacedDigit().weight(.semibold))
                        .foregroundStyle(Palette.accent)
                        .multilineTextAlignment(.trailing)
                        .frame(maxWidth: 110, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(a.title)
                        .font(.headline)
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(a.detail)
                            .font(.subheadline)
                            .foregroundStyle(Palette.ink2)
                            .lineLimit(1)
                        EventProgress(attrs: a)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(systemName: a.symbol)
                    .foregroundStyle(Palette.accent)
            } compactTrailing: {
                Countdown(attrs: a, state: context.state, stale: context.isStale, compact: true)
                    .font(.caption.monospacedDigit().weight(.semibold))
                    .foregroundStyle(Palette.accent)
                    .frame(maxWidth: 52)
            } minimal: {
                Image(systemName: a.symbol)
                    .foregroundStyle(Palette.accent)
            }
            .keylineTint(Palette.accent)
        }
    }
}

/// Barra che si riempie da sola durante l'evento (vuota prima, piena dopo).
private struct EventProgress: View {
    let attrs: VastityActivityAttributes
    var body: some View {
        ProgressView(timerInterval: attrs.start...attrs.end, countsDown: false) {
            EmptyView()
        } currentValueLabel: {
            EmptyView()
        }
        .tint(Palette.accent)
        .labelsHidden()
    }
}

private struct LockScreenView: View {
    let attrs: VastityActivityAttributes
    let state: VastityActivityAttributes.ContentState
    let stale: Bool

    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            Image(systemName: attrs.symbol)
                .font(.title2)
                .foregroundStyle(Palette.accent)
                .frame(width: 32)
            VStack(alignment: .leading, spacing: 4) {
                Text(attrs.title)
                    .font(.headline)
                    .foregroundStyle(.white)
                    .lineLimit(1)
                Text(attrs.detail)
                    .font(.subheadline)
                    .foregroundStyle(Palette.ink2)
                    .lineLimit(1)
                EventProgress(attrs: attrs)
                    .padding(.top, 2)
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 2) {
                if !(stale || state.phase == "done" || state.phase == "live" || attrs.start <= Date()) {
                    Text(attrs.startsIn)
                        .font(.caption)
                        .foregroundStyle(Palette.ink2)
                }
                Countdown(attrs: attrs, state: state, stale: stale)
                    .font(.title3.monospacedDigit().weight(.semibold))
                    .foregroundStyle(Palette.accent)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 110, alignment: .trailing)
            }
        }
        .padding(16)
    }
}
