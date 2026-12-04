# Style lock · Vastity site

## Direction contract
- Thesis: the page is a flight outward. Every stop is ranked by how long its light takes to reach you.
- First viewport: the real flight video, recorded in the app, full bleed. Headline bottom-left, nothing else competes.
- System: static HTML, no build step, GSAP 3 + ScrollTrigger vendored in `js/`.
- Risk: the pinned journey pane (F3) with a log-scale light-time ruler. It is the page's one rule-break.

## Mood
Premium / dark, brand-locked. Palette and type were kept from the previous site and the app, not regenerated.

## Color contract (check_contrast.py --matrix)
text #eef2ff · bg #03050c · surface #070a14 · primary(ice) #8fb4ff · accent(warm) #ffcf8a · border rgba(255,255,255,.1)
ink-2 #abb0c0 (9.4:1 on bg) · ink-3 #7a8194 (5.2:1 on bg)
- Text-safe: text/bg, text/surface, ink-2/bg, ink-3/bg, primary/bg, accent/bg, accent/surface
- Decorative only: border/bg, primary/accent, text/primary
- Warm is reserved for "old light" (the far end of the journey) and the one-time-payment tag.

## Type
Space Grotesk 300-700 (display, wordmark) · Inter (body). Hero clamp(44px, 7.2vw, 100px)/1.02; h2 cap 56px.

## Shape & spacing
Radius tokens: --r-s 10 · --r-m 16 · --r-l 22 · --r-pill 999. Section padding --s-section clamp(96px, 14vw, 176px).
Section separation: padding only, hairline rules inside sections.

## Structure
Poster Fold · N3 floating pill · H3 video fold · F3 sticky stack + ruler · P4 stat strip · F6 ledger · C2/Ft4 close · Ft2 line.

## Assets
All imagery is captured from the app. Logo: the existing «Notte» planet mark, reused byte-for-byte. No stock, no illustrations.

## Do not
- Replace the mark, the fonts or the palette.
- Add copy with em dashes. All site copy exists in IT, EN and FR; new strings need all three.
