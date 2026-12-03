# UI polish + Dynamic Island (Live Activities)

## Intent
Subtle polish of the existing interface (no new layout, navigation, palette or identity) and a first
Dynamic Island / Live Activity: a countdown that keeps running on the Lock Screen and in the Island
while the phone is in a pocket, so people get outside in time for an ISS pass or a sky event.

## Goals
- One glass recipe in three levels (chip, panel, sheet) instead of 13 blur radii and 6 tints.
- One transition per element (remove the duplicated `.top/.bottom/...` declarations).
- A shorter type scale: small sizes collapsed, 11 px minimum.
- Safe-area tokens `--safe-l` / `--safe-r` defined and used (landscape: the Island sits on a side).
- Status box no longer hidden under the info sheet in landscape.
- Live Activity for ISS passes (Tonight panel) and sky events (Alerts panel).

## Non-goals / anti-goals
- No redesign, no new colours, no moved controls.
- No server and no push notifications (approach B): activities start from the app.
- No "live tracking" or "night mode" in the Island: the web view sleeps in the background, so
  there is nothing to update them.

## Approaches considered
- **A (chosen):** native Capacitor plugin (Swift, like `GlassDock.swift`) + Widget extension target.
  Timers built from fixed dates (`Text(timerInterval:)`, `ProgressView(timerInterval:)`), so iOS
  keeps them ticking with the app asleep. Phase and end are refreshed when the app comes back.
- B: A + APNs push updates (start with app closed, phase switches). Needs a backend and a push key.
- C: community Capacitor plugin. Still needs the extension; less control, extra dependency.

## Design
- `ios/App/Shared/VastityActivityAttributes.swift` (in both targets): kind, title, detail, start,
  end, symbol, localized labels; `ContentState.phase` = upcoming | live | done.
- `ios/App/App/LiveActivityPlugin.swift`: `available`, `start`, `end`. One activity at a time;
  `staleDate = end`; on app activation, past activities are ended and started ones move to `live`.
- `ios/App/VastityLiveActivity/` extension (iOS 16.1+): Lock Screen view, Island compact
  (symbol + countdown), minimal (symbol), expanded (title, detail, countdown, progress through the
  event). Accent `#8fb4ff` on the app's dark glass.
- App target stays at iOS 15: `ActivityKit` weak-linked, all calls behind `@available(iOS 16.1, *)`.
- Web side: `native.liveActivity` wrapper; buttons appear only in the native iOS app when
  Live Activities are available (Tonight: ISS rows; Alerts: each event).

## Left to the builder
Exact symbol per event type, copy in IT/EN/FR, mapping of existing sizes onto the scale.
