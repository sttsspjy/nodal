# Nodal engine API (`src/game`)

Pure TypeScript: no DOM, no Svelte, no timers, no `Math.random` (cosmetic picks use a seeded RNG
stored in the state). Import everything from `src/game` (`src/game/index.ts`). Design and numbers:
[GAME.md](GAME.md).

## How the UI should use it

```ts
import * as G from './game';

// load (never throws)
const { state, error } = G.deserialize(localStorage.getItem('nodal') ?? '');
const away = G.offlineSecondsSince(state, Date.now());
const report = away > 30 ? G.applyOffline(state, away) : null;   // show it, then drain its events
G.drainEvents(state);

// every animation frame
G.setBow(state, holding ? 1 : 0);       // pointer / Space
G.tick(state, dtSeconds);               // any dt; mutates state in place
for (const e of G.drainEvents(state)) react(e);
version++;                               // the UI's own change counter, see below

// actions return { ok: true } or { ok: false, reason, message }
const r = G.buyVoice(state, 'fork', 1);
if (!r.ok) audio.cue('deny');

// save every G.AUTOSAVE_MS and on visibilitychange / pagehide
localStorage.setItem('nodal', G.serialize(state, Date.now()));
```

- **Mutation.** `tick`, actions, `setBow`, `markSeen`, `applyOffline` and `debugGrant` mutate the
  state you pass. Everything else is read-only. With Svelte 5, keep the state as a plain object
  (`$state.raw`, not a deep proxy: a tick makes thousands of writes) and bump a counter after each
  frame and action; derive views from selectors that read the counter.
- **Determinism.** Same state + same calls = same result, for any frame size: 1/60 s frames,
  0.5 s ticks and one 12-hour tick agree (see GAME.md §12 for the tolerance).
- **Numbers** in the state are always finite and ≤ 1e300 (`MAX_NUMBER`). Prices (`voiceCost`,
  `modeCost`, view fields `cost1`, `cost10`, `costMax`, `nextCost`) are `Infinity` once they pass
  that ceiling: unaffordable, never bought (only reachable in very long free play). `format()`
  shows `∞`. Use `format()` for display.
- **Figures** use the PLATE_API convention: pass `currentFigure(state)` (or an event's `figure`)
  straight to `plate.setFigure()`. Station coordinates are plate coordinates (x right, y down,
  inside the unit disc), so `plate.clientToPlate()` output goes straight into `placeStation()`.
- **Audio:** `audio.setVoices(chordForAudio(state))`, `audio.setFundamental(audioRootHz(state))`,
  `audio.bow(state.bow.pressure)`. Plate: `plate.bow(Math.min(1, state.bow.amp))` shows the bow arm
  too; `plate.setDrive(...)` can follow `production(state).total` on a log scale.

## State and types (`types.ts`)

| Export | Description |
|---|---|
| `VOICE_IDS`, `VoiceId` | The 15 voice ids in order (fork … first). |
| `Movement` | `1 \| 2 \| 3`. |
| `Shape` | `'square' \| 'circle' \| 'sphere'`. |
| `Figure` | `{ shape, m, n, variant?, l? }`. Square: m < n, variant 0 = difference, 1 = sum. Circle: m = nodal circles counting the rim (≥ 1), n = nodal diameters. Sphere: l = degree, m = order, n = l. |
| `PHENOMENON_IDS`, `PhenomenonId` | `evensong, impulse, whalesong, infrasound, hum`. |
| `AUTO_KEYS`, `AutoKey` | Automation toggles: `workshop, earth, sky, modes, tune, array` (active only if the upgrade is owned). |
| `VoiceState` | `{ owned, revealed, ratio }` per voice. |
| `StationState` | `{ x, y, placed, target, progress 0..1, quality 0..1 }`. |
| `BowState` | `{ pressure 0..1 (input), amp (plate amplitude, ≤ 1.5), vel }`. |
| `GameStats` | Ring-outs, rests, descents, purchases, bow seconds, movement start times, first ring-out time, best run, longest run. |
| `GameEvent`, `GameEventType` | Event union, see below. Every event has `t` (game seconds). |
| `FeatureId` | `bow, modes, tuning, ringOut, overtones, stations, descent, freePlay`: what the UI should show. |
| `GameState` | The whole game. Key fields: `resonance`, `runEarned`, `movement`, `mode`, `voices`, `ratios`, `chords`, `figures`, `features`, `overtones`, `upgrades`, `bow`, `auto`, `stations`, `recordings`, `captures`, `depth`, `ended`, `unseen`, `stats`, `events`, `savedAtMs`. |
| `ActionResult` | `{ ok: true, detail? } \| { ok: false, reason: FailReason, message }`. `message` is player-facing. |
| `FailReason` | `unknown-id, locked, cannot-afford, already-owned, requirements, not-available, invalid-argument, ended`. |

## Lifecycle

| Export | Description |
|---|---|
| `newGame(seed?)` | A fresh game (Resonance 10: enough for the first fork). |
| `cloneState(state)` | Deep copy. |
| `tick(state, dt)` | Advance dt seconds (≤ 30 days; ≤ 0 / NaN ignored). Bow dynamics, production, stations, automation (every 1 s), unlock checks. |
| `MAX_TICK_SECONDS` | 30 days. |
| `advanceBow(amp, vel, target, h, tau)` | The closed-form bow model (spring rise / exponential ring-down), for UI previews. |
| `bowTarget(state)` | `max(pressure, bow arm level)`. |
| `ringDownTau(state)` | Current ring-down time constant (s). |
| `applyOffline(state, seconds)` → `OfflineReport` | Simulate time away: bow released, capped at 8 h, × offline efficiency. Report: `awaySeconds, simulatedSeconds, capped, capSeconds, efficiency, resonanceGained, recordingsGained, captures, modesGained, voicesBought, events` (notable only). Routine events are dropped from the queue; notable ones stay in `state.events` too. |
| `offlineSecondsSince(state, nowMs)` | Seconds since `savedAtMs` (0 if never saved). |

## Actions (`actions.ts`)

All validate first and change nothing on failure.

| Export | Fails with | Description |
|---|---|---|
| `buyVoice(state, id, 1 \| 10 \| 'max')` | unknown-id, locked, cannot-afford, invalid-argument | Buy units (10 is all-or-nothing). `detail` = count bought. |
| `buyMode(state)` | locked, cannot-afford | Next mode: ×production, new figure (`modeReached`). |
| `tune(state, id, ratio)` | unknown-id, locked | Set a voice's ratio (must be unlocked). A real change switches auto-tune off. |
| `applyAutoTune(state)` | locked | One-shot best tuning (needs the Tuning hand). |
| `buyUpgrade(state, id)` | unknown-id, already-owned, locked (later movement), requirements, cannot-afford | Spend Overtones on a tree node. |
| `upgradeStatus(state, id)` | | `'owned' \| 'available' \| 'locked' \| 'hidden' \| 'unknown'`. |
| `ringOut(state)` | not-available | Prestige: grant `ringOutGain`, reset the run. `detail` = Overtones. |
| `rest(state)` | not-available (Movement III), requirements | End the movement: Overtones, next movement, reset the run. |
| `descend(state)` | locked (not Movement III), not-available | Movement III: go to `reachableDepth`, grant Overtones, reset the run. `detail` = octaves gained. |
| `playFirstSound(state)` | requirements, ended | The ending. Then free play (`state.ended`). |
| `placeStation(state, i, x, y)` | locked (not Movement II), invalid-argument | Move station i (plate coords, inside the disc; clamped to r ≤ 0.98). |
| `setStationTarget(state, i, phenomenon)` | locked, invalid-argument, unknown-id | Choose what a station listens for (resets its progress). |
| `setBow(state, pressure)` | | Manual bow pressure 0..1. Amplitude follows in `tick`. |
| `setAuto(state, key, on)` | unknown-id, locked | Toggle an owned automation. |
| `markSeen(state, key)` | | Clear a "new" badge (`'*'` clears all). |
| `BuyAmount` | | `1 \| 10 \| 'max'`. |

## Selectors (`selectors.ts`, read-only)

| Export | Returns |
|---|---|
| `production(state)` | `Rates`: `{ global, voices: Record<VoiceId, number>, voiceTotal, bowFull, bowNow, total }` per second. |
| `multipliers(state)` | `MultBreakdown`: `upgrades, modes, consonance, heldChords, foundChords, movement, recordings, depth, coda, total`. |
| `visibleVoices(state)` | `VoiceView[]`: revealed voices of movements reached, plus one teaser (`revealed: false`, `unlockHint`). |
| `voiceView(state, id, rates?)` | `VoiceView`: `owned, ratio, cost1, cost10, maxCount, costMax, canBuy1, canBuy10, unitRate, rate, share, nextMilestone, milestoneMult` (total so far), `milestoneStep` (×2 or ×2.5 per milestone), `level, flavor, hz, hzLabel, unlockHint, isNew` (true from reveal until first owned, by hand or by an autobuyer). |
| `milestoneMultiplier(state)` | What each voice milestone multiplies by now (2, or 2.5 after the 10th harmonic). |
| `movementMultiplier(movement)` | Permanent production multiplier of a movement: 1, 3, 10 (`MOVEMENT_MULT`). |
| `voiceLevel(owned)` | Audio level 0..1 for a count. |
| `currentFigure(state)` | The figure on the plate now. |
| `modeView(state)` | `ModeView`: `mode, figure, nextFigure, nextCost, canBuy, perMode, total, unlocked`. |
| `figureBook(state, perShape = 24)` | `Record<Shape, FigureBookEntry[]>` (`{ key, figure, seen }`), at least `perShape` per shape. |
| `seenFigures(state)` | Figures seen, in order. |
| `chordForAudio(state)` | `AudioVoice[]` = `{ id, ratio (number), level 0..1 }` per owned voice: feed `audio.setVoices`. |
| `palette(state)` | `RatioView[]`: unlocked ratios `{ id, name, value, cents, isNew }`, low to high. |
| `chordView(state)` | `ChordView`: `notes, integers, label ("4:5:6"), harmonicity, consonanceMult, heldMult, foundMult, held, chords` (every named chord with `found, held, formable, hint, bonuses, isNew`). |
| `upgradesView(state)` | `UpgradeView[]`: every node with `status` and `affordable` (layout: `harmonic`, `branch`). |
| `prestigeView(state)` | `PrestigeView`: `ringOutGain, canRingOut, nextOvertoneAt, threshold, overtones, canRest, movementMult` (current movement), `rest` (requirements with `checks`, log `progress`, `nextMovement`, `nextMovementMult`: show "×3" / "×10" from this). |
| `depthView(state)` | `DepthView`: `depth, maxDepth, reachable, canDescend, nextThreshold, progress, perOctave, fundamentalHz, landmarks`. |
| `fundamentalHz(state)` | Display frequency: middle C / 2^depth. |
| `audioRootHz(state, homeHz = 110)` | Root for `audio.setFundamental`: 110 Hz / 2^depth. |
| `octaveDepth(state)` | Octaves below middle C. |
| `endingView(state)` | `EndingView`: `ready, ended, checks, missing` (series ratios not yet sounding). |
| `stationsView(state)` | `StationsView`: `active, placeable, capacity, stations` (`quality, progress, secondsPerCapture, eta, targetName`), `recordings, recordingMult, nextStationAt, phenomena` (availability, captures, boost), `spots` (best antinodes to hint). |
| `stationQualityAt(state, x, y)` | Quality a station would have at a point (for a drag preview). |
| `bowView(state)` | `BowView`: `pressure, target, amp, arm, full, now, ringDownSeconds`. |
| `goals(state)`, `nextGoal(state)` | `Goal[]` `{ id, label, progress 0..1, eta \| null }`, most important first. |
| `logProgress(cur, target)` | 0..1 on a log scale (for big-number progress bars). |
| `isNew(state, key)` | Whether a key is in `state.unseen`. Keys: `voice:<id>`, `figure:<figureKey>`, `ratio:<r>`, `chord:<id>`, `feature:<f>`, `phenomenon:<id>`, `stations`. |
| `chordName(id)`, `ratioName(id)` | Display names. |

## Economy helpers (`economy.ts`)

| Export | Description |
|---|---|
| `computeRates(state)` | Same as `production`. |
| `globalMultiplier(state)` | `multipliers(state).total`. |
| `voiceCost(state, id, count = 1)` | Cost of the next `count` units (`Infinity` beyond `MAX_NUMBER`). |
| `maxAffordable(state, id, budget = resonance)` | Units the budget buys (never units priced beyond the ceiling). |
| `modeCost(state)` | Cost of the next mode (`Infinity` beyond `MAX_NUMBER`). |
| `price(x)` | The price rule: `x` below `MAX_NUMBER`, else `Infinity`. |
| `getMods(state)`, `Mods` | Everything the owned upgrades change: `mult, voiceMult, modeAdd, chordAlphaAdd, milestoneMult, bowFracAdd, arm, sustain, autos, offlineEfficiency, stationsAdd, stationSpeed, recordingMult, depthAdd, overtoneMult, startResonance`. |
| `ringOutGain(state)` | Overtones a ring-out would give now. |
| `reachableDepth(state)` | Depth a descent would reach now. |
| `depthThreshold(d)` | Run resonance needed for depth d. |
| `canRest(state)`, `endingReady(state)`, `availablePhenomena(state)` | Rule checks. |
| `Rates`, `MultBreakdown` | Types above. |

## Figures (`figures.ts`)

| Export | Description |
|---|---|
| `figureFor(movement, mode)` | Figure at a mode index. |
| `figureList(shape)` | The full ordered list per shape. |
| `figureKey(f)`, `parseFigureKey(key)` | `square:m:n:v`, `circle:m:n`, `sphere:l:m` (parse returns null on garbage). |
| `figureAmplitude(f, x, y)`, `figureIntensity(f, x, y)` | Field value / normalised 0..1 magnitude at a plate point (the same field as the plate). |
| `antinodeSpots(f, count, minSep)` | Strongest points on a circle figure. |
| `circleRadial(n, m, r)`, `besselJ(n, x)`, `besselZeros(n, count)` | Bessel helpers. |
| `shapeForMovement(movement)` | square / circle / sphere. |

## Save (`save.ts`)

| Export | Description |
|---|---|
| `serialize(state, nowMs?)` | JSON `{ format: 'nodal', version, savedAtMs, state }` (events are not saved). Pass `Date.now()`. |
| `deserialize(text)` → `LoadResult` | `{ state, error \| null, migratedFrom \| null }`. Accepts JSON or export text. Never throws: garbage gives a fresh game and an error; every field is sanitised. |
| `exportSave(state, nowMs?)`, `importSave(text)` | Base64 text with a `NODAL1:` prefix (whitespace tolerated). |
| `migrate(raw, fromVersion)` | Runs `MIGRATIONS` up to `SAVE_VERSION`. |

## Formatting (`format.ts`)

| Export | Description |
|---|---|
| `format(x)` | `0.5`, `12.3`, `1,234`, `12.3K`, `4.56M` … `1.23Dc` (decillion), then `1.23e45`. |
| `formatInt(x)` | Whole numbers (counts, Overtones). |
| `formatRate(x)` | `12.3K/s`. |
| `formatDuration(s)` | `45s`, `3m 20s`, `1h 05m`, `2d 3h`. |
| `formatClock(s)` | `4:09`, `1:05:09`. |
| `formatHz(hz)` | `440 Hz`, `3.3 mHz`, `1.8e-15 Hz`. |

## Content and constants (`config.ts`)

`VOICES`, `VOICE_BY_ID` (name, costs, flavour, hz), `CHORDS`, `UPGRADES`, `PHENOMENA`,
`RATIO_NAMES`, `MILESTONES`, `MILESTONE_MULT` (base ×2 per milestone), `OFFLINE` (`capSeconds`,
`baseEfficiency`), `AUTOSAVE_MS` (15000), `DESCENT`, `MIDDLE_C_HZ`, `SERIES_ON_ROOT` (the ending
chord), `SAVE_VERSION`, `REST` (each Rest's requirements), `MOVEMENT_MULT` (1 / 3 / 10),
`MODE_MULT` (base ×2 per mode), `CODA_MULT` (×10 in free play), `MAX_NUMBER` (1e300).

## Debug (`debug.ts`)

| Export | Description |
|---|---|
| `debugGrant(state, { resonance?, overtones?, recordings?, depth? })` | Add resources. |
| `debugJumpTo(point, seed?)` | A new state at `JUMP_POINTS`: `start, tuning, firstRingOut, movement2, movement3, perseus, ending` (ready to play), `freePlay`. Fast-simulates the bot (up to ~1-2 s CPU for late points). Events are cleared and only the bot's `UNSEEN_KEPT_AFTER_JUMP` (3) most recent "new" badges are kept. |
| `JUMP_POINTS`, `JumpPoint`, `Grant`, `UNSEEN_KEPT_AFTER_JUMP` | |

The bot itself (`Player`, `autoplay`, `ATTENTIVE`, `CASUAL`, `IDLE`) lives in
`src/game/autoplay.ts` and is used by the sim, tests and `debugJumpTo`; the UI does not need it.

## Events

`drainEvents(state)` returns and clears the queue (oldest first, at most 400 kept; routine ones are
dropped first when it overflows).

| type | Fields | Suggested reaction |
|---|---|---|
| `voiceRevealed` | `id` | Card appears; cue `unlock`. |
| `voiceBought` | `id, count, owned, auto` | `plate.kick`, `audio.strike(id)` (quieter or skipped when `auto`). |
| `milestone` | `id, owned, mult` | Small flourish on the card. |
| `modeReached` | `mode, figure, firstTime, auto` | `plate.setFigure(figure)`; cue `mode`; figure book entry when `firstTime`. |
| `featureUnlocked` | `feature` | Reveal that part of the UI. |
| `ratioUnlocked` | `ratio` | New note in the palette. |
| `chordDiscovered` | `id, name` | Cue `chord`; toast. |
| `upgradeBought` | `id, name` | Tree node lights. |
| `ringOutReady` | | The ring-out control becomes active (once per run). |
| `prestige` | `kind: 'ringOut' \| 'rest' \| 'descend', overtones, runTime` | Cue `prestige`. |
| `movementChanged` | `movement` | New plate shape, palette, title card. |
| `restReady` | | The Rest control becomes active. |
| `stationCapture` | `station, phenomenon, firstTime, detail, recordings` | Toast with `detail` (e.g. "a blue whale, 17 Hz") on first capture; small tick otherwise. |
| `stationsAdded` | `count` | A new station marker. |
| `descended` | `from, to` | Fundamental glides down; plate moment. |
| `descentReady` | | Descent control active (once per run). |
| `endingReady` | | Show "Sound the first note". |
| `ending` | | Finale (cue `finale`), then free play. |
