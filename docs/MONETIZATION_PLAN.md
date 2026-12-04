# Vastity — monetization plan (free / ads / Pro) and store screenshots

Status: proposal, not implemented. Version baseline: 0.8.18.

## 1. The model in one picture

```
App start ─► FULL quality (ultra) ─► 20 min of *active* use ─► gate sheet (at a natural pause)
                                                                 ├─ Watch an ad   → +20 min FULL
                                                                 ├─ Get Pro       → FULL forever, no ads, all items
                                                                 └─ Keep going    → STANDARD quality
```

Three entitlement states, one source of truth (`src/core/entitlements.ts`, new):

| State | Quality | Items | Ads | How you get it |
|---|---|---|---|---|
| `full` (trial or ad pass) | `ultra` (or `high` on weak GPUs, see §3) | Free + Explorer | — | first 20 active min **per day**, or a rewarded ad (+20 min) |
| `standard` | `min(detectedTier, 'mid')` | Free + whatever was earned | offered, never forced | after the window runs out |
| `pro` | user's choice, up to `ultra` | everything | none | one-time purchase (or restore) |

Recommendation: **only rewarded ads, always opt-in.** No forced interstitials in the middle of a sky
session: they wreck ratings for an immersive app and the "Keep going" path already sells Pro well.

## 2. The 20-minute counter (`src/core/usageClock.ts`, new)

Counts real use only:

- Ticks in the render loop with `dt` (clamped to 0.25 s, so a stalled frame can't add minutes).
- Paused when: app in background (`@capacitor/app` `appStateChange`, plus `visibilitychange` on web),
  screen locked, or **idle** — no touch, no key, no meaningful device-orientation change for 90 s.
  (Compass users hold the phone still, so orientation change counts as activity, with a threshold.)
- Persisted every 5 s to localStorage as `{ day, usedMs, passUntilMs, lastWall }`.
- **Reset rule (decision needed, recommended: per calendar day, local time).** Per-launch reset is
  defeated by killing the app; "once ever" is too stingy for a free astronomy app.
- Clock-rollback guard: if wall time goes backwards vs `lastWall`, don't reset the day.
- Accept that a client-side counter is bypassable by a determined user. Pro is the part that is
  receipt-validated; the counter only has to be fair and annoying-proof, not unbreakable.

**When the window ends:** don't cut mid-warp. Set `gatePending`, then open the sheet at the next
natural pause (trip arrival, panel closed, mode switch), with a hard cap of 60 s grace.
Pro users never see the counter. Show remaining full time as a small chip in settings, not on screen.

## 3. Quality switching (refactor of `src/core/quality.ts`)

Today `quality` is computed once at module load and the particle systems read it at construction,
and "auto" already means `ultra`. So the "start at maximum" requirement is already met. What's missing:

1. Make `quality` mutable and add `setTier(tier)` that emits `bus.emit('quality', …)`.
2. Live-switchable without rebuild: `maxDpr` (via `AdaptiveResolution`), streak count, post effects.
3. Needs rebuild: `galaxyParticles`, `dustParticles`, `sphereSegments`, texture set (`1k/2k/4k`).
   Each owner (`render/background.ts`, `render/streaks.ts`, `space/ShipView.ts`, `core/textures.ts`)
   gets a `rebuild(quality)` method; dispose old geometry/textures to avoid GPU leaks.
   Fallback if that's too invasive for v1: a cross-fade "Switching to standard quality…" plus a soft
   reload that restores mode/target/time (state is already in `state.ts`).
4. Downgrade must look intentional: a 600 ms fade, not a pop.
5. Interaction with the existing lag prompt (`lagChoice`): a user who chose "reduce" stays reduced
   even inside the full window — performance beats marketing.
6. Settings `qualityControl()` (`src/ui/panels.ts:812`): `high`/`ultra` show a lock for non-Pro users
   outside the full window; tapping opens the same gate sheet.

## 4. Unlockable item tiers (`src/features/unlocks.ts`, new)

A single table maps object refs / features to a tier, checked wherever an object is opened
(`features/objects.ts`, `ShipView.placeNear`, tours). Locked items still appear in search and the sky
(greyed with a lock) — seeing them is the advert.

Proposed default (decision needed — you own this list):

| Tier | Contents | Unlock |
|---|---|---|
| **Free** | Tonight's sky, Moon, planets, ISS/satellites, Solar System flights, first exit from the Milky Way, daily missions | always |
| **Explorer** | Andromeda and other galaxies, the M87 black hole, full exoplanet list (beyond top ~50), guided tours, Moon atlas | earn via missions/rank (reuse `features/missions.ts` XP and badges) **or** one rewarded ad = that item for 24 h |
| **Pro** | Everything, all quality tiers permanently, no ads, astrophoto planner, widgets, cloud backup | purchase |

Tie Explorer unlocks to the mission system you already have: it turns the paywall into progress.

## 5. Native stack (both iOS and Android)

| Need | Choice | Why |
|---|---|---|
| Rewarded ads + GDPR consent + ATT | `@capacitor-community/admob` (Capacitor 7 line) | One plugin, both platforms, includes Google UMP consent and the iOS ATT prompt |
| Purchases | RevenueCat `@revenuecat/purchases-capacitor` | StoreKit 2 + Play Billing, receipt validation and "restore" with no backend of your own; free tier covers launch |
| Web build (GitHub Pages) | no ads, no purchases | Counter still runs; gate offers "Get the app" + "Keep going". (Decision: or leave web fully free as a demo.) |

Wrappers: `src/native/ads.ts` (`init()`, `showRewarded(): Promise<boolean>`), `src/native/purchases.ts`
(`isPro()`, `buyPro()`, `restore()`). Debug builds use Google's public test ad units; release builds
read the real IDs from `src/native/adsConfig.ts`.

Order at launch: UMP consent form (EEA/UK/US-states) → ATT prompt (iOS, only if personalized ads) →
`AdMob.initialize()` → preload one rewarded ad. Never preload before consent.

Gate sheet (`src/features/paywall.ts`): same glass style as the rest of the UI, it/en/fr/es/de via `tx()`,
three buttons, plus "Restore purchases" (Apple requires it to be reachable) in Settings.

## 6. Store & legal changes this triggers (blocking for release)

The current `store/README.md` answers ("no tracking, no data collected, no purchases") become false.

- **Privacy policy** (`public/privacy.html`): add AdMob (device identifiers, ad interaction, coarse
  location for ads), RevenueCat (purchase history, anonymous app user ID).
- **App Store privacy label:** Identifiers (Device ID), Usage Data, Diagnostics → "Third-Party
  Advertising"; "Used to track you" = yes only if you ask ATT and serve personalized ads.
- **Info.plist:** `GADApplicationIdentifier`, `NSUserTrackingUsageDescription`, Google's
  `SKAdNetworkItems` list.
- **AndroidManifest:** `com.google.android.gms.ads.APPLICATION_ID` meta-data; `AD_ID` permission.
- **Play Console:** "Contains ads" = yes; Data safety form updated; **Target audience 13+**
  (if you include under-13s, Google Families policy applies and limits ad SDKs/personalization).
- **Age rating:** stays low (4+/PEGI 3) but the questionnaires must declare ads and in-app purchases.
- **Apple 2.3.2:** screenshots/description that show Pro-only features must say they require a purchase.
- **app-ads.txt:** must sit at the **root of the developer website domain** in the store listing.
  `cloudsquireit.github.io/Vastity/` is a sub-path, so you need either a `cloudsquireit.github.io`
  user-pages repo or a custom domain (e.g. `vastity.app`) serving `/app-ads.txt`. Without it, AdMob
  fill and revenue drop sharply.

## 7. Store screenshots — "seamless" glass panorama

Goal: like the reference — big two-line headline with one accent word, glass cards, a device frame,
and artwork that **flows continuously across neighbouring screenshots** so the row reads as one image.

Pipeline (extends what exists — `tests/store-shots.cjs` → `store/compose.py`):

1. **Capture** at Pro/ultra quality (`?q=ultra`, not `high`), `deviceScaleFactor: 3`, UI chrome hidden
   for the backdrop pass and visible for the in-frame pass. Add a `SHOT_CLEAN=1` mode.
2. **New `store/panorama.py`:** builds one canvas `N × panelWidth` wide:
   - backdrop = a clean, wide render of a scene (Milky Way / nebula) stretched across all panels,
     darkened with a soft violet→indigo gradient (Vastity's night palette instead of the reference's
     lavender — same mood, on-brand);
   - per panel: headline (Space Grotesk 700, accent word in Inter Italic since Space Grotesk has no
     italic), a generically drawn phone frame (no Apple artwork) holding the in-app capture, 1–2
     frosted-glass chips ("6,000+ exoplanets", "Real-time sky");
   - **bridge elements** (a planet, the ISS, a galaxy, a light-trail) placed across panel seams so
     each cut lands mid-object — that's what makes it feel seamless;
   - then slice into the exact store sizes.
3. Outputs, per language (it/en/fr): App Store iPhone 6.9″, iPad 13″, Play phone, Play feature
   graphic — same folders as today, so `fastlane deliver/supply` keeps working.

Orientation: current captures are landscape (iPhone 2868×1320). The reference is portrait. Stores
let you upload either; portrait thumbnails take more room in search results. Decision: if the app
supports portrait for the sky view, capture portrait too.

A hand-holding-phone photo like the reference needs a licensed stock photo — supply one if wanted.

## 8. What you need to provide (configuration)

Nothing secret goes in the repo. App IDs and ad unit IDs are public (they ship in the binary).

**Accounts / consoles (only you can do these):**
1. **AdMob account** → add two apps (iOS `app.vastity`, Android `app.vastity`) → send me:
   - iOS App ID and Android App ID (`ca-app-pub-…~…`)
   - one **Rewarded** ad unit ID per platform (`ca-app-pub-…/…`)
2. **AdMob → Privacy & messaging:** publish a GDPR consent message (and US-states message), and an
   IDFA explainer message for iOS.
3. **App Store Connect:** sign the **Paid Apps Agreement**, add banking + tax; create a
   non-consumable IAP, e.g. `app.vastity.pro`; create an In-App Purchase API key (.p8).
4. **Play Console:** payments profile; create in-app product `app.vastity.pro`; a service account
   with financial access (JSON) for RevenueCat.
5. **RevenueCat:** create project, upload the .p8 and the Play JSON **there** (never in git), create
   entitlement `pro` → send me the two **public** SDK keys (`appl_…`, `goog_…`).
6. **Domain for app-ads.txt** (see §6) — tell me which.

**Decisions:**
- Price of Pro — proposal: one-time **€6.99 / $6.99**, launch price **€4.99 / $4.99** for the first
  3–4 weeks, ceiling €9.99. Net per €6.99 sale in Italy ≈ €4.87 (minus 22% VAT, minus 15% store fee
  under Apple's Small Business Program / Google's first-$1M rate). No subscription at launch.
- Reset rule for the free 20 min (recommended: per day).
- Final tier table (§4).
- Web build: gated or fully free.
- Personalized ads + ATT, or non-personalized only (simpler labels, lower revenue).
- Screenshot palette: dark-violet on-brand (recommended) or light lavender like the reference.

## 9. Build order

1. `usageClock` + `entitlements` + unit tests (day rollover, background pause, idle, clock rollback).
2. `quality.ts` live switching + settings locks.
3. Gate sheet UI (web, with fake ad/purchase stubs) — fully testable before any account exists.
4. `unlocks.ts` + lock UI on objects/tours.
5. AdMob + UMP + ATT wrapper (test IDs) → device test on one iPhone and one Android.
6. RevenueCat purchase + restore → sandbox/licence-tester purchases on both stores.
7. Privacy policy, labels, store questionnaires, app-ads.txt.
8. Panorama screenshots, all languages.

Steps 1–4 and 8 need nothing from you; 5–7 wait on §8.
