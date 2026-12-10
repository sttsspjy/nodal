# Nodal: game design

Owner: economy designer. Every number below lives in `src/game/config.ts`; the pacing it
produces is measured by `npx tsx sim/run.ts` (output in `sim/last-run.txt`). If this file and
the config disagree, the config wins and this file is out of date.

## 1. The shape of the game

A piece in three movements, about 2 h 20 min for an attentive player and 3 h 45 min for a
casual one.

| | Movement I: the workshop | Movement II: the Earth | Movement III: the sky |
|---|---|---|---|
| Plate | square (Chladni's classic modes) | circular (Bessel modes) | sphere (spherical harmonics) |
| Voices | fork, glass, monochord, bowl, organ pipe, bell | choir, nave, whale, thunderhead, the Earth's hum | the Sun, a pulsar, Perseus B-flat, the first sound |
| New mechanic | bowing, modes, tuning, ringing out | **listening stations**: place sensors on the antinodes of the Earth's figure to record phenomena | **descent**: each reset drops the fundamental by octaves, toward 57 octaves below middle C |
| Ends with | a Rest (own the bell, 1e17 in one run) | a Rest (own the hum, record the hum, 3e24 in one run) | the first sound |

The core loop every minute: bow, buy voices, buy the next mode (new figure), retune for a
better chord. The loop every few minutes: let it ring out for Overtones, spend them on the
harmonic-series tree. Each movement adds a mechanic that changes what you look at and decide.

## 2. Resources

| Resource | What it is | Kept on reset? |
|---|---|---|
| **Resonance** | The primary currency. Produced by voices and bowing; spent on voices and modes. | No |
| Run resonance (`runEarned`) | Resonance earned since the last reset. Drives Overtone gain, Rests and depth. | No |
| **Overtones** | Prestige currency from ringing out, resting and descending. Spent on the harmonic tree. | Yes |
| Recordings | Movement II: earned by listening stations. Global multiplier `(1 + rec/4)^0.75`. | Yes |
| Depth | Movement III: octaves below middle C. Multiplier `1.12^depth`. | Yes |
| Figures, chords, ratios | Collections. Chords give permanent bonuses; ratios are the tuning palette. | Yes |

Everything persistent survives every reset. A ring-out resets only the run: Resonance, voices
owned, mode index, bow amplitude. Voices stay revealed and keep their tuning.

## 3. Voices

Cost of the k-th unit (0-based) = `baseCost · growth^k`. Output per unit =
`baseOutput · 2^(milestones reached) · upgrades`, then × the global multiplier.
Milestones at owned 25, 50, 100, 150, 200, 250, 300, 400 … 1000 double that voice
(×2.5 after the 10th harmonic).

Steeper growth on later voices keeps each new tier a real purchase instead of an instant
cascade. In the workshop each tier has 8× the output of the previous one at 20× the cost, so a
new voice soon out-earns the old ones. Earth and sky voices are paced by their reveals
(recordings, depth) instead, and are priced for the economy at that point.

| id | Name | Base cost | Growth | Output/s | Revealed when | Flavour (one true line, shortened) |
|---|---|---|---|---|---|---|
| fork | Tuning fork | 10 | 1.12 | 0.125 | start | Invented 1711 by John Shore; the tines swing in opposition so the stem barely moves. |
| glass | Wine glass | 200 | 1.14 | 1 | 80 in one run | Stick-slip of a wet finger, like a bow; Franklin's armonica, 1761. |
| string | Monochord | 4,000 | 1.16 | 8 | 1,600 in one run | Stop it at half length: octave; two thirds: fifth. The Pythagoreans heard ratios with it. |
| bowl | Singing bowl | 80,000 | 1.18 | 64 | 32,000 in one run | Imperfect roundness splits each mode in two; the wah-wah is the twins beating. |
| pipe | Organ pipe | 1.6M | 1.20 | 512 | 640,000 in one run | An open pipe is half a wavelength: 16 ft sounds low C at ~32 Hz. |
| bell | Bronze bell | 32M | 1.22 | 4,096 | 13M in one run | Hum, prime, tierce, quint, nominal; the minor-third tierce is why bells sound sad. |
| choir | Choir | 1T | 1.20 | 3e7 | record Evensong | A spread of cents and milliseconds makes forty voices a choir. |
| nave | Cathedral nave | 30T | 1.22 | 9e7 | record an impulse response | Sabine (c. 1900): RT = 0.161 · V / A. |
| whale | Whale song | 1Qa | 1.24 | 3e8 | record whale song | Blue whales moan at 10-40 Hz; the SOFAR channel carries it across a basin. |
| storm | Thunderhead | 30Qa | 1.26 | 9e8 | record infrasound | Microbarometer arrays built for nuclear tests hear storms 1000s of km away. |
| earth | The Earth's hum | 1Qi | 1.28 | 3e9 | record the hum | Ocean waves keep the Earth ringing at 2-7 mHz; found in 1998. |
| sun | The Sun | 1e28 | 1.26 | 1e15 | depth 16 | Five-minute oscillation near 3 mHz; Leighton, 1960. |
| pulsar | Pulsar | 1e35 | 1.28 | 3e18 | depth 38 | Up to ~700 ticks/s; pulsar timing hears nanohertz (2023 GW background). |
| perseus | Perseus B-flat | 1e41 | 1.30 | 3e21 | depth 57 | Chandra, 2003: a B-flat 57 octaves below middle C, one cycle per ~10 Myr. |
| first | The first sound | 1e43 | 1.35 | 1e22 | depth 57 and own Perseus | Sound in the young plasma froze into the CMB, whose peaks fall like harmonics. |

The full flavour text is in `config.ts` (`flavor`), plus `hz` / `hzLabel` for display. The depth
landmarks are physical: middle C (261.63 Hz) halved 16 times is 4 mHz (the Sun's band), 38 times
is about 1 nHz (pulsar-timing gravitational waves), 57 times is about 1.8e-15 Hz (Perseus).

## 4. Bowing

Hold the pointer on the plate (or Space) to bow: `setBow(state, pressure 0..1)`.

- **Rise:** while the bow target is above 0, the amplitude follows an underdamped spring
  toward it (ω = 2π·0.9 rad/s, ζ = 0.6): most of the way in 0.3 s, peaking at 0.7 s with about
  10 % overshoot, the
  plate "catches". Amplitude is capped at 1.5.
- **Ring-down:** on release, `amp · e^(−t/τ)`, τ = 1.6 s × sustain upgrades (Rosin ×1.6,
  Long sustain ×2) × (1 + depth/16): low notes ring longer in Movement III.
- **Production:** `voices + amp² · (0.5 · G + bowFrac · voices)`, G the global multiplier,
  bowFrac 0.5 (+0.25 Rosin, +0.5 twelfth harmonic). At the start the flat term is all there is
  (bowing is how you earn your first forks); later it is +50 % to +125 % of your voices while
  you bow, so a short burst always shows.
- **Bow arm** (Overtone upgrades): the target becomes `max(your pressure, arm)` with
  arm = 0.30 / 0.45 / 0.60. Because output scales with amp², the arm gives 9 % / 20 % / 36 % of
  the full bowing bonus passively, and your own bow still lifts it to 100 %. Manual bursts stay
  worth about +60-80 % production for as long as you hold, never worthless, never mandatory.
- The engine integrates amp² analytically (closed-form spring and decay, Simpson's rule
  inside each step), so 1/60 s frames and 30-day ticks agree.

## 5. Modes and figures

The next mode costs `base · a^k · b^(k(k−1)/2)` from mode k, and multiplies production by ×2
(×2.25 after the 3rd harmonic, ×2.5 after the 6th). The quadratic term makes each movement's
figure ladder end: in practice about 13 modes per run late in Movement I, about 10 in II, 20+
late in III.

| Movement | base | a | b |
|---|---|---|---|
| I (square) | 50 | 12 | 1.05 |
| II (circle) | 1e11 | 14 | 1.15 |
| III (sphere) | 1e12 | 14 | 1.15 |

`figureFor(movement, modeIndex)` gives the figure, in the PLATE_API convention (pass it straight
to `plate.setFigure`):

- **Square:** pairs (m, n), 1 ≤ m < n ≤ 12, sorted by m² + n² (frequency of a free plate rises
  roughly with it), then m. Each pair appears twice: variant 0 (difference of the two cos·cos
  terms) then variant 1 (sum). Mode 0 = (1, 2, 0).
- **Circle:** clamped membrane modes J_n(j_{n,m} r) cos nθ, sorted by the Bessel zero (that is,
  by pitch), m = nodal circles counting the rim (≥ 1), n = nodal diameters, n ≤ 12, m ≤ 7;
  the rim-only fundamental is skipped. Mode 0 = (m 1, n 1).
- **Sphere:** a curated walk up the degrees l = 1..30 with 2-3 orders m per degree (zonal,
  tesseral, sectoral), `n` mirrors `l`.

The figure book is `state.figures` (keys in the order first seen); `figureBook(state)` lays it
out per shape with seen/unseen entries.

## 6. Tuning

Every owned voice is tuned to a just-intonation ratio over the fundamental (1/1). Ratios unlock:

| When | Ratios |
|---|---|
| Mode 2 in Movement I (tuning opens) | 2/1 |
| Mode 3 | 3/2 |
| Mode 5 | 4/3 |
| 5th harmonic (upgrade) | 5/4, 6/5, 5/3, 8/5 |
| 7th harmonic | 7/4, 7/6, 7/5, 8/7 |
| 9th harmonic | 9/8, 9/5, 16/9, 9/7, 10/9 |
| 11th harmonic | 11/8, 11/6, 11/9, 12/11 |
| 13th harmonic | 13/8, 13/10, 16/13 |
| 15th harmonic | 15/8, 16/15, 45/32 |

**Consonance.** The sounding notes are the distinct ratios of owned voices plus 1/1. Each pair
scores `2^(−(TH − 1)/4)`, TH the Tenney height log2(n·d) of the reduced interval: octave 1.00,
fifth 0.76, fourth 0.64, major third 0.56, 7/4 0.52, 9/8 0.41, 16/15 0.30. The chord multiplier is
`1 + α · (notes − 1) · mean pair score`, α = 0.5 (0.75 after the 8th harmonic). More distinct
notes always help a little; consonant ones help more. Dissonance only makes the bonus smaller,
never negative: tuning is a light optimisation puzzle, not a trap.

**Named chords** are detected at any transposition (exact rational arithmetic). Discovering one
gives a permanent multiplier; holding it gives a small extra while it sounds:

| Chord | Ratios | Found | Held |
|---|---|---|---|
| Octave | 1:2 | ×1.10 | ×1.03 |
| Perfect fifth | 2:3 | ×1.15 | ×1.04 |
| Perfect fourth | 3:4 | ×1.10 | ×1.03 |
| Open fifth | 2:3:4 | ×1.15 | ×1.04 |
| Suspended fourth | 6:8:9 | ×1.12 | ×1.04 |
| Major triad | 4:5:6 | ×1.25 | ×1.06 |
| Minor triad | 10:12:15 | ×1.25 | ×1.06 |
| Major sixth chord | 12:15:18:20 | ×1.20 | ×1.05 |
| Harmonic seventh | 4:5:6:7 | ×1.35 | ×1.08 |
| Septimal minor triad | 6:7:9 | ×1.20 | ×1.05 |
| Septimal diminished | 5:6:7 | ×1.20 | ×1.05 |
| Major seventh | 8:10:12:15 | ×1.30 | ×1.07 |
| Minor seventh | 10:12:15:18 | ×1.30 | ×1.07 |
| Stacked fourths | 9:12:16 | ×1.15 | ×1.04 |
| Pentatonic | 24:27:30:36:40 | ×1.30 | ×1.06 |
| Harmonic ninth | 8:9:10:12:14 | ×1.40 | ×1.08 |
| Neutral triad | 18:22:27 | ×1.20 | ×1.05 |
| Otonal hexad | 8:10:11:12:14 | ×1.40 | ×1.08 |
| Tridecimal sixth | 8:10:12:13 | ×1.25 | ×1.05 |
| The harmonic series | 8:9:…:16 | ×2.00 | ×1.15 |

The **Tuning hand** upgrade (auto-tune) retunes to the best set a greedy search finds, every
automation pass. A manual `tune()` switches it off so it never undoes the player's choice; the UI
offers to turn it back on. In the endgame the Tuning hand tunes the harmonic series over the
first sound, so the final act is the player's decision to play it, not a menu chore.

`chordForAudio(state)` is exactly what the audio engine should play: one `{id, ratio, level}` per
owned voice, level `0.12 + 0.88 · (1 − e^(−owned/20))`.

## 7. Prestige: "Let it ring out"

`gain = floor(2 · (log10(runEarned / 1.5e10) + 1)^1.9 · overtone multipliers)`, 0 below 1.5e10.
The first ring-out becomes available at about 18 minutes (2-3 Overtones); by the end of
Movement I a run of under two minutes is worth 50-100, by Movement III a descent is worth
thousands. The log-polynomial form means a longer run always pays more, but with diminishing
returns, so the "when to ring out" decision stays live.

Ringing out resets the run (Resonance, voices owned, mode index, bow amplitude). It keeps
everything else. Rest and descent grant the same Overtones a ring-out would.

### The harmonic tree

The spine is the harmonic series itself, h2…h16 (layout: x = log2(harmonic)); branches hang off
it (+1 above: automation, −1 below: specialisation). Upgrades for later movements are hidden until
that movement starts.

| Node | Cost | Needs | Movement | Effect |
|---|---|---|---|---|
| h2 Second harmonic | 1 | | I | production ×2 |
| arm1 Bow arm | 2 | h2 | I | bow arm 30 % |
| h3 Third harmonic | 4 | h2 | I | ×1.5; modes ×2.25 |
| autoWorkshop Workshop hands | 4 | h3 | I | autobuy workshop voices |
| rosin Rosin | 6 | h3 | I | ring-down ×1.6, bowFrac +0.25 |
| h4 Fourth harmonic | 10 | h3 | I | ×3 |
| sympathetic Sympathetic strings | 10 | h4 | I | offline 100 %; runs start with 300 |
| autoModes Mode finder | 18 | h4 | I | autobuy modes |
| h5 Fifth harmonic | 20 | h4 | I | ratios 5/4 6/5 5/3 8/5; ×1.5 |
| workshopVoices Koenig's workshop | 30 | h5 | I | workshop voices ×5 |
| autoTune Tuning hand | 40 | h5 | I | auto-tune |
| h6 Sixth harmonic | 60 | h5 | I | modes ×2.5; ×2 |
| arm2 Steadier arm | 80 | h6, arm1 | I | bow arm 45 % |
| resonantOvertones Rich overtones | 80 | h6 | I | Overtones ×1.5 |
| h7 Seventh harmonic | 100 | h6 | I | ratios 7/4 7/6 7/5 8/7; ×1.5 |
| array Seismic array | 150 | h7 | II | stations auto-place on antinodes; record ×1.5 faster |
| h8 Eighth harmonic | 180 | h7 | II | chord α +0.25; ×2 |
| autoEarth Field crew | 200 | h7 | II | autobuy Earth voices |
| station3 Another station | 220 | h8 | II | +1 station |
| h9 Ninth harmonic | 350 | h8 | II | ratios 9/8 9/5 16/9 9/7 10/9; ×1.5 |
| archive Sound archive | 500 | h9 | II | recordings ×2; record ×1.5 faster |
| h10 Tenth harmonic | 700 | h9 | II | milestones ×2.5 |
| arm3 Concert arm | 900 | h10, arm2 | II | bow arm 60 % |
| earthVoices The listening Earth | 1,000 | h10 | II | Earth voices ×5 |
| h11 Eleventh harmonic | 1,400 | h10 | II | ratios 11/8 11/6 11/9 12/11; ×1.5 |
| autoSky Observatory | 2,000 | h11 | III | autobuy sky voices |
| h12 Twelfth harmonic | 2,800 | h11 | III | bowFrac +0.5; ×2 |
| longSustain Long sustain | 3,200 | h12 | III | ring-down ×2; Overtones ×1.5 |
| h13 Thirteenth harmonic | 5,000 | h12 | III | ratios 13/8 13/10 16/13; ×1.5 |
| skyVoices Helioseismology | 6,000 | h13 | III | sky voices ×5 |
| h14 Fourteenth harmonic | 9,000 | h13 | III | depth multiplier +0.1 per octave; ×2 |
| h15 Fifteenth harmonic | 16,000 | h14 | III | ratios 15/8 16/15 45/32; ×1.5 |
| h16 Sixteenth harmonic | 28,000 | h15 | III | ×4 (free-play goal) |

Quality of life arrives in the order players ask for it: the bow arm first (so idle play is not
dead), then workshop autobuy, then modes, then auto-tune. Automation is payback-aware: voice
autobuyers only buy a unit while it pays for itself faster than the next mode would, hold back
when the next mode is within 30 s of income, and always pick up units costing under 2 % of the
next mode. They never starve the figure you are saving for.

## 8. Between movements: the Rest

A movement ends with a **Rest**: a bigger reset that grants the run's Overtones, moves to the
next plate (a new shape, a new figure book page) and raises a permanent movement multiplier
(×3 in the Earth, ×10 in the sky). Requirements: Movement I, own the bell and earn 1e17 in one
run; Movement II, own the Earth's hum, have recorded the hum, earn 3e24 in one run.

Why not a second, deeper prestige layer? With 2-3 hours total there is no room for a layer that
resets Overtones and asks the player to climb the tree again; it would repeat content instead of
adding it. The Rest gives the same structural beat (a new start that is clearly more powerful)
while each movement brings a new mechanic. Descent in Movement III is the deeper loop the brief
leaves room for, and it is about reaching somewhere, not regrinding.

## 9. Movement II: listening stations

The Earth is a circular plate whose figure (the Bessel mode you have bought up to) changes every
mode. You place **listening stations** on it (`placeStation(state, i, x, y)`). A station's quality
is `0.15 + 0.85 · |field| / max|field|` at its spot: on an antinode it hears everything, on a
nodal line only background noise (0.15). Stations listen for one phenomenon at a time
(`setStationTarget`); a capture takes `seconds / (quality · speed)`:

| Phenomenon | Seconds at quality 1 | Recordings | Reveals |
|---|---|---|---|
| Evensong | 60 | 2 | Choir |
| Impulse response | 300 | 4 | Cathedral nave |
| Whale song | 600 | 8 | Whale song |
| Infrasound | 1,000 | 14 | Thunderhead |
| The hum | 1,300 | 24 | The Earth's hum |

Each phenomenon unlocks the next. Every capture also multiplies its voice by `1 + 0.25 · captures`,
and recordings feed a global `(1 + rec/4)^0.75`. You start with 1 station; more come at 6 and 30
lifetime recordings and from an upgrade (max 4). When the first capture of a phenomenon lands,
stations listening for it move on to the next unheard one.

Why it changes play: the figure is no longer only a reward to look at, it is a map. Buying a mode
moves the nodal lines under your stations, so after each new figure you look at the plate and
move the sensors onto the bright antinodes (`stationsView(state).spots` lists the best spots for
the UI to hint). It is a spatial decision on the hero object, which is exactly pillar 1. The
Seismic array upgrade automates it once the player has done it by hand a few times. In
Movement III stations keep listening on their own at full quality (the sky has no nodal lines
under them), so recordings keep growing.

## 10. Movement III: descent

The sky is a sphere. **Descend** (`descend(state)`) resets the run and drops the fundamental by
as many octaves as this run's resonance sustains: depth d needs `1e23 · 2^d` in one run. Every
octave multiplies production ×1.12 (×1.22 after the 14th harmonic), and low notes ring longer
(bow ring-down × (1 + depth/16)). Depth is permanent. Landmarks reveal the sky voices: the Sun at
16 octaves, a pulsar at 38, Perseus at 57, and the first sound once Perseus is owned at 57.

Why it changes play: ringing out was "reset for currency". Descent is "reset to travel": each
reset is a visible, audible move toward a goal you can name (the fundamental in Hz, the octave
count, the next landmark). The decision is when to descend: a short run now (a few octaves) or a
long run later (many at once). It gives the third movement its own rhythm of quick dives and
bigger leaps, and it is the deeper reset layer, pointed at the ending. For audio,
`audioRootHz(state)` lowers the drone's root an octave per octave of depth (the audio engine
folds the voices and adds the ground layer); `fundamentalHz(state)` is the physical figure for
display (middle C / 2^depth).

## 11. The ending

At 57 octaves or deeper, own the first sound, tune it to 1/1, and sound the harmonic series
8:9:10:11:12:13:14:15:16 above it (ratios 9/8, 5/4, 11/8, 3/2, 13/8, 7/4, 15/8, 2/1 on eight
other voices; the 11th, 13th and 15th harmonics supply the odd ones). `endingView(state)` lists
the checks. Then `playFirstSound(state)`: the player's last act, a button, not an automatic event.
It emits `ending`; the UI plays the finale (audio cue `finale`).

**Free play** follows: `state.ended` is true, a coda multiplier ×10 applies, every hidden upgrade
becomes visible (the 16th harmonic is the obvious next purchase), descent continues without limit,
and the figure book keeps filling. Nothing resets.

## 12. Offline and saving

- Offline progress is simulated with the real `tick()` (bow released), capped at 8 hours, at 50 %
  efficiency (100 % after Sympathetic strings). `applyOffline` returns a report: time away, time
  simulated, capped?, resonance gained, recordings, captures, modes, voices bought, notable events.
- A 12-hour jump costs a few thousand substeps: about 20-50 ms measured on a desktop, and it agrees
  with 1-second ticks to about 0.1 % through Movements I-II and early III. Late in Movement III,
  where automation makes many purchases a minute, batching them shifts results by 1-5 % (usually
  in the player's favour).
- Autosave every 15 s (`AUTOSAVE_MS`) and on `visibilitychange`/`pagehide`. `serialize` /
  `deserialize` (JSON with a version and migrations), `exportSave` / `importSave` (base64 text with
  a `NODAL1:` prefix). Garbage in returns a fresh game and an error message, never an exception.

## 13. Pacing

Measured with the deterministic simulator. Attentive acts every 3-5 s, bows in bursts when it is
worth it, buys greedily by payback, tunes for chords, rings out when the Overtone rate peaks.
Casual acts every 45-60 s and barely bows. Idle never bows and acts every 2 minutes.

| Milestone | Target | Attentive | Casual | Idle |
|---|---|---|---|---|
| Modes appear | | 0:35 | | |
| Tuning opens (mode 2) | | 5:06 | | |
| All workshop voices revealed | | 11:12 | | |
| First ring-out | 15-25 min | 19:07 | 33:15 | 44:00 |
| Movement II (Rest) | 50-70 min | 1:03:20 | 1:52:57 | 2:22:00 |
| Earth's hum revealed | | 1:36:50 | | |
| Movement III (Rest) | 1:35-1:55 | 1:36:53 | 2:46:48 | 3:20:00 |
| The Sun (depth 16) | | 1:41:48 | 2:56:28 | |
| Pulsar (depth 38) | | 1:58:00 | 3:11:51 | |
| Perseus (depth 57) | | 2:08:01 | 3:27:44 | |
| The first sound revealed | | 2:12:39 | 3:33:32 | |
| **Ending** | 2:15-2:45 attentive, 3-4 h casual | **2:21:56** | **3:46:40** | 5:16:00 |
| Ring-outs / Rests / descents | | 15 / 2 / 25 | 12 / 2 / 22 | 12 / 2 / 20 |
| Longest gap without any purchase (incl. autobuyers) | ≤ 2 min | 1:52 | 3:00 | 2:47 |
| Longest gap without anything new (incl. each mode) | ≤ 5 min | 4:54 | 9:44 | 11:13 |

Across four other seeds (different RNG and bot timing) the attentive ending lands between 2:21
and 2:25 and the casual one between 3:45 and 3:52.

Shape of each movement for the attentive player: Movement I opens with a voice every 2-4
minutes, then ring-outs every 5-10 minutes that shorten to under two minutes as the tree fills
(the classic acceleration before a Rest). Movement II is paced by the phenomenon chain (a new
recording and voice every 4-11 minutes, with ring-outs between). Movement III starts with quick
two-octave dives, slows between the Sun and the pulsar (the hardest stretch, about 16 minutes),
then accelerates through Perseus to the ending.

## 14. Known uncertainties

- **The 45-50 min mark of Movement I** is the thinnest stretch: one ring-out run of about 8
  minutes while saving for the 5th harmonic. The gap metric passes (4:54) but with no margin.
  If players report a lull there, lower h5 or Koenig's workshop by a third.
- **Casual players** see longer gaps (up to about 10 minutes without anything new in Movement II,
  and about 20 minutes before their first ring-out) simply because they act once a minute and
  barely bow. The game keeps moving under them; the station mechanic rewards checking in after
  each new figure.
- **Movement III after the pulsar** compounds fast (depth multiplier × sky voices × modes). The
  sim descends in bigger and bigger leaps (57 → 104 octaves in 14 minutes). It reads as a finale
  crescendo, but real players may descend less often than the bot and arrive a few minutes later.
- The bot is a good player, not a human. It tunes perfectly with the Tuning hand and never
  misplaces stations. Human Movement II is probably 5-10 minutes longer.
- Late Movement III offline jumps can differ from live play by a few percent (see §12).
