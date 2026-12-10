# Nodal audio engine — API and timbre notes

Owner: sound designer. Code: `src/audio/` (TypeScript, Web Audio API only, no dependencies, no sample files: every sound is synthesised at start-up or live). Demo: `/demos/audio.html` (the hum bench). Verification harness: `/demos/audio-render.html` + `node tools/audio-check.mjs`.

## Quick start

```ts
import { createAudio } from './audio';

const audio = createAudio();                       // cheap: no AudioContext until unlock()
window.addEventListener('pointerdown', () => audio.unlock(), { once: true, capture: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true, capture: true });

audio.setVoices([{ id: 'fork', ratio: 1, level: 0.8 }]);   // minute 1
audio.bow(0.6); /* ...every frame while held... */ audio.bow(0); // release rings down
audio.cue('buy');
```

Everything can be called before `unlock()`: the engine stores the state and builds the graph on unlock.

## API

```ts
createAudio(opts?: AudioEngineOptions): AudioEngine

interface AudioEngine {
  unlock(): Promise<void>
  setEnabled(on: boolean): void
  setVolume(v: number): void
  setFundamental(hz: number, glideMs?: number): void
  setVoices(v: readonly { id: VoiceId; ratio: number; level: number }[]): void
  bow(pressure: number): void
  strike(id: VoiceId, velocity?: number): void
  cue(kind: 'buy' | 'mode' | 'unlock' | 'chord' | 'prestige' | 'deny' | 'finale'): void
  readonly enabled: boolean
  readonly volume: number
  dispose(): Promise<void>
  readonly debug: { context; tick(); stats(); preSafety; output }
}
```

Also exported: `VOICE_IDS`, `CUE_KINDS`, `HOME_ROOT` (110), `B_FLAT_HZ` (58.27), `DEFAULT_RATE` (32000), and the types.

| Call | Semantics |
|---|---|
| `unlock()` | Call from a user gesture. Creates the AudioContext (32 kHz, see CPU) and resumes it synchronously inside the gesture, plays a silent buffer for iOS. Idempotent. |
| `setEnabled(on)` | 80 ms fade; when off, the real-time context is suspended after 0.6 s (zero CPU while muted). |
| `setVolume(v)` | 0..1 perceptual; gain = v². 50 ms smoothing. Default 0.8 (-1.9 dB). |
| `setFundamental(hz, glideMs = 800)` | The root all ratios refer to. Glides with time constant glideMs/4 (about 98% there at glideMs). Repeated identical calls are ignored, so calling it every frame is fine. See "Descending root" below. |
| `setVoices(list)` | Declarative: the full chord every time. Voices missing from the list fade out (τ 0.45 s), then their nodes are stopped and disconnected 5.4 s later, so silent voices cost nothing. New voices swell in (τ 0.6 s). Ratio changes glide (τ 70 ms: an audible "tuning" portamento). `level` 0..1 is perceptual (gain = level^1.5). Per-frame calls are cheap: only changed values touch the audio graph. Ratios are clamped to 1/16..16. |
| `bow(pressure)` | Continuous 0..1; call every frame while held, `bow(0)` on release. Pressure sets excitation level (p^1.25) and brightness (excitation low-pass 420 Hz × 2^(3.8p)), ducks the drone by up to 3 dB so the plate sings over it. After release the resonators ring down on their own decay (about 1-3 s); the bow's nodes are torn down after 7 s of silence. |
| `strike(id, velocity = 0.8)` | A percussive accent in that voice's timbre at that voice's current pitch (using its current ratio even if the voice is silent). |
| `cue(kind)` | Short musical UI sounds, always on tones of the current chord (see Cues). |
| `debug.stats()` | `{ state, sampleRate, activeVoices, nodes, oneShots, bowActive, naveActive, groundActive, root, depth, baseLatency }`. |

Options (`AudioEngineOptions`): `context` (pass an `OfflineAudioContext` to render faster than real time; the harness does this), `destination`, `manualTick` (no internal timer; call `debug.tick()` at least every `lookahead × 0.6` s of audio time), `lookahead` (default 0.3 s), `seed` (variation is deterministic per seed), `volume`, `latencyHint` (default `'interactive'`), `sampleRate` (default 32000).

Scheduling: a 40 ms `setInterval` schedules events (bell strikes, moans, pulsar ticks, breathing) 0.3 s ahead on the audio clock. Tabs playing audio are not timer-throttled; if the main thread stalls longer than the look-ahead, the next tick resumes from "now" (no burst of missed events).

## The chord: registers and tuning

Each voice plays `base × ratio`, where `base` is the fundamental folded by octaves into that voice's register, so the chord's pitch classes are exactly the just-intonation ratios the player tuned, while each instrument stays in its natural range. At the home root of 110 Hz (A2):

| Register | Voices |
|---|---|
| 55 Hz | earth, perseus |
| 110 Hz | pipe, first, storm (its resonance), nave (its room mode × 2) |
| 220 Hz | string, bowl, bell (prime; hum note at 110), choir, whale |
| 440 Hz | fork (a real A440 fork), sun, pulsar (ticks pitched at 880) |
| 880 Hz | glass |
| bow plate | 440 Hz register, chord tones × (1, 2, 3) |
| cues | buy pings at 880 Hz × chord tone; the others at 440 / 220 |

`perseus` plays its tuned ratio like everything else (a fixed B-flat against an A root would be a minor-second clash). If the game wants the literal B-flat, set the fundamental to a B-flat, e.g. `setFundamental(B_FLAT_HZ * 2, ...)`.

### Descending root

`depth = log2(110 / root)` octaves below home. Re-folding keeps each voice at the octave nearest to where it already is, so dropping the root by whole octaves leaves every voice exactly in place (no swoops, nothing becomes inaudible), and non-octave moves glide by the smallest interval. The descent is conveyed instead by:

- a **ground layer**: a sine at the true root (folded into 38-76 Hz once the root goes below 38 Hz), fading in over the first 1.5 octaves of depth;
- **the root becoming rhythm**: below ~50 Hz the ground throbs (and the whole hum breathes ±7%) at `root / 16` Hz. At 27.5 Hz that is a 1.7 Hz pulse, at 6.9 Hz a 0.43 Hz pulse, at 1.7 Hz one swell every 9 s;
- **slower motion**: every LFO rate and event interval (breathing, moans, bell strikes, rolls, ticks) is scaled by `2^(-0.32 · depth)` (floor 0.3);
- a darker top (high shelf -1 dB per octave of depth, to -4.5 dB) and a growing share of the cathedral reverb.

If a fold is unavoidable (the voice would leave its register), the voice dips for 100 ms and jumps the octave while quiet.

## Timbres (one line each)

| id | How it is made |
|---|---|
| fork | Nearly pure sine (2nd harmonic at -36 dB) plus the fork's clang mode at 6.27×. Every 8-13 s the tine is "re-excited": the body swells by 3-4 dB and decays slowly, the clang flares and dies in about 1 s. Strike: sharp tink, 440 rings about 8 s. |
| glass | Rubbed wine glass: the (2,0) mode as a doublet split by 0.19 Hz (slow beating), faint inharmonic (3,0)/(4,0) modes at 2.61× and 4.94× that shimmer in and out. |
| string | Bowed monochord: band-limited saw through two tracking low-passes (about -24 dB/oct above the 4th harmonic), two slow vibrato LFOs (±3 and ±2 cents), filtered bow noise, a small dip at each bow change every 3.5-6 s. |
| bowl | Singing bowl: inharmonic modes 1, 2.71, 5.15, each split into beating doublets (1.15 and 1.9 Hz), plus the 0.55 Hz wobble of the stick going round. |
| pipe | Open flue principal: fundamental + 6 harmonics (0.42, 0.2, 0.11, ...), breath noise band-passed at the 3rd harmonic, a chiff at the onset, ±1.1 cent wind wobble. |
| bell | Bronze bell: hum note (octave below) and prime as a quiet drone, plus a soft strike of the full bell spectrum (hum, prime, minor-third tierce, quint, nominal, upper partials; doublets on prime and nominal) every 7-12 s. |
| choir | Three detuned saws (two at pitch, one an octave up) with independent slow drift, low-passed, through a parallel F1/F2/F3 formant bank that morphs between ah, oh and oo every 9-15 s. |
| nave | Not a note. Its level opens the cathedral (a second, 7 s convolution reverb) for the whole mix, tunes the hall's strongest room mode (a peaking filter on the cathedral return) to its pitch, and adds the room's own air: dark noise resonating at that mode, sent 100% wet. |
| whale | Moans: a scoop up from a minor third below, a long held tone, then a slow fall of a fourth or an octave dive; occasional calls an octave up; two alternating units drift across the stereo field. |
| storm | Distant thunderhead: stereo brown noise between 55 and 300 Hz (24 dB/oct high-pass, so no sub mud), slow swells, a roll every 9-21 s that opens the filter, and a resonant band at the voice pitch so the rumble sits inside the chord. |
| earth | Sub sine with 2nd/3rd harmonics at -10/-22 dB (so small speakers imply it), breathing on a 30 s cycle. Felt more than heard: it is the quietest voice A-weighted, by design. |
| sun | Five near-unison sines (offsets -0.41..+0.47 Hz) whose slow beating churns like convection, an octave above and a near-sine an octave below, a 30 s glow. |
| pulsar | Soft ticks (a tuned ping with a tiny noise transient) at the voice pitch folded down into 1.4-2.8 Hz: the tempo is literally a subharmonic of the chord (440 Hz gives 1.72 Hz, 103 bpm). Every fourth tick accented. |
| perseus | Deep drone doubled at the octave and faintly two octaves up, plus a low-passed saw so laptop speakers still carry its upper harmonics; slow filter swell. |
| first | Every tone of the current chord at once (up to six), each spanning three octaves (harmonics 1, 2, 4), plus a sub at the root, under a vast swell: a low-pass opening 480 → 2400 Hz and closing again every 18-26 s. |

### The bowed plate

Looping white noise, amplitude-modulated by a 40 Hz random wander (rosin grain, the stick-slip roughness), low-passed by pressure, excites up to 14 high-Q band-pass resonators tuned to the chord: for up to four chord tones (strongest first) a fundamental doublet (±0.04%: slow metallic beating), the 2nd partial, the 3rd for the lowest tone, and a body resonance an octave below. Each resonator's Q comes from a target ring time (Q = π f T60 / 6.91: 2.4-2.6 s fundamentals, 1.6 s 2nd, 0.9 s 3rd), so the plate speaks slowly like a glass harmonica and rings down naturally on release. Gains are normalised analytically (noise power through a resonator depends only on T60). A faint high-passed scratch is added at high pressure. In a dense chord the bow bus is lifted up to +4 dB and the drone ducks up to 3 dB.

## Cues

All cues use tones of the current chord (pitch classes of the active voices, or the root alone).

| kind | Sound | Under repetition |
|---|---|---|
| buy | A soft glass-marimba ping on a chord tone, 880 Hz register. | Coalesced within 30 ms; successive buys within 1.1 s walk up and down the chord (an arpeggio, never one note hammered); three timbre variants round-robin with ±0.14 pan; gain ducks as 1/(1 + 0.3 × buys in the last 1.2 s); at most 5 alive (oldest fades out in 12 ms). A single buy is always the root, so it stays recognisable. |
| deny | Two soft, dark, muted "tok"s on the root at 220 Hz, the second quieter. No dissonance: "no" by rhythm, not pitch. | Coalesced within 250 ms. |
| mode | A rolled chord (up to 3 tones + octave, glass-bell) over a low swell; drone ducks 2 dB. | |
| unlock | Root, top chord tone, root octave; a faint high ping. | |
| chord | All chord tones over two octaves, rolled upward, with a low swell. | |
| prestige | A deep bell strike, then the chord falling through three octaves; the drone rings out into the cathedral for 6 s ("Let it ring out"). | |
| finale | Big low bell, the chord rolled up through four octaves, slow swells on every tone, an automatic bow swell (pressure 0 → 0.5 → 0 over 9 s), cathedral bloom for 10 s, drone ducked 4 dB. | |

One-shots (cues, strikes, bell strikes, pulsar ticks) are modal-synthesis buffers rendered once per octave at the octave's top pitch and played at rate ≤ 1, so playback never aliases; at most 40 are alive, with per-group stealing.

## Mix and master chain

```
voices ─ level ─ fold ─ pan ─▶ drone bus (chord-size normalisation) ─ bow duck ─ cue duck ─┬─▶ dry ─────────────┐
bow  ─────────────────────────▶ bow bus (density lift) ───────────────────────────────────┤                   │
cues/strikes ─────────────────▶ cue bus (density lift) ───────────────────────────────────┤                   ▼
                                    sends ──▶ room convolver (2.4 s, mono in, stereo IR) ──▶ return ──────▶ mix
                                    sends ──▶ cathedral convolver (7 s, mono, only while used) ─ room-mode peak ─ decorrelate ─▶ mix
mix ─ HPF 24 Hz ─ low shelf 160 Hz (mud manager) ─ high shelf 6 kHz (-1.5 dB, darker with depth)
    ─ bus compressor (-16 dB, 2:1, knee 10) ─ [preSafety] ─ limiter (-4 dB, 20:1, 1 ms) ─ soft ceiling (waveshaper, max 0.87 = -1.2 dBFS) ─ volume ─ enable ─▶ out
```

- **Chord-size normalisation**: drone gain = P^(-0.33), P = Σ(gain × mass)². Fifteen voices end up 3-5 dB louder than one (measured), not 12.
- **Mud manager**: the low shelf cuts up to 5 dB as low-register voices (pipe, storm, earth, perseus, first, bell...) accumulate.
- **Impulse responses** are generated at start-up: decorrelated noise split into two complementary bands that decay at different rates (the tail darkens like a real room), soft build-up, sparse early reflections, pre-delay, unit energy. Room: T60 2.1 s low / 0.8 s high. Cathedral: 6.8 s / 2.4 s, pre-delay 45 ms, generated off the critical path 2.5 s after unlock.
- **Never clips**: the soft ceiling makes -1.2 dBFS a hard maximum after the limiter at any volume ≤ 1; by measurement the limiter only engages on prestige/finale at volume 1.

## CPU

Measured by rendering the engine in an `OfflineAudioContext` in headless Edge (single-threaded; real time also spreads the convolver tails onto a background thread). Times are seconds of audio per second of compute on this machine while other agents were also running, so they vary ±30% between runs:

| Scenario (10 s) | 32 kHz (default) | 48 kHz |
|---|---|---|
| idle (master chain only) | 77-186× | 43× |
| one fork | 32-61× (≈2-3% of a core) | 22-24× |
| all 15 voices + cathedral | 8-16× (≈6-12%) | 2.7-3.9× |
| all 15 + bowing | 9-13× | 3.7× |

The hum bench's "Measure CPU" button measured all fifteen at 11.7× (≈8.5% of a core) in the live page. Decisions that bought this (each measured):

- `automationRate = 'k-rate'` on every oscillator/filter/panner param. Chrome keeps a param in per-sample mode for as long as any automation event exists (a converged `setTargetAtTime` never ends): 50 automated oscillators went 15× → 50×, automated biquads 17× → 66×.
- Mono-input convolution (room) and a mono cathedral widened by a 13 ms all-passed copy: 2× cheaper than stereo.
- A 32 kHz context. Nothing in the design lives above ~8 kHz (the high shelf, the darkened saws, the 0.3·sr cap on one-shot partials), and the convolvers scale worse than linearly with rate: 3-4× cheaper than 48 kHz for the full chord. Pass `sampleRate: 48000` if needed.
- Silent voices are torn down; the cathedral is only connected while the nave, depth or a big cue needs it; the bow and the depth layer build themselves on demand.

## Verification (how the numbers above were made)

```
npx vite --port 4130 --strictPort --bypass-lock      # any port; pass --url to the tool
node tools/audio-check.mjs [--only fork,all15] [--no-wav] [--sr 48000] [--url http://127.0.0.1:4130]
```

The harness page (`demos/audio-render.ts`) renders scripted scenarios through the same engine code with an `OfflineAudioContext`, calling the scheduler from `ctx.suspend()` every 0.2 s, and meters the pre-limiter peak with analysers. The tool pulls the float audio back and writes `shots/audio/<scenario>.wav` (16-bit, git-ignored), `shots/audio/<scenario>.png` (log-frequency spectrogram 20 Hz-16 kHz with octave grid at A, plus a level strip with -1 / -20 / -40 dBFS guides) and `shots/audio/report.json` (peak, pre-safety peak, RMS, A-weighted RMS, 3 s short-term range, DC per 1 s window, click candidates from a second-difference outlier detector, band energy shares, energy above 12 kHz, per-segment levels, render speed, node counts).

Latest results (volume 1, the worst case; the default volume is 1.9 dB lower):

| Scenario | Peak dBFS | Pre-limiter peak | RMS | A-wtd RMS | 3 s range | Clicks |
|---|---|---|---|---|---|---|
| fork: minute 1, single fork at 0.6, one strike | -11.4 | -11.4 | -25.9 | -30.0 | to -18.6 | 0 |
| movement1: six workshop voices, a retune, a release | -8.5 | -8.5 | -19.5 | -23.6 | -24.5 .. -17.9 | 0 |
| all15: all fifteen at 0.8 | -5.7 | -5.6 | -17.6 | -23.1 | -18.3 .. -16.7 | 0 |
| bow: on/off, varying pressure, ring-down | -6.1 | -6.1 | -21.8 | -24.6 | -27.5 .. -17.9 | 0 |
| buys: 20 buys in 2 s, then every cue | -3.6 | -2.5 | -17.2 | -21.3 | -18.3 .. -14.9 | 0 |
| finale: all fifteen + finale + hand bowing | -3.5 | -1.9 | -15.7 | -21.6 | -17.5 .. -13.2 | 0 |
| descent: root 110 → 1.72 Hz in octaves, then to 98 Hz | -7.1 | -7.1 | -19.2 | -27.4 | -21.8 .. -17.6 | 0 |
| toggle: voices switched and retuned every 0.3 s | -4.0 | -3.9 | -18.2 | -20.8 | -19.0 .. -17.0 | 0 |
| strikes: every voice's strike | -3.8 | -3.2 | -17.4 | -25.9 | -19.5 .. -15.2 | 2 (pipe chiff, by design) |
| singles: each voice alone at level 1 | -4.0 | -4.0 | -22.7 | -30.4 | | 65 (all pulsar ticks, by design) |

DC offset: at most 1e-3 in any 1 s window (low partials of strikes), about 1e-4 overall. Per-voice levels (alone, level 1) are balanced on the mean of RMS and A-weighted RMS: mid voices -22 to -26 dB A, the deep foundation voices deliberately quieter A-weighted (earth -45, perseus -39, storm -37).

## Known limitations

- Nobody has listened to it: balance and timbre were tuned by measurement and spectrogram only. The per-voice `trim` values in `VOICE_DEFS` (`src/audio/voices.ts`) and `OUT_TRIM_DB` in `engine.ts` are the knobs to adjust by ear.
- The safety limiter is a `DynamicsCompressorNode` (no look-ahead). The waveshaper ceiling after it guarantees the -1.2 dBFS maximum, at the cost of brief soft saturation if a peak gets past the limiter (only seen on prestige/finale at volume 1).
- The cathedral is the dominant cost; if a browser refuses the 32 kHz context, the full chord costs about 3× more.
- Long `setTargetAtTime` histories are trimmed by the browser; the engine cancels before each new glide, and only touches the graph when a value really changes.
- `AudioContext.renderCapacity` is shown in the bench when the browser reports it (not in current Edge).

## note(ratio, opts) (added in integration)

`audio.note(ratio, { kind: 'pluck' | 'bell', velocity })` plays one tuned note at `ratio` over the root, folded into the cue register. `'pluck'` (default) is a short string ping for tuning previews, coalesced to one per 40 ms; `'bell'` is a glass bell (the overtone ladder passes the harmonic number, so the 7th harmonic rings a 7/4 above the root).
