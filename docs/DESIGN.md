# Nodal: design (v3, December 2026)

This file describes how Nodal v3 looks and behaves. It replaces the earlier "lamp and score"
plan (serif type, beige room, musical words), which is in git history before commit `ce2a2cb`
if anyone needs it. `docs/mock/` is the proof for that old plan and is no longer current.

Code is the source of truth for values: `src/ui/tokens.css` (colours, shape, motion),
`src/ui/fonts.ts` (Inter), `src/plate/palette.ts` (plate colours per stage), `src/ui/copy.ts`
(every word the player reads), `src/ui/world/` (the drawn world).

---

## 1. The idea

An idle game where you can see the progress. You hold a vibrating plate; sand draws a pattern;
notes come in; you buy instruments. Every purchase is something you can see in the world behind
the panels, and the camera pulls back as the world fills:

1. **Stage 1, Workshop.** A bench with the plate under a lamp, in a room. Each instrument has
   its corner: forks and glasses on trays at the bench, harps, organ pipes, bells and bowls on
   the walls and floor. A corner opens (a rug, the first object) when you buy its first
   instrument, and its rug grows to fit what is in it. The plate stays at least ~140 px on a
   desktop.
2. **Stage 2, Earth.** The camera pulls back out of the room: the workshop becomes a ring of
   gold lights around the globe, the plate's sand lies on the globe, city lights appear as you
   buy Earth instruments, mics sit on the bright spots.
3. **Stage 3, Space.** The camera pulls back again: the plate is the Sun, everything you own is
   a galaxy disc of lights around it (one instanced WebGL draw), the Milky Way behind.

Stage moves are one continuous zoom (2.8 s): the old place shrinks away while the new one grows
in; the plate fades out before the middle of the zoom and comes back as the new surface.

## 2. Colour

Night. The world is drawn dark; the interface is dark glass over it.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#070a11` | page and world background |
| `--card` | `rgb(14 19 30 / 0.80)` + blur 22 px | panels (glass over the world) |
| `--text` / `-2` / `-3` | `#f3f5f9`, 64 %, 40 % | labels: primary, secondary, quiet |
| `--accent` | `#f2c46d` | the one accent: buy buttons, notes, primary buttons, the goal card that is ready, milestone glow |
| `--gem` | `#a9c7f5` | gem counts only (never a button fill) |
| `--stage` | gold `#e8b86e`, teal `#5fc9b9`, blue `#9dc0f2` | the stage chip dot and stage-specific light (workshop, Earth, space) |

Rules:
- One accent. Every primary button is gold, in every stage (Start over included).
- Chips are neutral (`--card-2` / `--card-3`) with a small tint dot when colour carries meaning
  (chord notes); no traffic-light fills.
- The plate per stage (`palette.ts`): workshop blued steel with pale sand; Earth sand only, over
  the globe (`setMetal(0)` + `setSurface({ globe: 1 })`); space the plate is the Sun
  (`setSurface({ sun: 1 })`: emissive, limb-darkened, faint bright filaments for the sand).

## 3. Type

Inter (variable) for everything, Pretendard as the Korean fallback. Numbers use tabular figures.
Sizes: score 52 px desktop / 42 px phone, panel titles 17–20 px, rows 15–16 px, secondary
12.5–13.5 px. No serif, no italics for decoration.

## 4. Words

Plain words that say what a thing is (see `src/ui/copy.ts` and `docs/GLOSSARY.md`):
notes, gems, instruments, upgrades, chords, patterns, mics, depth, Start over, Go deeper.
Large numbers are written out in the score ("4.465 sextillion") and shortened elsewhere with
a tooltip that spells them out. Hints name the place on screen ("the gold card at the bottom",
"on the globe").

## 5. Layout

- **Desktop / landscape tablet:** left column = score, the world, the next-goal bar, two goal
  cards (New pattern, Start over / Go deeper); right column = one glass card with tabs at the top
  (Shop, Mics, Upgrades, Chords, Patterns, Depth) and the list. Below 940 px wide the two goal
  cards stack.
- **Phone, and portrait tablets up to 1100 px:** stacked: score and world in the top ~47 % of
  the screen, goal cards under it, the list card below with a tab bar at the bottom.
- The world's camera frames its content inside the left column's gap (`[data-world-slot]`).
- Labels in the world sit at the edge of what they name, never over the plate; when the place is
  taken they try a row up, a row down or a side step, else hide. Note pops (+1.2B) start where
  no label, mic or chip is in their path.
- The stage card is centred on the world, not on the window.

## 6. Motion

Springs (mass 1, values in `tokens.css`) for presses, sheets and numbers. The world camera is a
critically damped spring (ω = 2.6 rad/s), so the pull-back on a new corner is slow and smooth.
Reduced motion: no camera motion, no zoom, instant changes.

## 7. Performance

60 fps with thousands of instruments:
- The world draws into a static layer only when something changes; moving parts are drawn over
  it each frame. Lights (Earth ring, galaxy disc) are one instanced WebGL draw.
- During a stage move the workshop is drawn once and scaled, not redrawn each frame.
- Work for the next stage is done before the click: at start-up the coming places' frames are
  replayed into stand-in canvases (so the GPU builds its programs then, not on the click); the
  globe and the Milky Way are built in slices at idle; the next pattern's field and listening
  spots, and the big cues' sounds and reverb, are prepared at idle.
- `tools/perf.mjs` (steady state) and `tools/perf-move.mjs earth|space` (a stage move: long
  frames and what ran in them) measure it.

## 8. Screenshots

`shots/v3/fix/` (this round), `shots/v3/final/` (the previous round). `tools/shot.mjs` takes
them with the installed Edge; `?min=N&nointro` jumps to N minutes of play.
