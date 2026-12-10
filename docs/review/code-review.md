# Nodal: code review (correctness, robustness, performance)

Reviewer: independent pass, 2026-12-11. Scope: `src/game`, `src/ui`, `src/plate`, `src/audio` as of HEAD `511cc84`
**plus the uncommitted working tree** (another agent was editing `loop.ts`, `game.svelte.ts`, `readout.ts`,
`RingOutSheet.svelte` and shell files during the review; findings marked *in-flight* concern that new code).
Line numbers are as of the last read (01:10). `svelte-check`: 0 errors, 0 warnings. `vitest`: 96/96 pass.

Status: **CONFIRMED** = reproduced (script given) or traced end to end. **PLAUSIBLE** = the code path is
real, the trigger depends on browser/OS behaviour I could not reproduce here.

Repro scripts (fresh Edge profile each run, never touch a real save):
- `shots/review-code/repro-save.mjs [pagehide-hidden|two-tabs|bow-hidden|held-uncapped|finale-bow]`
- `shots/review-code/repro-ui.mjs [stations-unseen|stall-time|stale-gain]`
- profiling scripts from the parallel profiling pass: `shots/review-code/profile-tabs.mjs`, `leak.mjs`,
  `ceremony.mjs` (see "Performance and leaks" below).

No blockers found: no path corrupts or deletes a save outright, `deserialize` is defensive, numbers are clamped
(`safe`, `MAX_NUMBER`), no NaN source found in the engine, no soft-lock found in the progression.

---

## Major

### M1. Closing a backgrounded tab throws away all the time it spent in the background — CONFIRMED
`src/ui/loop.ts:332-333` (`pagehide` / `beforeunload` → `save()`), `save()` at `:67`, stamp at `:63`.

- Scenario: the player switches away from the tab (hide → `save()` stamps T_hide, loop stops), leaves it for
  6 h, then closes the tab or the browser. `pagehide` calls `save()` again: the state is still the T_hide
  state, but the stamp is now `Date.now()`. On the next load `offlineSecondsSince` counts from the close,
  not from T_hide: the 6 h (up to the 8 h cap × efficiency) are never credited.
- Evidence: `repro-save.mjs pagehide-hidden` → save at hide `savedAtMs 1796918325070, time 1.70`; save at close
  `savedAtMs 1796939925070, time 1.70`: same state, stamp moved 21 600 s; time owed 21 600 s, credited 0 s.
  This is the normal end of an idle-game session ("leave it in a tab, close the laptop/browser at night").
- Fix: when the page is hidden the in-memory state is exactly what the hide-save wrote, so skip it:
  `window.addEventListener('pagehide', () => { if (!hiddenAt) save(); })` (same for `beforeunload`), or make
  `saveStamp()` return `hiddenAt - heldWallMs` while `hiddenAt` is set.

### M2. Two open tabs overwrite each other's save; closing a stale tab loses newer progress — CONFIRMED
`src/ui/loop.ts:67-80, 332-337` (no cross-tab coordination at all).

- Scenario: tab B (old) is hidden in the background; the player opens tab A, which loads B's save, and plays
  for an hour. Closing B fires `pagehide` → B writes its hour-old state over A's. If A is closed first, or
  the browser closes B last, the hour is gone. Two visible tabs also clobber each other every 15 s.
- Evidence: `repro-save.mjs two-tabs` → A saves resonance 1e12; B's `pagehide` writes 10; stored save after:
  `resonance: 10`.
- Fix: listen for `storage` events on `nodal.save` (or a `BroadcastChannel`); when another tab writes, set
  `writesBlocked = true` in this one and show "Nodal is open in another tab" with a "Play here" action that
  re-reads the save. M1's fix also stops the hidden-tab case.

### M3. Time is silently lost whenever a frame is longer than 0.25 s while the page stays visible — CONFIRMED (trigger PLAUSIBLE)
`src/ui/loop.ts:137` (`dt = Math.min(raw, 0.25) * clock.speed`; the rest of `raw` is dropped).

- Scenario: laptop lid closed / system sleep with the game in the foreground window (Chrome does not always fire
  `visibilitychange` for sleep), a long GC or main-thread stall, a heavily throttled but visible window. On
  resume the first frame has `raw` = minutes to hours; 0.25 s is credited, the rest never.
- Evidence: `repro-ui.mjs stall-time` → a 3.2 s visible stall credited 0.45 s of game time.
- Fix: in `frame()`, if `raw > 0.25` (and no ceremony), route `raw - 0.25` through `catchUp()` (it already
  picks plain ticks under 60 s and the offline report above), exactly like the hidden-tab path.

### M4. Hiding the tab while bowing leaves the bow noise sounding at full pressure in the background — CONFIRMED
`src/ui/loop.ts:314-321` (hide branch clears `bow.key/pointer` but stops the loop), `src/ui/bridge/audio.ts:147-174`
(`audio.bow()` is only ever sent from `audioFrame`), `src/audio/engine.ts:1101-1104` (pressure is a held target).

- Scenario: hold Space or the pointer on the plate and Ctrl+Tab / switch apps. The loop stops before any frame
  can send `audio.bow(0)`; the engine keeps the bowed-plate noise at pressure 1 (and its 14 resonators alive)
  until the player comes back. Tabs playing audio are not throttled, so it plays indefinitely.
- Evidence: `repro-save.mjs bow-hidden` → while bowing: `audio.bow(1)` every frame, `bowActive: true`;
  9 s after hide: 0 calls, `bowActive: true` (the engine's 7 s idle teardown never triggers), context `running`.
- Fix: in the hide branch call `game.audio?.bow(0)` and `game.plate?.bow(0)`. Consider also ducking/suspending
  the drone on hide (today the hum keeps playing in a background tab while the game itself is paused).

### M5. *In-flight:* time away during a ceremony is applied at full strength, past the 8 h cap — CONFIRMED path
`src/ui/loop.ts:323-328` (`heldSeconds += away`), `releaseHeld()` at `:119-128` (`G.tick(game.s, seconds)`).

- Scenario: the tab is hidden mid-ceremony and comes back before the safety timer has ended it. For the finale
  the safety timer is now 15 min (`game.svelte.ts:235`), so any absence up to 15 min during the finale is
  credited at 100 % instead of `applyOffline`'s efficiency (50 % without the upgrade). If the tab was frozen or
  discarded-and-restored (timers did not run; Edge sleeping tabs when sound is off, mobile Safari), any
  absence is credited in full and uncapped.
- Evidence: `repro-save.mjs held-uncapped` → ring-out ceremony, 10 h away, back before the timer:
  36 000.9 game seconds applied (cap 28 800 s × 0.5 = 14 400 s). `releaseHeld()` (`:119-128`) is a plain
  `G.tick` with no report either: the profiling pass (`ceremony.mjs b2`, hide + 120 s during a ring-out) saw
  the time applied and no offline sheet, during or after the ceremony.
- Fix: on return mid-ceremony, add at most `OFFLINE_SHEET_AFTER` seconds to `heldSeconds` and keep the rest as
  a pending `catchUp(rest)` (offline report) to run in `releaseHeld()`; or always call `catchUp(away)` and
  let the ceremony keep the plate/audio (the engine state change is what the hold is protecting, so cap it).

### M6. *In-flight:* bowing does nothing during the finale, though the finale leaves the plate open to bow — CONFIRMED
`src/ui/loop.ts:143-148` (no `G.setBow`/`G.tick` while any ceremony runs), `src/ui/movement/Ceremonies.svelte:575`
(`plateHit = true`: the plate is a hole in the tap-catcher "so the plate stays playable"), `bridge/plate.ts`
(plate bow follows `s.bow.amp`), `bridge/audio.ts:169` (bow sound follows `s.bow.pressure`).

- Scenario: during the 45 s+ finale (up to 15 min) the player holds the plate or Space: `state.bow.pressure`
  stays 0, amplitude frozen, no bow sound, no sand response.
- Evidence: `repro-save.mjs finale-bow` → finale running, `__nodal.bow(true)` for 1.5 s: `pressure: 0`,
  amp 0.600 → 0.600 (the bow arm's resting level).
- Fix: keep the engine still but let the bow through: during a `finale` ceremony call `G.setBow(s, bow.pressure)`
  and advance only the bow (`[amp, vel] = G.advanceBow(...)`), or simply exempt the finale from the hold
  (the finale re-asserts chord and drive every frame anyway). Also note: the ceremony root gets focus, and if
  it matches `:focus-visible` Space is treated as "a keyboard control" by `installKeyboardBow` and does not bow.

### M7. After the first unlock, audio is never resumed if the browser suspends the context (iOS, interruptions) — PLAUSIBLE
`src/ui/bridge/audio.ts:47-73` (gesture listeners removed once `audioReady`), `src/audio/engine.ts:1035-1079`
(resume only in `unlock()` / `setEnabled(true)`; no `statechange` handling).

- Scenario: iOS Safari (and Chrome on Android under some conditions) suspends or "interrupts" the
  AudioContext when the page is backgrounded or a call comes in; resuming requires `resume()` inside a gesture.
  The gesture listeners are gone and `audioReady` stays true, so the "Sound is off until you tap" notice never
  shows: the game is silent until the player toggles Sound in Settings.
- Fix: keep a cheap capture listener for `pointerdown`/`keydown` that calls `ctx.resume()` whenever
  `ctx.state !== 'running' && soundOn`; listen to `ctx.onstatechange` to flip `audioReady` and the notice.

### M8. Debug URL parameters write into the player's real save — CONFIRMED (trace)
`src/ui/debug.ts:55` (`savingDisabled` covers `nosave`, `fresh`, `jump` only), `src/ui/loop.ts:294`
(`?grant=` applied, then `save()` at boot), `?speed=` (`clock.speed` up to 10 000×) and
`window.__nodal.grant/speed` likewise.

- Scenario: a link with `?grant=1e30` or `?speed=50` (from a screenshot script, a bug report, a forum) opened in
  the player's browser permanently changes their save; `?sheet=erase` opens the erase confirm.
- Fix: treat `grant`/`speed` like `jump` (`writesBlocked = true` when used, from the URL or `__nodal`), or gate
  the debug hooks on `import.meta.env.DEV`.

---

## Minor

### m1. Stations tab: a newly recorded phenomenon is never marked seen while the tab is open — CONFIRMED
`src/ui/movement/StationsPanel.svelte:39-42` (`unseen` derived returns `new Set(...)` every frame) and the
effect at `:78-91` (clears and re-arms its 2 s timer every time `unseen` changes, i.e. every frame).
- Evidence: `repro-ui.mjs stations-unseen` → `phenomenon:impulse` still unseen after 4 s on the tab. The
  timer is cleared on unmount, so the Stations tab's lamp dot comes back every time the player leaves it.
- Fix: key the effect on the joined key string (`const keys = $derived(game.s.unseen.filter(...).join('|'))`),
  or arm the timer once per key like `TuningPanel.seeLater`.

### m2. Ceremonies show and announce the gain from when the sheet opened, not what was granted — CONFIRMED
`src/ui/sheets/RingOutSheet.svelte:10,32`, `RestSheet.svelte:11,22`, `DescendSheet.svelte:15,29`
(`gain`/`to` read once at mount and passed as ceremony data; the run keeps earning while the sheet is open).
- Evidence: `repro-ui.mjs stale-gain` → sheet opened at gain 2, confirmed at 76: ceremony shows 2, 76 granted.
  Descend has the same shape for `to` (the depth line glides to the stale depth, then jumps).
- Fix: in `confirm()`, start the ceremony with the result: compute `G.prestigeView(game.s)` / `depthView` at
  click time, or call the action first and pass `Number(r.detail)` (the ceremony only needs the data at 7 s).

### m3. A short absence just over a minute is credited less than one just under — CONFIRMED (trace)
`src/ui/loop.ts:103-117` (`catchUp`: ≤ 60 s → full-strength ticks; > 60 s → `applyOffline` at 50 %).
- 59 s away → 59 s credited; 61 s away → 30.5 s. Fix: credit the first 60 s at full strength and only the
  excess through `applyOffline`, or use one rule.

### m4. Phone: rotating with a sheet open leaves the plate force-docked — CONFIRMED (trace)
`src/ui/sheets/Sheet.svelte:46,61` (`if (game.ui.phone) forceDock(...)` on mount and destroy),
`src/ui/shell/dock.ts:35-38, 57`.
- Open a sheet in portrait (forced = 1), rotate past 640 px, close it: the destroy skips `forceDock(false)`;
  back in portrait `update()` uses `max(pScroll, forced=1)` and the plate stays at 64 px until another sheet
  opens and closes. Fix: always call `forceDock(false)` on destroy; reset `forced` in `enable()`.

### m5. Re-opening a sheet kind while it is animating out leaves the score inert with no sheet — PLAUSIBLE
`src/ui/sheets/SheetHost.svelte:35-47`. If `game.ui.sheet` is set back to the same kind during the close
spring (`k && closing` branch), the Sheet's `leave()` has already run, its `onclosed` → `closed()` sees
`game.ui.sheet === shown` and unmounts it. `game.ui.sheet` stays set: `scoreInert` is true, Space does not
bow, B does nothing, nothing on screen can clear it (reload only). Reachable programmatically
(`catchUp` → `openSheet('offline')`), not by clicks (the scrim covers the openers).
Fix: in `closed()`, if `game.ui.sheet === shown`, bump `serial` to remount instead of clearing `shown`.

### m6. A second offline report is dropped while the first offline sheet is still open — CONFIRMED (trace)
`src/ui/loop.ts:107` + `SheetHost.svelte:32-42` (same kind, not closing → nothing happens) +
`OfflineSheet.svelte:8` (reads `sheetData` once). The second absence is applied but never reported.
Fix: merge reports, or key the host on `sheetData` identity.

### m7. Plate pointer state survives a hide/blur; the next press can be ignored — PLAUSIBLE
`src/ui/bridge/input.ts:51` (`if (id !== null) return`), `:131-134` and `loop.ts:319-320` clear `bow.pointer`
but not the action's private `id`. If the `pointerup` for the captured pointer never arrives (released in
another tab/app), the first mouse press after returning is swallowed; a stuck touch id blocks touch bowing
until a `lostpointercapture` for that id. Fix: expose a `reset()` from `plateInput` and call it on hide/blur.

### m8. The finale cannot be replayed; closing the tab during it loses the ending — CONFIRMED (trace)
`src/ui/sheets/EndingSheet.svelte:16-21` commits `playFirstSound` (and the next save writes `ended: true`)
at the start of a 45 s+ sequence; nothing re-opens the finale. Fix: a "Hear the first sound again" entry in
free play (e.g. Figures/Depth) that runs `startCeremony('finale')` without the action.

### m9. Scrubbing a tuning string tunes (and discovers chords) at every fret it crosses — CONFIRMED (trace)
`src/ui/panels/tuning/TuningString.svelte:122,143` (`retune()` on every move) → `TuningPanel.tuneVoice` →
`G.tune` → `checkUnlocks`. Sweeping strings back and forth finds every formable named chord (permanent
`found` bonuses) without solving anything, and each crossing switches the Tuning hand off
(`actions.ts:66`). Fix: preview the pitch while dragging (audio only) and commit `G.tune` on release.

### m10. Late free play: at the 1e300 clamp, infinitely priced units and modes become affordable — PLAUSIBLE
`economy.ts:354-360, 376-379` (`safe()` clamps a cost that is really `Infinity` to 1e300) and
`economy.ts:13-18` (resonance clamps to the same 1e300). `cost <= resonance` then holds, the purchase sets
resonance to 0 and the next step refills it; with the Mode finder, `mode` climbs without bound (sanitize later
clamps it to 5000). Only reachable after very long free play. Fix: treat a clamped cost as unaffordable
(`if (!(first < MAX_NUMBER)) return fail(...)`).

### m11. Figure-book thumbnail cache can hold ~480 canvases, regenerated on every resize step — PLAUSIBLE
`src/ui/panels/figures/thumbs.ts:6-20` keys on `cssPx|color|dpr`; a window drag produces a new size per
frame (new canvases for every visible cell, synchronous marching squares). At 80 px × dpr 2 that is ~100 KB
per canvas, ~48 MB at the cap. Measured at a fixed size it stays small (one-time +2 MB / +590 detached nodes,
then flat over 240 tab switches), so the risk is only resize drags and movement/colour changes.
Fix: quantise `cssPx` (e.g. to 8 px), debounce the RO measure, lower MAX.

### m12. Nits
- `Slider.svelte:20-28` → `setVolume` → `savePrefs()`: a synchronous `localStorage.setItem` per pointermove.
- `loop.ts:255`: each reload before the intro is dismissed stores another `nodal.save.unreadable-<ts>` copy.
- `ModeButton.svelte:34-40`, `VoiceRow.svelte:103-108`: `aria-label` strings rebuilt every frame (wait text
  and percent change with resonance), so the attribute is rewritten ~60×/s on focused controls.

---

## Performance and leaks (measured; nothing over budget, no leak)

From the parallel profiling pass, code as of ~00:54 (`shots/review-code/profile-tabs.mjs`, `leak.mjs`,
`leak-tabs-long.mjs`, output in `leak-out.txt`). Headless Edge, no vsync (~220 fps), fast desktop CPU.

- Per frame, `game.bump()` + `flushSync()` costs 0.2–0.75 ms depending on tab (worst: Movement II Stations
  0.75 ms; Perseus Tuning 1.8 ms total script per frame). The engine tick is ~0.01 ms. Nothing near 4 ms.
  Single 74–96 ms frames were seen on tab switches (Stations, M3 Voices), not as a steady cost.
- 2 min at `?speed=50` (Movement II and III): heap flat at 5.3–6.7 MB (slope ≤ 0.04 MB / 10 s), DOM nodes
  flat, listeners grow only as rows appear, then flat.
- 240 tab switches: one-time +2 MB / +590 nodes step (thumbnail cache), then flat; listeners constant.
- Per-frame selector work (`chordView` in Caption, `prestigeView` ×2 + `depthView` in VoicesPanel,
  `voiceView` per row, per-frame `aria-label` rewrites) is real but cheap at these sizes; worth gating on a
  signature like the Tuning/Figures panels do only if low-end phones show it.

## Checked and fine

- Ceremony double-confirm (Enter twice 30 ms apart, Enter held, double-click): exactly one ceremony and one
  action each time (`ceremony.mjs a1-a3`). The `.hit` layer and capture keydown swallow the repeat.
- Save format: `deserialize` never throws, `sanitize` clamps every count, unreadable saves are backed up
  before being replaced, quota errors surface a notice instead of throwing, import validates before replacing.
- Engine: costs and production are `safe()`-clamped; no NaN source found; ring-out/descend reject zero gain.
- Plate: WebGL context loss/restore is handled (rebake); ResizeObserver only sets a flag (no resize loop);
  DPR changes are watched. (The UI is never told about a lost context; harmless while restore works.)
- No console errors in any run (one transient HMR import error while another agent edited `readout.ts`).
- Debug only: `jump()` during a ceremony does not end it; the ceremony finishes over the new state showing
  the old gain. Not reachable in play.
