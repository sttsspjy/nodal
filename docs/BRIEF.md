# Nodal — creative and technical brief

Owner: session codestuff-92 (orchestrator). Every subagent reads this first.

## The ask (from the user, verbatim where it matters)

> I also want a full blown incremental game made, with whatever gameplay and about 2-3 hours of playtime.
>
> No compromises, or shortcuts. Most premium, polished, amazing design, Apple iOS level fluidity and design. Make something so good its never seen before the whole world will be shocked by your work. MOST IMPORTANT: MAKE SURE IT DOESN'T LOOK LIKE SLOP. Like using the 'default ai font' (...), overusing slop design that no humans ever prefer.

The user is asleep. Nobody will answer questions: make the call yourself, write down why, keep going.

## The game in one paragraph

**Nodal** is an incremental game about sound. On screen: a dark metal plate dusted with fine sand. You draw a bow across its edge; the plate sings; the sand leaps off the vibrating regions and settles on the still lines, the *nodal lines*, drawing a Chladni figure. Every sound you master joins a continuous hum, and every new mode of vibration draws a new figure. The game is a piece of music in three movements: a workshop of tuning forks and wine glasses, then the Earth (choirs, cathedrals, whale song, storms, the planet's own hum), then the sky (the Sun's five-minute oscillation, a pulsar, the black hole in the Perseus cluster that hums a B-flat 57 octaves below middle C, and finally the first sound: the acoustic oscillation of the newborn universe). The ending is reaching the first sound, at about 2.5 hours for an attentive player.

Why this works: the plate is a *physical* visualisation of progress. You do not watch a number go up, you watch sand reorganise into ever more intricate figures, and you hear the chord you built. Nobody has made this game.

## Pillars

1. **The plate is the hero.** It is always on screen, always alive, and it answers every action: bowing agitates it, buying a voice adds a tremor, a new mode makes the sand migrate into a new figure. The UI serves the plate, never covers it.
2. **Physical, not decorative.** Every motion is a spring or a decay with real parameters, interruptible mid-flight, 60 fps. Numbers roll, panels have mass, nothing fades-and-slides-up for no reason.
3. **Sound is half the game.** The hum is the chord you tuned, voiced by the instruments you own. It must be beautiful at minute 1 and at minute 150, never fatiguing.
4. **Grounded in real acoustics.** Real frequencies, real just-intonation ratios, real phenomena (Chladni 1787, Helmholtz, Earth's hum, helioseismology, Perseus B-flat, baryon acoustic oscillations). Flavor text is short, specific and true.
5. **Respect the player's time.** No dead zones longer than ~4 minutes without a new purchase, unlock or decision. Each movement introduces a mechanic that changes how you play, not only bigger generators.

## Content skeleton (ids are fixed contracts; display names may be refined)

Voices (generators). `id` is used by engine, audio and UI alike.

| Movement | id | Display name | Real frequency (flavor) |
|---|---|---|---|
| I. Workshop | `fork` | Tuning fork | 440 Hz |
| I | `glass` | Wine glass | ~ 900 Hz |
| I | `string` | Monochord | ~ 196 Hz |
| I | `bowl` | Singing bowl | ~ 220 Hz, beating partials |
| I | `pipe` | Organ pipe | 32 Hz to 8 kHz |
| I | `bell` | Bronze bell | strike tone + hum note |
| II. Earth | `choir` | Choir | voices |
| II | `nave` | Cathedral nave | reverberation, a space as an instrument |
| II | `whale` | Whale song | 10-40 Hz moans, ocean SOFAR channel |
| II | `storm` | Thunderhead | infrasound |
| II | `earth` | The Earth's hum | ~ 3-7 mHz free oscillations |
| III. Sky | `sun` | The Sun | ~ 3 mHz, five-minute oscillation |
| III | `pulsar` | Pulsar | 1-700 Hz ticks |
| III | `perseus` | Perseus B-flat | ~ 1e-15 Hz (57 octaves below middle C) |
| III | `first` | The first sound | baryon acoustic oscillation |

Plate geometry per movement (a big visual reward at each threshold): I = square plate (classic Chladni modes), II = circular plate (Bessel-function modes, drum/bell-like), III = sphere seen face-on (spherical-harmonic patterns, like helioseismology maps).

Core mechanics (the economy designer owns the exact rules and numbers, these are the intent):
- **Bowing** (active play). Hold the pointer on the plate, or hold Space, to bow. Amplitude rises with a spring-like response, rings down with exponential decay on release; production while bowing scales with amplitude. Matters most early; later automated ("a bow arm") but still worth doing in short bursts.
- **Voices** (generators). Exponential cost curves, milestones at owned counts.
- **Modes** (the figures). Buying the next mode of vibration multiplies everything and changes the figure. A collection of figures seen ("the figure book") is a visible record of progress.
- **Tuning** (a light puzzle). Voices are tuned to just-intonation ratios relative to a fundamental. Consonant chords (small-integer ratios) multiply production; discovering named chords is a collection with permanent bonuses. Audio plays exactly the chord the player tuned.
- **Prestige 1**, "Let it ring out": reset the movement's progress for Overtones, a permanent upgrade currency spent on an overtone series (the harmonic series is a natural upgrade tree: 2nd, 3rd, 4th harmonic...).
- **Movement II and III** each add one new mechanic of their own (designer's choice; must change play), and there is room for a second, deeper reset layer between movements.
- **Ending**: tuning the first sound. A finale sequence, then free play continues.
- Offline progress (capped, reported on return), autosave, export/import save, a figure book, achievements only if they add something.

## Architecture (contracts between workstreams)

Stack: Vite 8 + Svelte 5 (runes) + TypeScript 6. Strict TS. No other runtime dependencies unless the orchestrator adds them. Dev server port for the app: 4100.

```
src/
  game/     pure TS engine: no DOM, no Svelte. Deterministic tick(state, dt).
            Owned by the economy designer. Runs headless under node (sim + tests).
  plate/    WebGL2 sand renderer. No Svelte. Owned by the plate engineer.
  audio/    Web Audio engine. No Svelte. Owned by the sound designer.
  ui/       Svelte components + tokens.css. Built in phase 2.
  App.svelte, main.ts
sim/        headless pacing simulator using src/game (node, run with `npx tsx`).
tests/      vitest.
docs/       BRIEF.md (this), DESIGN.md, GAME.md, ENGINE_API.md, PLATE_API.md, AUDIO_API.md
demos/      standalone demo pages per workstream (plate.html, audio.html), served by vite.
tools/shot.mjs  screenshot + scripted interaction helper (headless Edge, fresh profile each run).
```

Interface sketches (each owner finalises theirs in docs/*_API.md):

```ts
// src/plate
createPlate(canvas: HTMLCanvasElement, opts: { grains?: number; palette: PlatePalette }): Plate
interface Plate {
  setFigure(f: { shape: 'square' | 'circle' | 'sphere'; m: number; n: number; variant?: number }, opts?: { ms?: number }): void
  setDrive(level: number): void            // 0..1 continuous vibration (the idle hum)
  bow(level: number, x?: number, y?: number): void // 0..1 bowing intensity, contact point in plate coords
  kick(strength: number, x?: number, y?: number): void // impulse: grains jump (purchase, strike)
  setPalette(p: PlatePalette): void
  resize(): void; pause(): void; resume(): void; destroy(): void
  renderThumbnail(f, sizePx): HTMLCanvasElement // ideal nodal-line drawing for the figure book
}

// src/audio
createAudio(): AudioEngine
interface AudioEngine {
  unlock(): Promise<void>                  // call from first user gesture
  setEnabled(on: boolean): void; setVolume(v: number): void
  setFundamental(hz: number, glideMs?: number): void
  setVoices(v: { id: VoiceId; ratio: number; level: number }[]): void // the drone chord, smooth crossfades
  bow(pressure: number): void              // continuous, 0 = released
  strike(id: VoiceId, velocity: number): void // percussive accent for that voice's timbre
  cue(kind: 'buy' | 'mode' | 'unlock' | 'chord' | 'prestige' | 'deny' | 'finale'): void // UI sounds, in tune with the current chord
}
```

## Quality bar (non-negotiable)

- Load the `frontend-design` skill before any visual decision.
- No default-AI look. Banned unless argued for in writing: Inter, Roboto, Poppins, Space Grotesk, Geist, Instrument Serif, Fraunces, Playfair Display, DM Sans, Manrope, JetBrains Mono, IBM Plex; purple-to-blue gradients; glassmorphism card grids; emoji as icons; identical rounded cards with the same soft shadow; ALL-CAPS tracked eyebrow labels; cream #F4F1EA + terracotta; black + acid green; '→' on every button.
- Fonts are self-hosted from `@fontsource/*` npm packages (only the art director installs them).
- Motion: springs (stiffness/damping specified), interruptible, `prefers-reduced-motion` honoured, 60 fps on a mid laptop.
- Accessible: keyboard play (Space bows, Tab reaches every control, visible focus), contrast AA for text, works on a 390x844 phone and a 1440x900 laptop.
- Verify for real: run it, screenshot with `node tools/shot.mjs`, look at the PNG with the Read tool, fix what looks wrong. Report failures honestly.

## Workspace rules for every subagent

- Work only inside `D:\codestuff\nodal`, and only in the files your task assigns you. Never touch other folders under `D:\codestuff`.
- Do **not** run `npm install` unless your task says you are the installer. Dependencies already installed: vite, svelte, @sveltejs/vite-plugin-svelte, typescript 6, svelte-check, vitest, tsx, playwright-core.
- Do **not** run git commands that write (no commit, add, checkout, reset, stash). The orchestrator commits.
- Ports: use only the port your task gives you. Start a dev server detached and note its PID, for example in PowerShell:
  `$p = Start-Process -FilePath "cmd.exe" -ArgumentList "/c","npx vite --port 4120 --strictPort > .vite-4120.log 2>&1" -WorkingDirectory "D:\codestuff\nodal" -WindowStyle Hidden -PassThru; $p.Id`
  At the end stop only what you started: `taskkill /PID <id> /T /F`.
- Screenshots: `node tools/shot.mjs --url http://127.0.0.1:<port>/<page> --out shots/<you>/<name>.png --w 1440 --h 900 --wait 1500`. Script mode supports clicks, holds, drags, keys, eval. Headless Edge here has real GPU WebGL2. Then Read the PNG and actually look at it.
- Nothing leaves this machine: no pushes, no deploys, no network calls from the game.
- Never print or copy secrets.
