# Project conventions

## Architecture

- All database access goes through `src/lib/db/repository.ts`.
- Components never import the Dexie `db` instance directly.
- Reason: storage stays swappable (iCloud sync is planned) without touching the UI. Preserve this boundary.

## Data model

- Sessions are a **discriminated union** on `kind: 'personal' | 'cafe'`. Narrow via `isPersonal` / `isCafe` from `db/types.ts` before reading kind-specific fields.
- `CafeSession.maker` is optional — set when the cafe is upfront about which matcha brand they source from. Most cafe logs won't have it.
- `cultivar` is a free-form string with curated chip suggestions (not an enum) — tea varieties vary widely.
- All timestamps (`brewedAt`, `openedAt`, `harvestDate`, `createdAt`, `updatedAt`) are ISO strings, not `Date` objects.
- Money is stored as integer cents (`priceCents`), never floats.
- Computed values (water:powder ratio, tin remaining grams, freshness window, "Again?" suggestion) are derived at read time, never stored.

## Scope discipline

- The app is **local-only**: IndexedDB via Dexie, no accounts, no backend, no network requests at all. Supabase sync was built, switched off after App Review (5.1.1) and removed in September 2026. App Privacy is "Data Not Collected".
- `PROJECT_PLAN.md` is the current plan and its phases are the unit of work. Do not pull a later phase's feature into an earlier one "to save time later."
- Any change to a Dexie row shape ships with a version bump and an `upgrade()` in the same commit, and a backup format bump if the file contract changes.

## Visual identity

- Two themes: `day` (default) and `night`. No `system` mode in v1.
- Theme persists in `localStorage` under key `chawan:theme`.
- Fonts self-hosted via Fontsource: Cormorant Garamond (display, italic primary), EB Garamond (body), IBM Plex Mono (mono). Deliberate divergence from the design handoff's Google Fonts link — keeps the PWA offline-first.
- Tea green (`--color-tea`) is for primary CTA fills, selection outlines, selection dots. Numerics + rails use `--color-data`, which drops to ink in day mode.

## iOS shell

- Built with the iOS 27 SDK, which makes the **scene lifecycle mandatory**: without it UIKit traps about six seconds after launch on iOS 27. `SceneDelegate.swift` uses the window UIKit already built from `Main.storyboard`. Do not restore Capacitor's template body, which builds a second window.
- Deployment target is **16.4** (Tailwind v4's real floor). The built CSS is still lowered to the iOS 15 floor and gated by `scripts/verify-bundle-css.mjs`; that is deliberately stricter than the target.
- The web view runs under the status bar. Pages take their top padding from the `pt-page` utility, never a flat `py-12`.
- Confirmations go through `confirmSheet()` from `$lib/confirm.svelte`, never `window.confirm`.
- Ship with `node scripts/asc-preflight.mjs` first, then `scripts/ship.sh`, never piped. An approved version closes its TestFlight train, so the marketing version must be above the live one.

## iPhone Duo

- The Duo is told apart from an iPad by the native shell, not by CSS: `HingePlugin.swift` (registered in `ViewController.swift`) reports the hinge, `src/lib/hinge.ts` sets `data-foldable` on `<html>`, and it is never cleared. WebKit on 27.2 has no viewport-segments support.
- Measured geometry (Buffy, on the simulator): folded 466×678pt; unfolded **951×669pt landscape, hinge down the middle**; the status column takes **84pt on the right** on both displays.
- Unfolded, every page uses both halves, with the fold BETWEEN columns. Two layouts in `layout.css`:
  - `.split` — the page (`.split-main`, the RIGHT half, the one you touch) beside a read-only pane (`.split-aside`, left). Today, Sessions, Tins, Catalog and the personal session form.
  - `.duo-flow` — a long page flows into two balanced columns whose gap sits on the fold. Insights, Settings, the detail pages, the cafe and tin forms.
- **The half you touch goes on the right** (the user's call, first made for Buffy). Apply it to any new two-pane layout.
- Keyed on `data-foldable` + `min-width: 860px`. `SPLIT_MIN_WIDTH` in `src/lib/split.svelte.ts` and `SPLIT_MIN` in the gate must match the CSS.
- A feature must never exist in one pose only. The tin history is the pane beside the form when unfolded and the History sheet everywhere else.
- Side safe areas are separate: `body` pads left and right by their insets, and anything `position: fixed` adds its own (tab rail, theme toggle, update prompt, the sheets).
- **Never put `env()` in an inline style.** The gate substitutes real insets into the built CSS only, so an inline one would be invisible to it.
- Gate: `npm run build && npm run verify:duo` — 13 routes × 5 poses. It is mutation-tested; if you change it, prove it still fails on a swapped pane.

## Label scan

- A photo of a tin is read on the device and matched against the catalog; a new tin's form fills itself. Native only — the web has no text recogniser, and there none of it renders.
- Two halves, kept apart. `LabelScanPlugin.swift` turns pixels into lines of text and nothing else. `src/lib/catalog/label-match.ts` decides what they mean (maker, product, grams) and is where every rule is unit-tested.
- **Live Text (`ImageAnalyzer`) is the engine; Vision is only the fallback.** Measured on macOS 27.2: `VNRecognizeTextRequest` returned no vertical Japanese at all, and most tins set the name vertically. Do not "simplify" the plugin down to Vision.
- This is recognition, not translation: 永寿 is "Eiju", not "eternal longevity". A product is only as findable as its `kanji` (and `labelNames`, the other forms a maker prints) in `matcha-catalog.ts`, and a new brand needs its marks in `BRAND_MARKS` (a `Record<BrandId, …>`, so the type-check says so).
- **Catalog names are load-bearing now. Take them from the maker's own shop, never from memory.** The seed data was not checked and 9 of its 20 entries were wrong (2026-11-27): a wrong kanji, a wrong label form, three teas that were not matcha, four products that did not exist. Copy the characters exactly, including 乃 for の.
- Makers do not sign tins the way their websites do. Marukyu's tin says 宇治 · a circled-久 logo · 小山園, so `小山園` alone must count — with 山政小山園, a different company, ruled out by name. Kanbayashi's says かんばやしの御抹茶. Ippodo's says only 一保堂.
- Real tins misread by a character. Live Text on Ippodo's own photo gave 雲限の昔 for 雲門の昔 and "MMON" for UMMON. For a maker already identified, a name of four or more characters that is exactly one character off — and the only product that is — comes back as `approximate`: shown as "Probably", offered, never applied unasked. The transcripts of the makers' product photos are in `label-match.test.ts`; add to them rather than loosening the rule.
- A tin outside the catalog is not a dead end: the label's weight, region and its own short Japanese lines (as tappable names) still reach the form.
- It fills the form, never the database. Applied unasked only on a new tin nobody has typed into; otherwise it offers. Undo restores the form exactly.
- Nothing leaves the phone. No network call, no key, `connect-src 'self'` unchanged — keep it that way, or App Privacy ("Data Not Collected") stops being true.
- Gate: `npm run build && npm run verify:scan`. It fakes the native bridge through Capacitor's own seam (`CapacitorCustomPlatform` + `PluginHeaders`), so there is no test hook in `src/`. Mutation-tested 10/10; if you change it, break the form on purpose and see it fail. It cannot tell you whether a real tin reads — that needs a phone. The whole path (photo picker → Live Text → bridge → form → saved tin) was run once on the iOS 27.2 simulator with mock labels.

## Journeys

- Gate: `npm run build && npm run verify:flows`. It uses the app start to finish — first run, the log, a cafe bowl, the catalog, time, awkward input, fingers, backup, dead ends — and checks the database as well as the screen. In CI and the ship gates. Every check in it failed, or would have, before the 2026-11-27 polish pass; mutation-tested then.
- `main { overflow-wrap: anywhere }` is what lets a typed name of any length break instead of widening the page. Its cost: a flex row may now squeeze an ordinary word in two. Anything that must stay whole says so (`whitespace-nowrap` on the stepper's number and the segmented labels), and the gate's "whole words" journey fails on any short word split at 320px. Add nowrap where it complains; do not remove the rule.
- Tap targets are sized where the control is drawn, not by a later pass: `Rating` lays transparent 44pt-tall buttons over each half-dot (the halves themselves were 5×10px), and `Stepper` steps on click but runs when held. A scroll that starts on a stepper must change nothing — that is why the step is on click, not pointerdown.
- A brew time is never in the future and never empty: both session forms go through `$lib/sessions/brew-time.ts`.
- A disabled Save says why, in a line beneath it (`blocker` in both session forms).
- The catalog link is visible and reversible on the tin form ("In the catalog as… · Unlink", or "The catalog has… · Link it" when a typed name matches). It uses the label matcher on what was typed.

## Commits

- Plain commit messages. **No `Co-Authored-By: Claude` trailers.**
- Worktree branch tracks `origin/main` but doesn't share its name; push with `git push origin HEAD:main`.

## Reference

- `docs/product-handoff.md` — original product spec (the matcha session log brief).
- `docs/design-handoff/` — Claude Design's deliverable: tokens, system, flow review, data model.
- `PROJECT_PLAN.md` — the current plan, from 1.2 onward.
- `ROADMAP.md` — the original build roadmap (May 2026). Still holds the locked design decisions; its phase 2 (sync) no longer exists.
