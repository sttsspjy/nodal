# Nodal: design system

Owner: art director. Source of truth for colour, type, layout, motion, copy and numbers.
Code mirror: `src/ui/tokens.css` (every value below exists there as a custom property) and `src/ui/fonts.ts`.
Proof: `docs/mock/index.html` (main screen, all panels and sheets, via URL params), `docs/mock/light.html` (the four lights), screenshots in `shots/art/final-*.png`.

> **v3 (December 2026) supersedes the colour and type sections below.** The UI is a night
> palette with one gold accent and one tint per stage (workshop gold `#f2c46d`, Earth teal
> `#5fc9b9`, space blue `#9dc0f2`), set in Inter; the values live in `src/ui/tokens.css` and
> `src/ui/fonts.ts`, the plate colours in `src/plate/palette.ts`. Behind the panels a world is
> drawn (`src/ui/world/`): the bench and workshop room that fill with what you buy, the Earth,
> then the Sun inside a disc of lights. The camera pulls back as each place fills. Screenshots:
> `shots/v3/`.

---

## 1. Point of view

**One lamp in a dark room, and a plate that sings under it.**

Nodal should feel like standing at a bench at night with a single lamp over a steel plate. The plate is the only bright thing; the sand *is* the light. Everything around it is set like the small print on a good record sleeve or the instrument list of a score: few words, exact numbers, a lot of quiet. Things you can act on are lit; things you cannot are in shade, so the interface reads as light falling on objects rather than as coloured buttons.

As the music moves outward (workshop, then the Earth, then the sky) the light in the room changes: lamplight, then daylight through cloud and sea water, then starlight. At the very end the last sound turns the room back to the colour of the lamp, because the young universe, when its sound froze into the sky, was about 3000 K: the colour of an incandescent bulb. The game ends in the light it began in. That is the whole palette idea, and it is physically true.

The typographic idea is musical: voices are listed like the instruments down the left edge of a score, their share of the hum is written as a dynamic (*pp* to *ff*), their tuning as a true fraction (3⁄2), the chord as a ratio (4 : 5 : 6 : 7), each movement carries a tempo word. These are not ornaments; each one carries a number the player needs.

Boldness is spent in one place: the plate. The rest is disciplined.

---

## 2. Palette

### 2.1 Core (movement I, the workshop lamp, about 3200 K)

| Name | Hex | Role |
|---|---|---|
| **Room** | `#201E1A` | page ground: the dark around the lamp, warm graphite (not black, not brown) |
| **Plate** | `#0F1113` | blued steel; the darkest thing on screen, so the plate reads as an object |
| **Sand** | `#E9DCC3` | quartz in lamplight; the brightest large area on screen |
| **Lamp** | `#F4D7A6` | the light itself: affordable, primary action, focus, selection, "new" |
| **Bronze** | `#C99556` | bell metal: overtones (the prestige currency). The one colour that never changes between movements, because overtones are the one thing that survives a reset |
| **Ink** | `#EDE7DB` | text |

Supporting values (movement I):

| Token | Hex | Use |
|---|---|---|
| `--room-raised` | `#2A2723` | sheets, hovered rows (nearer the lamp = lighter) |
| `--room-sunk` | `#181613` | troughs: segmented control track, switch track |
| `--hairline` | `#38342E` | 1 px rules |
| `--ink-2` | `#A39C90` | secondary text, unaffordable costs (6.1 : 1 on room) |
| `--ink-3` | `#78726A` | locked silhouettes, disabled (3.4 : 1, never for text you must read) |
| `--danger` | `#EF6B5E` | "Erase this save" only (5.5 : 1) |

### 2.2 Semantic roles (components use these, never raw hex)

| Role | Token | Movement I value | Contrast on room |
|---|---|---|---|
| text | `--c-text` | ink `#EDE7DB` | 13.5 |
| muted | `--c-text-muted` | `#A39C90` | 6.1 |
| affordable | `--c-affordable` | lamp `#F4D7A6` | 12.0 |
| unaffordable | `--c-unaffordable` | `#A39C90` | 6.1 |
| locked | `--c-locked` | `#78726A` | 3.4 (large/disabled only) |
| new | `--c-new` | lamp | 12.0 |
| focus ring | `--c-focus` | lamp, 2 px outline, 3 px offset | 12.0 |
| overtone | `--c-overtone` | bronze `#C99556` | 6.3 |
| danger | `--c-danger` | `#EF6B5E` | 5.5 |
| drawings | `--c-drawing` | sand | 12.5 |

Rule: *affordable vs unaffordable is a difference of light (value), with hue as a second cue.* A player with no colour vision still sees lit and unlit. Never encode state by hue alone.

### 2.3 Movement shifts

The whole UI switches by one attribute: `<html data-movement="1|2|3|finale">`. Each movement redefines room, ink, lamp, sand and the plate set; bronze and danger stay.

| | I. The workshop | II. The Earth | III. The sky | Finale |
|---|---|---|---|---|
| The light | lamp, ~3200 K | daylight through cloud and sea water | starlight, >10 000 K | the young universe, 3000 K |
| Tempo word | *moderato* | *adagio* | *grave* | *senza misura* |
| `--room` | `#201E1A` | `#1B1F1E` | `#12141B` | `#241910` |
| `--room-raised` | `#2A2723` | `#242928` | `#1B1E27` | `#2F2216` |
| `--room-sunk` | `#181613` | `#151817` | `#0E1015` | `#1C130C` |
| `--hairline` | `#38342E` | `#333A38` | `#2A2E3A` | `#45331F` |
| `--ink` | `#EDE7DB` | `#E5EAE6` | `#E4E8F3` | `#FBEBD8` |
| `--ink-2` | `#A39C90` | `#9AA39F` | `#959BAE` | `#C4A98A` |
| `--ink-3` | `#78726A` | `#6B7471` | `#646A7E` | `#87705A` |
| `--lamp` | `#F4D7A6` | `#BFE3D3` sea-glass | `#C5D4FA` starlight | `#FFB46B` 3000 K |
| `--sand` | `#E9DCC3` | `#DDDACD` | `#D6DCEA` | `#FFD9AA` |

All text pairs stay at or above 6 : 1 (muted) and 12 : 1 (ink, lamp) in every movement; checked with the WCAG formula.

The room gets darker and cooler as the music moves away from the workshop (I → III), then the finale floods it warm. The change between movements is a 2.4 s crossfade of every token (interpolate in OKLab), started by the movement transition, never by a page reload.

### 2.4 Plate palette (WebGL renderer)

Keys match `PlatePalette` in `src/plate/palette.ts` (the plate engineer already mirrors these presets). Linear-RGB floats are `srgbToLinear(hex / 255)`.

**I. Workshop: blued steel square under a lamp**

| Key | Hex | Linear RGB |
|---|---|---|
| background | `#201E1A` (= room) | `[0.0144, 0.0130, 0.0103]` |
| plate (base) | `#0F1113` | `[0.0048, 0.0056, 0.0065]` |
| sheen | `#5C5146` | `[0.1070, 0.0823, 0.0612]` |
| sand (lit grain) | `#E9DCC3` | `[0.8148, 0.7157, 0.5457]` |
| sandShade | `#C9B693` | `[0.5841, 0.4678, 0.2918]` |
| ridge (dense highlight) | `#FFF4E0` | `[1.0000, 0.9047, 0.7454]` |
| glow (vibration, additive) | `#F4D7A6` | `[0.9047, 0.6795, 0.3813]` |
| clamp (centre nut) | `#8C6A42` | `[0.2623, 0.1441, 0.0545]` |

**II. Earth: dark bronze disc in sea light**

| Key | Hex | Linear RGB |
|---|---|---|
| background | `#1B1F1E` | `[0.0110, 0.0137, 0.0130]` |
| plate | `#15120F` | `[0.0075, 0.0060, 0.0048]` |
| sheen | `#4D514D` | `[0.0742, 0.0823, 0.0742]` |
| sand | `#DDDACD` | `[0.7231, 0.7011, 0.6105]` |
| sandShade | `#B9B7AA` | `[0.4851, 0.4735, 0.4020]` |
| ridge | `#F4F6F0` | `[0.9047, 0.9216, 0.8714]` |
| glow | `#BFE3D3` | `[0.5210, 0.7682, 0.6514]` |
| clamp | `#8C6A42` | `[0.2623, 0.1441, 0.0545]` |

**III. Sky: a sphere at night, lit at the limb**

| Key | Hex | Linear RGB |
|---|---|---|
| background | `#12141B` | `[0.0060, 0.0070, 0.0110]` |
| plate | `#0A0C12` | `[0.0030, 0.0037, 0.0060]` |
| sheen (limb light) | `#5A6890` | `[0.1022, 0.1384, 0.2789]` |
| sand | `#D6DCEA` | `[0.6724, 0.7157, 0.8228]` |
| sandShade | `#AAB2C6` | `[0.4020, 0.4452, 0.5647]` |
| ridge | `#F3F6FF` | `[0.8963, 0.9216, 1.0000]` |
| glow | `#C5D4FA` | `[0.5583, 0.6584, 0.9560]` |
| clamp (unused, no post) | `#3A4256` | `[0.0423, 0.0545, 0.0931]` |

**Finale: 3000 K**

| Key | Hex | Linear RGB |
|---|---|---|
| background | `#241910` | `[0.0176, 0.0097, 0.0052]` |
| plate | `#120C08` | `[0.0060, 0.0037, 0.0024]` |
| sheen | `#7A4A22` | `[0.1946, 0.0685, 0.0160]` |
| sand | `#FFD9AA` | `[1.0000, 0.6939, 0.4020]` |
| sandShade | `#E0A96A` | `[0.7454, 0.3968, 0.1441]` |
| ridge | `#FFF1DE` | `[1.0000, 0.8796, 0.7305]` |
| glow | `#FFB46B` | `[1.0000, 0.4564, 0.1470]` |
| clamp | `#7A4A22` | `[0.1946, 0.0685, 0.0160]` |

Lighting notes for the renderer (what the mock does, `docs/mock/chladni.js`):
- One light, up and to the left (plate coords ≈ 0.16, 0.08). Sheen is a broad soft falloff (σ² ≈ 0.42 in plate units), at most 50 % of the way from base to sheen. It must never read as a spotlight blob.
- Brushed steel: per-row noise ±5 %, per-pixel ±2 %. Barely visible; it stops the plate looking like a flat fill.
- Each grain casts a 1 px shadow down-right (away from the lamp). This is what makes sand look like sand and not like noise.
- Grain colour ramps sandShade → sand → ridge as grains pile up; grains nearer the lamp are up to 22 % brighter.
- Stray grains off the lines: about 0.2 % density, never more. Too many and the plate looks like TV static.
- Crossings of nodal lines must not bloom into stars: floor the field gradient when computing distance-to-line.
- Glow is additive, proportional to drive, strongest on antinodes (|field| large), max 5 % at drive 1. Bowing adds a lamp-coloured shimmer at the contact point.
- Square and circle plates have a bronze centre nut (the post that clamps a Chladni plate, which is why the centre is always on a nodal line). The sphere has none.
- Sphere: limb darkening (×0.55 at the edge) plus a thin rim of sheen; choose tesseral modes with few lines, so it reads as a ringing star and not as a wireframe globe (the mock's study in `light.html` is too globe-like; that is a known weakness, see section 12).

The room itself answers the plate: a radial pool of lamp colour centred on the plate at `alpha = 0.045 + 0.05 × energy`, where `energy` is the bow amplitude (0..1). Bowing makes the room glow faintly. Nothing else in the UI glows.

---

## 3. Typography

### 3.1 Families (self-hosted, `src/ui/fonts.ts`)

| Face | Package | Axis used | Role |
|---|---|---|---|
| **Sofia Sans** (Lettersoup, 2022) | `@fontsource-variable/sofia-sans` (`wght.css`) | wght 300-560 | every number, every control, all exact things |
| **Brygada 1918** (revival of a 1918 Polish book face) | `@fontsource-variable/brygada-1918` (`wght.css`, `wght-italic.css`) | wght 400-700, roman + italic | voice names, movement titles, fractions, ratios, dynamics, flavour lines |

Why these two:
- **Sofia Sans** is a humanist grotesk with narrow, slightly calligraphic figures. At weight 300 and 72 px its tabular numerals look like the engraved scale of a precision instrument, not like a dashboard; at 13 px it stays open and legible on a dark ground. Its tabular figures keep the comma and point proportional (Schibsted Grotesk, the runner-up, spaces them out to full figure width and the readout looked like `1 , 248 , 906`; rejected on sight).
- **Brygada 1918** has the best bold italic of the eleven serifs I set side by side. Its *pp mf ff* look like the dynamics in an engraved score, its diagonal fractions (3⁄2, 7⁄4) are drawn, not faked, and its roman carries a voice name with some warmth. It is a 1918 face, not a Victorian one, so it does not pull the design toward the "19th-century science book" default.
- Two faces, clearly different jobs: the sans measures, the serif names and sings.

The sans never goes italic. The serif is never used for a number that changes every frame.

Fallbacks: `ui-sans-serif, sans-serif` and `ui-serif, Georgia, serif`. Load fonts before first paint of the readout (`document.fonts.ready` gates the intro) so the number never re-lays out.

### 3.2 Scale

From the classic typographic scale (Bringhurst): 12, 14, 16, 18, 21, 24, 36, 48, 72.

| Token | px | Face, weight | Used for |
|---|---|---|---|
| `--t-micro` | 12 | sans 420 | time-to-afford, figure numbers, units under drawings |
| `--t-small` | 14 | sans 420/540 | controls, tab labels, secondary lines (13 px allowed for row sub-lines) |
| `--t-body` | 16 | sans 420 | body, sheet text, costs (540) |
| `--t-name` | 18 | serif 430 | voice names, caption titles (Mode (3, 5)) |
| `--t-title` | 21 | serif 430 / sans 300 | movement title; owned counts (sans light) |
| `--t-head` | 24 | serif 430 | sheet titles, overtone count (sans 540) |
| `--t-chord` | 36 | serif 400 | the chord ratio 4 : 5 : 6 : 7 |
| `--t-read-s` | 48 (42 used) | sans 300 | readout on phone |
| `--t-read-l` | 72 | sans 300 | readout on desktop |

Leading: display numerals 1.0; sans text 1.35; serif text 1.45 (serif gets more). Line length: sheet and flavour text max 46 ch.

### 3.3 Weights and tracking

- Sans regular is **420**, not 400: on a dark ground 400 looks thin. Emphasis and buttons **540**. Readout **300**.
- Serif names **430**; dynamics **700 italic**.
- Tracking: readout −0.025 em; small sans (≤ 14 px) +0.012 em; everything else 0. Never letter-space lowercase for decoration. No all-caps labels anywhere.

### 3.4 Numerals

- Every number that changes: `font-variant-numeric: tabular-nums lining-nums` (class `.nd-num`). Digits never jitter while counting.
- Right-align numbers in columns (owned, cost). Left-align the readout; its width only changes when a digit is added.
- Fractions: `font-variant-numeric: diagonal-fractions` on the serif (`.nd-frac`), source text `3/2`.
- Ratios: serif, lining figures, a normal space either side of each colon: `4 : 5 : 6 : 7`.
- Exponents: `1.24 × 10<sup>15</sup>`, sup at 0.58 em, `line-height: 0`, raised 0.72 em, so the line never grows. The `×` is U+00D7, the minus in exponents is U+2212.
- Magnitude suffix (K, M, B, T): same face and weight, separated by a hair of space (`.sfx { margin-left: 0.1em }`, or U+200A). Never a full space, never glued.

---

## 4. Layout

### 4.1 Three concepts compared

**A. Stage and score** (chosen). The plate takes the full height on the left; one column on the right reads top to bottom like a score: where you are, what you have, what you can add. The plate's caption sits under it.

```
Desktop 1440 x 900
+--------------------------------------------------------------------------------------------------+
|  48 |                                              | 72 |                                     | 48 |
|     +----------------------------------------------+    I. The workshop  moderato     Settings     |
|     |                                              |                                              |
|     |                                              |    1,248,906                                 |
|     |                                              |    resonance   +38.6K per second             |
|     |                                              |                                              |
|     |                 THE PLATE                    |    [ Voices | Tuning | Overtones | Figures ] |
|     |                 748 x 748                    |    6 of 15 voices heard      [ x1 x10 Max ]  |
|     |        min(100dvh - 152px, 54vw, 820px)      |    1/1  Tuning fork  mp          48   18.2K  |
|     |                                              |    3/2  Wine glass   f           31   96.4K  |
|     |                                              |    5/4  Monochord    mf          22    341K  |
|     |                                              |    ...                                       |
|     |                                              |    II   The Earth  (locked group)            |
|     +----------------------------------------------+                                              |
|     Mode (3, 5)      Harmonic seventh    [#] Find mode (3, 7) 3.20M   14 overtones are ready [Let it ring out]
+--------------------------------------------------------------------------------------------------+

Phone 390 x 844
+------------------------------------+
| I. The workshop  moderato Settings |
| 1,248,906              resonance   |
|                 +38.6K per second  |
| +--------------------------------+ |
| |                                | |
| |          THE PLATE             | |
| |          358 x 358             | |
| |                                | |
| +--------------------------------+ |
| Mode (3, 5)     Harmonic seventh   |
| [#] Find mode (3, 7)        3.20M  |
| 6 of 15 voices heard  [x1 x10 Max] |
| 1/1 Tuning fork mp     48   18.2K  |
| 3/2 Wine glass f       31   96.4K  |   scrolls; the plate docks (4.4)
|------------------------------------|
|  Voices  Tuning  Overtones Figures |   tab bar, 64 px + safe area
+------------------------------------+
```

**B. Centre stage.** Plate centred (~640 px), voices in a left column, mode/tuning in a right column, readout centred above.

```
+--------------------------------------------------------------------------------------------------+
|                         1,248,906 resonance   +38.6K per second                                   |
| +--------------------+    +------------------------------+    +----------------------------+     |
| | Voices             |    |                              |    | Mode (3, 5)                |     |
| | 1/1 Tuning fork    |    |          THE PLATE           |    | Find mode (3, 7)           |     |
| | 3/2 Wine glass     |    |          640 x 640           |    | Tuning                     |     |
| | ...                |    |                              |    | Overtones                  |     |
| +--------------------+    +------------------------------+    +----------------------------+     |
+--------------------------------------------------------------------------------------------------+
Phone: plate on top, two swipeable pages below (voices | the rest).
```

**C. Plate as ground.** The plate fills the window; the UI floats over the sand on translucent panels.

```
+--------------------------------------------------------------------------------------------------+
| 1,248,906                       (sand figure, cropped to 16:10, edge to edge)          Settings   |
| +38.6K per second                                                                                 |
| +--------------+                                                                                  |
| | Voices       |   frosted panel over the sand                                                    |
| | ...          |                                                       [ Find mode (3, 7) ]       |
| +--------------+                                                                                  |
+--------------------------------------------------------------------------------------------------+
Phone: full-screen plate, bottom sheet over it.
```

**Choice: A.** 
- The plate gets the largest possible square (748 px at 900 tall: 83 % of the height); in B it shrinks to 640 and shares attention with two columns of equal weight.
- A Chladni figure is a statement about the *boundary* of the plate: the lines exist because the edges are free. C crops the square to the window and hides exactly what makes the figure true; it also puts text on moving sand (contrast fails) and needs frosted glass panels (a banned default) that cover the hero, which pillar 1 forbids.
- In A the most frequent loop (read the number, read a cost, press a row) happens in one column, top to bottom, without the eye crossing the plate. In B the readout is centred and the costs are on the far left: the eye ping-pongs.
- The phone is the same reading order stacked, so there is one layout model, not two.

### 4.2 Desktop grid (1440 x 900)

- Page padding: 36 top, 48 sides, 28 bottom.
- Columns: `--plate` (min(100dvh − 152px, 54vw, 820px), 748 px here), 72 px gap, score column `minmax(0, 1fr)` (524 px here).
- Stage: plate, 22 px gap, caption row (min 56 px) aligned to the bottom of the page.
- Score: movement header at the top; the ring-out entry at the bottom, sharing a bottom line with the plate caption; the voice list fills between and scrolls internally if needed.
- Alignment: everything left-aligned to the column edge. Numbers right-aligned in their columns. Nothing centred except tab labels and the phone tab bar.
- At 1280 x 720 the plate becomes 568 px and the score column widens; at widths under 1100 the plate is capped by 54vw. Below 640 px the phone layout takes over.

### 4.3 Where everything lives

| Element | Desktop | Phone |
|---|---|---|
| Resource readout (resonance, per second) | top of score column, under the movement title | top, number left, unit and rate right |
| Voice list | score column, tab "Voices" | below the plate and caption; tab bar "Voices" |
| Mode control | plate caption, right end | full-width button under the caption |
| Current chord | plate caption, middle | caption, right half |
| Tuning panel | score column, tab "Tuning" | tab bar "Tuning" (page below the caption) |
| Overtone ladder | score column, tab "Overtones" | tab bar "Overtones" |
| Figure book | score column, tab "Figures" | tab bar "Figures" |
| Settings | "Settings" text button, top right of score column; replaces the panel, tabs hidden, "Done" returns | same button, full page with "Done" |
| Ring-out entry ("Let it ring out") | bottom of the Voices panel, appears when it is worth at least 1 overtone | end of the voice list |
| Ring-out confirm, offline report | sheet rising over the score column; scrim dims only the score column | bottom sheet, plate docked small at top |
| Prestige ceremony, finale | full window, the plate stays where it is | full window |

**The plate is never covered.** Sheets and panels only ever occupy the score column (desktop) or the space below the docked plate (phone).

### 4.4 Phone behaviour

- Plate width = screen − 32 px. As the page scrolls up past the caption, the plate docks: it scales (transform, not re-render) to a 64 px square pinned at the top right beside a compact readout (resonance 24 px). Scroll-linked 1:1; when scrolling stops between states it settles with the plate spring. The docked plate still animates and still bows (hold on it, or Space with a keyboard).
- Tab bar: 64 px + safe area, room colour at 92 % with an 18 px backdrop blur (the only blur in the product; it is the iOS bar material and sits over the list, never over the plate).
- Rows 56 px tall; every hit target ≥ 44 px.

---

## 5. Components

All interactive elements: `:focus-visible` → 2 px lamp outline, 3 px offset, following the element's radius. Hover (pointer devices only) lightens toward the lamp; press scales with the press spring. Disabled elements are in shade (ink-3) and announce why via `aria-describedby`.

### 5.1 Plate stage
- Anatomy: canvas (radius 3 px, `--shadow-plate`, the only shadow in the system), caption row below.
- Input: pointer down on the plate = bow (contact point = pointer position on the plate edge nearest to it); hold Space = bow. Cursor `grab` → `grabbing`. `touch-action: none`.
- First session only: one muted line under the plate in place of the caption, "Hold on the plate to bow it. Space works too." It disappears after 3 s of bowing, for good.
- Purchases call `plate.kick(0.15 + 0.1 × log10(amount))`; a new mode calls `setFigure` (sand migrates, 2.4 s).

### 5.2 Plate caption
- Three blocks: **Mode** (`Mode (3, 5)` serif 18; sub "Figure 5. Everything ×8" sans 14 muted), **Chord** (name in serif italic 18; sub: ratio + multiplier), **Mode control** (5.3). Gap 40 px.
- When a chord is discovered the chord block is where it is announced (name changes, lamp colour for 4 s fading to ink, cue `chord`). No toast.

### 5.3 Mode control ("Find mode (3, 7)")
- Anatomy: 56 px tall button, radius 10, `--room-raised` with a 1 px hairline inset; next-figure line drawing 40 px (from `plate.renderThumbnail`), label (sans 540, 15 px), cost (tabular).
- Progress: a 2 px lamp line along the bottom edge from 0 to `have / cost`. No fill behind the text (tested; a fill edge cutting through the label looked broken).
- From Movement II costs are scientific ("8.87 × 10¹⁵") and too wide to sit beside the label, so the label and cost **stack**: label (15 px) over cost (13 px, muted), both on one line each. The caption then still fits at 748 px.
- States: *unaffordable* (label ink, cost muted, progress line); *affordable* (1 px lamp ring, label and cost in lamp, progress line full); *pressed* (scale 0.97); *maxed* (the button becomes text: "Every figure of the square plate is drawn.").
- Action: cue `mode`, the mode-change moment (7.3).

### 5.4 Readout
- Number: sans 300, 72 px (phone 42), tabular, left-aligned, optical −4 px left nudge. Long format (8.1).
- Second line: "resonance" (serif italic, muted) then the rate "+38.6K per second" (sans 16 ink).
- Discrete jumps (a purchase, offline gains, a reset) roll with the number spring; continuous income is written directly each frame (no spring, no lag).
- `aria-live="off"`; a hidden polite live region announces only purchases and milestones.

### 5.5 Tabs (desktop) and tab bar (phone)
- Desktop: segmented control, `--room-sunk` track radius 10, 3 px inset, a raised pill (`--room-raised`, 1 px inner top highlight) that slides with the pill spring. Labels sans 14/540; selected ink, others muted. A 5 px lamp dot after a label = something new inside.
- Phone: bottom tab bar with four drawn icons (section 10) and labels 13 px. Selected: ink label, lamp icon stroke.
- Keyboard: arrow keys move between tabs (roving tabindex), Enter/Space selects.

### 5.6 Buy amount
- Segmented control (×1, ×10, Max), 168 px, 26 px tall, right of "6 of 15 voices heard". It sets the amount for every row; each row shows the cost of that amount. Max shows the count it will buy in the row's sub-line ("Buy 7").
- Shortcut: B cycles; Shift-click on a row buys max regardless.

### 5.7 Voice row
- Anatomy (grid `38px | 1fr | 54px | 96px`, row ≥ 60 px, padding 9/12/9/6):
  1. **Tuning** fraction (serif, diagonal fractions, 22 px, muted), or "–" when untuned.
  2. **Name** (serif 18) followed by its **dynamic** (serif bold italic 15, muted): the voice's share of the hum: *ff* ≥ 50 %, *f* ≥ 30 %, *mf* ≥ 15 %, *mp* ≥ 7 %, *p* ≥ 2 %, *pp* below. `title` gives the exact percent.
  3. **Sub-line** (sans 13 muted): tuned frequency, then its production: "660 Hz, 13.9K per second".
  4. **Owned** count (sans 300, 21 px, tabular, right).
  5. **Cost** for the selected amount (sans 540, 16 px, tabular, right); below it, when unaffordable, the wait: "in 1m 14s" (12 px muted).
- Hairline between rows, inset to start at the name column. It disappears around a hovered row.
- The whole row is one `<button>`: "Buy 1 wine glass for 96.4K".
- States:
  - *affordable*: cost in lamp. Hover fill `--lamp-glow` (lamp at 14 %).
  - *unaffordable*: cost muted, wait line shown. Press still allowed: it plays `deny` (a soft muted pluck) and shakes nothing. No red.
  - *newly revealed*: a 6 px lamp dot before the name, name in lamp, the sub-line becomes the voice's flavour fact in serif italic ("Its hum sounds an octave below its strike."). Owned shows 0 in ink-3. Reverts after the first purchase.
  - *locked silhouette* (next voice of the current movement not yet heard): no name. The name slot shows the real frequency in serif ink-3 ("A sound near 220 Hz"), sub-line "Heard at 25.0M resonance". No cost column. Rows further ahead are not shown at all; the count "6 of 15" tells the player more exist.
  - *locked movement*: one row per future movement: roman numeral in the fraction column, the movement title in serif ink-3, one true line ("Five voices, from 40 Hz to a few millihertz."). A hairline above it.
- Interactions: press spring to 0.985; on purchase: `kick`, cue `buy` (pitched to that voice's ratio), owned count rolls (number spring), cost rolls to the next cost.

### 5.8 Ring-out entry
- Bottom of the Voices panel once a reset would give ≥ 1 overtone. Left: "14 overtones are ready" (sans 540, bronze) and "Every voice falls silent. Figures, chords and overtones stay." Right: outline button "Let it ring out" (bronze ring at 70 %, bronze text, 44 px).
- Before it is available, the slot is empty (no teaser, no disabled button).

### 5.9 Tuning panel
- **Chord block**: ratio (serif 36) + name (serif italic 21) + "Everything ×2.4. Found just now." Below it the **chord trace**: the sum of the tuned voices drawn as one line across the column (sand colour, 1.2 px), three periods, with a faint lamp hairline at each repeat. Then one serif italic line: "The chord repeats 110 times a second. Shorter repeats sound sweeter." (periodicity is the real reason simple ratios sound consonant; the picture shows it.)
- **Monochord strings**, one per owned voice: name (serif 16, 112 px) | a string (1 px ink-3) with fret ticks at every unlocked just ratio between 1/1 and 2/1, placed by pitch (`x = log2(ratio)`), end ticks taller | the chosen fraction (serif 20, lamp). The chosen ratio is a 12 px lamp dot with a soft ring. A shared scale above the strings labels every fret (diagonal fractions 15 px, staggered on two lines so they never collide).
- Interaction: drag the dot along the string (or tap a fret); while dragging, audio glides with the finger; on release the dot snaps to the nearest fret with the snap spring (it overshoots once, like a plucked string settling). Keyboard: focus the string, Left/Right move fret by fret, Home = 1/1, End = 2/1. Ratios the player has not unlocked (`palette(state)`) are not drawn. How the scale stays legible at 27 ratios: 13.2.
- Untuned voice: name muted, string replaced by "Own a bell to tune it."
- **Chords found**: superseded by the chord list in 13.2 (20 named chords, four states).

### 5.10 Overtone ladder
*The rung drawing, pitch axis and purchase animation below still hold. Layout, statuses, branches, scrolling and buying are defined by 13.1, which replaces anything here that disagrees.*
- Header: "9 overtones" (sans 540, 24 px, bronze) + "Each harmonic is yours for good. Letting the workshop ring out now adds 14."
- Body: a 52 px **pitch axis** on the left: a hairline with ticks placed at `log2(n)`, so they crowd together toward the top exactly as the harmonic series does on a piano. A thin curve connects each tick to its rung. Rungs on the right are evenly spaced (41 px), the 2nd harmonic at the bottom, climbing upward. The connectors are the honest part: they show the true spacing while the rows stay readable.
- Rung anatomy: n (sans 12 muted) | the string's nth mode drawn as n loops (64 x 18, both extremes of the standing wave) | name ("Seventh harmonic", serif 15) and effect (sans 12.5 muted) | cost ("5 overtones") or state.
- States: *yours* (loops and connector in sand, "Yours" muted); *affordable* (loops, connector and cost in bronze); *unaffordable* (cost muted); *locked* (all ink-3, reason as the effect line: "Needs the sixth.", "Sounds only on Earth.").
- Buying: press spring; the rung's loops animate once from flat to full amplitude (0.6 s, reveal spring), connector turns sand, cue `chord` transposed to that harmonic.
- Effects come from the engine (`UpgradeDef.text`). The mock's ladder (spine only, Movement I) predates 13.1: its effect lines and costs are placeholders, and its layout is superseded by 13.1.

### 5.11 Figure book
- Header: "The square plate" (serif 18) + "5 of 20 figures drawn. Chladni published the first of these in 1787."
- Grid: 5 columns, gaps 12/18. Each cell: a square line drawing (plate colour fill, sand nodal lines 1 px, from `renderThumbnail`) + caption "(3, 5)" in serif 13. The current figure has a lamp dot after its caption. The next figure (the one the mode button previews) is drawn at 40 % with caption "Next". Unseen: a hairline square and its number only.
- One section per plate shape (square, circle, sphere); sections for later movements appear when the movement opens.
- Click a figure: the plate shows it for 3 s as a ghost (sand does not move; the lines draw in lamp at 30 % over the current figure), then fades. Pure looking, no gameplay effect.

### 5.12 Settings
- Rows 60 px with hairlines: Sound (switch), Volume (slider, 2 px track, lamp fill, 22 px thumb), Reduce motion (segmented: System / On / Off), Save (note "Saved on this device 12 seconds ago. ..." + "Copy save code", "Paste a save code"), Start over (note + "Erase this save" in danger outline). Colophon at the bottom in serif italic.
- Switch: 50 x 30, on = lamp thumb on a lamp-tinted track; moves with the pill spring.
- Erase asks once in a sheet: title "Erase this save?", body "Every voice, figure, chord and overtone will be gone. This cannot be undone.", buttons "Keep it" and "Erase" (danger fill). After: "Save erased." and the intro.

### 5.13 Sheets (offline report, ring-out confirm, erase confirm)
- Rise from the bottom of the score column (desktop) or the screen (phone); radius 22 on the top corners; `--room-raised`; grabber 36 x 4; height = content. A scrim (room at 62 %) covers the score column only. Escape or drag down closes; focus is trapped and returns to the opener.
- Offline report: kicker "6h 12m away" (sans 14 muted), title "The plate kept ringing" (serif 24), the gain "+1.42B" (sans 300, 60 px, lamp), body "resonance, gathered at half strength while you were gone. The plate stops counting after 8 hours.", a true fact in serif italic, one button "Back to the plate" (lamp fill, room-coloured text).
- Ring-out confirm: title "Let it ring out?", body, a three-row ledger (You gain / You keep / You lose), a fact, buttons "Not yet" (quiet outline) and "Let it ring out" (bronze fill).

### 5.14 Buttons
| Kind | Look | Used for |
|---|---|---|
| Lamp fill | lamp bg, room text, 48 px, radius 10 | the one primary action of a sheet |
| Bronze fill | bronze bg, `#1D140A` text | confirming a ring-out |
| Bronze outline | 1 px bronze 70 %, bronze text | ring-out entry |
| Quiet outline | 1 px hairline, ink text | secondary actions |
| Danger outline | 1 px danger 60 %, danger text | erase |
| Text | muted, 540 | Settings, Done |
No arrows on buttons. Labels are the verb of what happens.

---

## 6. Motion

### 6.1 Springs

Mass 1. `k = (2π / response)²`, `c = 4π × dampingFraction / response`. Tokens: `--spring-*-k`, `--spring-*-c`; CSS-only fallbacks `--ease-*` (a `linear()` sampling of the same spring) with `--dur-*`.

| Interaction | response | damping fraction | k | c | Property and range |
|---|---|---|---|---|---|
| Press (rows, buttons) | 0.16 s | 0.86 | 1542 | 67.5 | scale 1 → 0.97 (rows 0.985) and back |
| Segmented pill, switch thumb | 0.32 | 0.82 | 385.5 | 32.2 | translateX |
| Sheet open | 0.42 | 0.88 | 223.8 | 26.3 | translateY 100 % → 0, carries drag velocity |
| Sheet close | 0.36 | 1.0 | 304.6 | 34.9 | translateY → 100 %, no bounce |
| Number roll | 0.38 | 1.0 | 273.4 | 33.1 | displayed value → true value; critically damped, never overshoots a real number |
| New voice row reveal | 0.60 | 0.80 | 109.7 | 16.8 | row height 0 → 60, rows below are pushed |
| Mode caption change | 0.50 | 0.90 | 157.9 | 22.6 | old label out (opacity, 6 px up), new in |
| Fret snap (tuning) | 0.26 | 0.62 | 584 | 30 | dot x → fret x, one visible overshoot |
| Phone plate dock | 0.45 | 0.86 | 195 | 24 | scale and translate of the plate |
| Overtone rung bought | 0.60 | 0.80 | 109.7 | 16.8 | loop amplitude 0 → 1 |

Non-spring decays (exponential, physical): bow release `τ = 900 ms`; ring-out `τ = 1800 ms`; room glow follows bow amplitude with the same τ.

### 6.2 Interruptible, always
- Every spring is a small integrator (x, v) stepped at a fixed 1/120 s inside rAF. Retargeting changes the target only; position and velocity carry on. A press released halfway springs back from where it is.
- Sheets follow the finger 1:1 while dragged; on release, project the velocity (`x + v × 0.998 / (1 − 0.998) / 1000`) to choose open or closed, then spring with the release velocity.
- Tabs can be switched during a pill animation; the pill retargets.
- Panel content changes are a 120 ms opacity crossfade, no slide (the pill already shows where you went).

### 6.3 The orchestrated moments (motion answers the player)

There are four. Everything else in the UI is still.

1. **Mode change** (press "Find mode"). 0 ms: press spring, cue `mode`, cost rolls down. 0-2400 ms: `plate.setFigure(next, { ms: 2400 })`, the sand lifts off the old lines and migrates; room glow rises to energy 1 and decays (τ 900). 300 ms: caption label changes with the mode spring. 600 ms: the button's thumbnail crossfades to the following figure; "Figures" tab gets its dot. One moment, one place: the plate.
2. **A voice is heard for the first time.** The row opens with the reveal spring and pushes the rows below; `kick(0.3)`; cue `unlock`. The lamp dot and lamp name stay until the first purchase.
3. **Let it ring out** (prestige ceremony, about 10 s, skippable after 1.2 s by tap or Space):
   - 0.0 s: sheet closes. Score column text fades to ink-3 (400 ms); controls disabled.
   - 0.0-6.0 s: audio rings out (highest voices fade first, the hum last); `setDrive` decays with τ 1800 ms. The sand stays in its figure: nothing moves, because nothing is vibrating.
   - 3.0-4.5 s: the room darkens 12 % toward black.
   - 6.0-7.2 s: silence. A real rest; nothing moves.
   - 7.2 s: in the readout's place, "+14 overtones" rolls up in bronze (number spring).
   - 8.0-10.4 s: the plate is swept back to its first figure (`setFigure`, sand migrates), `kick(0.2)`, the room light returns; the voice list collapses to the tuning fork (rows close bottom to top, 30 ms apart, close spring).
4. **The first sound** (finale). Timeline in 13.6. The movement tokens crossfade to `finale` over 8 s while the sphere's sand settles into its last figure.

### 6.4 Reduced motion

Triggered by `prefers-reduced-motion: reduce` or the setting "Reduce motion: On".

| Normal | Reduced |
|---|---|
| Press scale | none (colour change only) |
| Pill, switch | 120 ms ease-out |
| Sheets | 160 ms opacity, no travel |
| Number roll | values jump |
| Row reveal | row appears, 160 ms opacity |
| Sand migration on mode change | 400 ms crossfade between the two settled figures |
| Fret snap | 100 ms, no overshoot |
| Phone plate dock | dock snaps, no scale animation |
| Ring-out ceremony | audio still rings out (sound is content); visuals: 400 ms crossfade to the reset state; the rest of silence is kept |
| Room glow when bowing | held constant |
| Plate idle shimmer | off; sand still settles |

The tokens file already swaps the `--ease-*`/`--dur-*` values under the media query; JS springs must read the same preference.

---

## 7. Numbers

### 7.1 Resonance and costs

Two formats. **Long** for the readout (it should feel alive), **short** everywhere else.

| Value | Long (readout) | Short (rows, captions, sheets) |
|---|---|---|
| 0 | 0 | 0 |
| 7.42 | 7 | 7.4 |
| 1,234 | 1,234 | 1,234 |
| 12,345 | 12,345 | 12.3K |
| 1,248,906 | 1,248,906 | 1.25M |
| 999,999,999 | 999,999,999 | 1.00B |
| 4.206 × 10⁹ | 4.206B | 4.21B |
| 7.5 × 10¹² | 7.500T | 7.50T |
| 1.2345 × 10¹⁵ | 1.235 × 10¹⁵ | 1.23 × 10¹⁵ |
| 3.3 × 10²¹ | 3.300 × 10²¹ | 3.30 × 10²¹ |

Rules:
- Below 10: one decimal in short format when not a whole number; the readout shows whole units only.
- 10,000 and up (short) / 1,000,000,000 and up (long): fixed significant figures, **3 short, 4 long, trailing zeros kept** (1.50M, not 1.5M) so the width does not change while counting.
- Suffixes: K, M, B, T. From 10¹⁵ on: scientific, `m.mm × 10ⁿ` with a real superscript. No Qa, Qi, Sx: they mean nothing to most players, and the sky movement already speaks in powers of ten (Perseus is 10⁻¹⁵ Hz).
- Grouping: comma, en-US. Decimal: point.
- Rate: "+38.6K per second" in the readout and sheets; in row sub-lines "13.9K per second". Never "/s" in the UI.
- Counts (owned, overtones) are integers, grouped, never abbreviated below 10⁶.
- Multipliers: two decimals below 2 ("×1.25", "×1.06": chord bonuses differ in the second place), one decimal from 2 to 10 ("×2.4"), integer from 10 ("×20").
- Note for the UI builder: `src/game/format.ts` trims trailing zeros and uses Qa/Qi; the display layer should follow these rules instead (a small `formatDisplay` in `src/ui`).

### 7.2 Time

- Durations: "45s", "1m 14s", "6h 12m", "2d 3h" (no space between number and unit, one space between parts). Time to afford: "in 1m 14s". Over 1 day: "in over a day".
- Offline cap stated in hours: "8 hours".

### 7.3 Frequencies

SI with a space before the unit: "440 Hz", "16 Hz", "3.1 mHz", "1.2 × 10⁻¹⁵ Hz". Tuned frequency in a row = fundamental × ratio, rounded to 3 significant figures.

---

## 8. Copy voice

Sentence case. Plain verbs. The button says what happens; the result repeats the same word ("Let it ring out" → "Rang out. 14 overtones."). Flavour is one short, true, specific sentence, set in serif italic, never more than one per screen. No exclamation marks, no "Oops", no "Awesome". Errors say what happened and what to do.

Names: the currency is **resonance**. The prestige currency is **overtones**. Generators are **voices**. A purchase of a figure is **finding a mode**. Prestige is **letting it ring out**. The collection is **figures**. Use these words everywhere, never synonyms.

### 8.1 Sample copy, every screen

**Intro (first load, over a silent plate)**
- Title (serif 36): "Nodal"
- Line: "In 1787 Ernst Chladni drew a violin bow across a metal plate dusted with sand. The sand ran to the places that stayed still."
- Prompt under the plate: "Hold on the plate to bow it. Space works too."

**Main screen**
- Movement header: "I. The workshop" *moderato*
- Readout: "1,248,906" / *resonance* "+38.6K per second"
- List head: "6 of 15 voices heard"
- Rows (flavour shown only while new):
  - Tuning fork: "John Shore, a trumpeter, invented it in 1711."
  - Wine glass: "Franklin built an instrument from glasses in 1761."
  - Monochord: "Halve the string and it sounds an octave higher."
  - Singing bowl: "Two partials, slightly apart, beat against each other."
  - Organ pipe: "A 32-foot pipe sounds 16 Hz, more felt than heard."
  - Bronze bell: "Its hum sounds an octave below its strike."
  - Choir: "Many voices, never quite in tune, sound like one."
  - Cathedral nave: "A long nave keeps a note alive for seconds."
  - Whale song: "Blue whales call at 10 to 40 Hz, heard hundreds of kilometres away."
  - Thunderhead: "Thunder carries infrasound below hearing."
  - The Earth's hum: "The planet rings at a few millihertz, all the time."
  - The Sun: "Its surface rises and falls every five minutes."
  - Pulsar: "Some spin 700 times a second, each turn a tick."
  - Perseus B-flat: "A B-flat 57 octaves below middle C."
  - The first sound: "The sound of the young universe, still in the sky."
- Silhouette: "A sound near 220 Hz" / "Heard at 25.0M resonance"
- Locked movement: "II. The Earth" / "Five voices, from 40 Hz to a few millihertz."
- Caption: "Mode (3, 5)" / "Figure 5. Everything ×8"; "Harmonic seventh" / "4 : 5 : 6 : 7 Everything ×2.4"
- Mode button: "Find mode (3, 7)" "3.20M"
- Ring-out entry: "14 overtones are ready" / "Every voice falls silent. Figures, chords and overtones stay." [Let it ring out]
- Purchase announcement (screen reader): "Bought 1 wine glass. 32 owned."
- Deny (screen reader): "Not enough resonance. In 1m 14s."

**Tuning**
- "Harmonic seventh" / "Everything ×2.4. Found just now."
- "The chord repeats 110 times a second. Shorter repeats sound sweeter."
- Untuned: "Own a bell to tune it."
- Chord found (caption): "Harmonic seventh" in lamp; screen reader: "Found a chord: harmonic seventh. Everything times 2.4."
- Empty (one voice): "Tune a second voice against the fork to hear a chord."
- "Chords found 4 of 12"; unfound: "A chord of three voices"

**Overtones**
- "9 overtones" / "Each harmonic is yours for good. Letting the workshop ring out now adds 14."
- Rungs: "Second harmonic: Every voice twice as strong." "Third harmonic: Your bow draws three times as much." "Fifth harmonic: Tune to 5/4, 5/3 and 8/5." "Seventh harmonic: Tune to 7/4 and 7/6." Locked: "Needs the sixth." "Sounds only on Earth."
- Before the first ring-out: "Overtones come from letting the workshop ring out. The first one is a while away."

**Figures**
- "The square plate" / "5 of 20 figures drawn. Chladni published the first of these in 1787."
- "The circular plate" / "Bells and gongs are circular plates, curved."
- "The sphere" / "The Sun rings in millions of these patterns at once."

**Settings**
- "Sound", "Volume", "Reduce motion: System / On / Off"
- "Save" / "Saved on this device 12 seconds ago. A save code moves your progress to another browser." [Copy save code] [Paste a save code]
- After copy: "Save code copied." After paste: "Save loaded. Welcome back." Bad code: "That code is not a Nodal save. Copy it again from Settings and paste the whole thing."
- "Start over" / "Erases every voice, figure, chord and overtone. This cannot be undone." [Erase this save]
- Colophon: "Nodal. Sand on the still lines, since 1787."

**Ring-out confirm**
- "Let it ring out?" / "Every voice falls silent and the sand comes to rest. The workshop starts again from one tuning fork."
- You gain "+14 overtones"; You keep "5 figures, 4 chords, 7 harmonics"; You lose "1.25M resonance, 118 voices, mode (3, 5)"
- Fact: "A large bell can hum for minutes after the strike. The hum is the last partial to fade."
- [Not yet] [Let it ring out]
- After: "Rang out. 14 overtones."

**Offline**
- "6h 12m away" / "The plate kept ringing" / "+1.42B" / "resonance, gathered at half strength while you were gone. The plate stops counting after 8 hours."
- Fact: "A struck tuning fork can ring for over a minute. Your workshop managed six hours."
- [Back to the plate]
- Under 1 minute away: no sheet.

**Movement transitions**
- II: "II. The Earth" *adagio* / "The plate is now a disc, like a bell seen from below. The voices are the size of rooms, oceans and storms."
- III: "III. The sky" *grave* / "The plate becomes a sphere. The Sun's surface rings like this, every five minutes."

**Finale (13.6)**
- "The first sound" *senza misura*
- "380,000 years after the beginning, the universe cooled to 3000 kelvin, about the colour of a lamp. The sound stopped moving and stayed where it was."
- "It is still in the sky: a faint ring about 490 million light-years across."
- [Keep listening] (free play continues)

**Errors**
- Audio blocked: "Sound is off until you tap or press a key." (shown once, muted, under the plate)
- WebGL missing: "This browser cannot draw the plate. Nodal needs WebGL 2; recent Chrome, Edge, Firefox and Safari have it."
- Save failed: "Could not save on this device. Copy a save code from Settings to keep your progress."

---

## 9. Iconography

Mostly none. Words are clearer than pictograms for "Settings", "Done", "Max", and the desktop tabs are words.

A set of four drawn icons exists only for the phone tab bar, where an icon helps the thumb. Each is drawn from the game's own pictures, at 24 px on a 24 grid, 1.4 px stroke, round caps and joins, no fill, `currentColor` (selected = lamp):

| Tab | Drawing |
|---|---|
| Voices | a tuning fork: two tines joined in a U, one stem |
| Tuning | the Lissajous figure of a fifth (3 : 2), the shape two tuning forks at 3 : 2 trace with a mirror |
| Overtones | a string vibrating in its 3rd harmonic: three loops |
| Figures | a square with both diagonals and a circle, the simplest Chladni figure |

Plus one mark: the **node dot**, a 5-6 px lamp circle meaning "new here". That is the entire icon vocabulary. No emoji, no lock icons (locked things are in shade and say why), no arrows.

---

## 10. Rejected directions (the review step, made visible)

The first ideas that arrived, why each was a default, and what replaced it.

1. **Cream paper, engraved Victorian serif, terracotta accent: "a page from Rayleigh's *Theory of Sound*."** The brief names it as the obvious move, and it is the most common generated look of 2025-26. It also fights the plate: pale sand on a dark plate needs darkness around it to glow; on cream the sand would turn grey by contrast. **Instead:** a dark room lit by one lamp, and a 1918 book face used only for musical typesetting.
2. **Near-black with a glowing cyan accent, particle sand, Space Grotesk: "audio visualiser."** The generic look of anything about sound. Neon says synthesizer, not bronze and sand. **Instead:** colour comes from physical light sources at real colour temperatures; the only glow in the product is the room answering your bow.
3. **Oscilloscope phosphor green on black, monospace numbers.** Black + acid green and mono data labels are both on the banned list, and phosphor is the wrong century and the wrong physics (electrons, not sand). **Instead:** tabular figures in a humanist sans; waveforms drawn in sand colour.
4. **Brass skeuomorphism: rivets, gradients, engraved plaques.** Decoration for its own sake; ages badly; competes with the plate for "most physical thing on screen". **Instead:** brass survives only as two flat colours (bronze for overtones, the centre nut on the plate).
5. **Dark wood and gold "occult science" (the Cultist Simulator look).** Dark academia is a mood board, not a design. **Instead:** warm graphite, not brown; bronze reserved for one meaning.
6. **Frosted glass panels floating over a full-bleed plate.** Glassmorphism, and it covers the hero. **Instead:** the plate is never covered; the only blur is the phone tab bar.
7. **Spectrogram colour maps (magma, viridis).** A data-viz default with no relation to sand or light. **Instead:** each movement gets one light, from physics.
8. **Score skeuomorphism: staff lines behind everything, clefs as icons.** Tried in my head and once in the mock: an orchestral bracket grouping the voices read as a scrollbar in the first screenshot, so it was removed. **Instead:** the score survives as conventions that carry data: tempo words, dynamics as share of the hum, fractions as tuning.
9. **Big number + small label + gradient accent hero.** The number is big because in an incremental game it is the score, but it is not the hero; the plate is. No gradient anywhere except the faint room light, which is driven by the bow.
10. **Fonts I reached for first:** EB Garamond and Cormorant (the default "classy serif"; Cormorant also has no real fractions), Newsreader (no diagonal fractions), Schibsted Grotesk (tabular punctuation broke the readout), Space Grotesk, Inter, DM Sans (banned or ubiquitous). Eleven serifs and six sans were set side by side on the room colour with real content (readout, costs, 3/2, 4 : 5 : 6 : 7, *pp mf ff*) before choosing.
11. **A red "can't afford" state and a green "can afford" state.** The traffic-light default; also colour-only. **Instead:** lit and in shade.
12. **"NEW" badges and ALL-CAPS section labels.** Template chrome. **Instead:** a lamp-coloured dot and the name lit for a while.

---

## 11. Notes for the UI builder

- Import order in `main.ts`: `import './ui/fonts'; import './ui/tokens.css';` then the app. Set `document.documentElement.dataset.movement` from game state ('1' | '2' | '3' | 'finale').
- Use semantic tokens (`--c-*`) in components; raw palette tokens only in the plate bridge. Pass the plate the preset for the movement (`PLATE_PALETTES.workshop` etc. already mirror section 2.4); when the movement changes call `plate.setPalette(next, { ms: 2400 })` at the same moment the CSS crossfade starts.
- The mock (`docs/mock/index.html`) is a working reference for structure and CSS: `?tab=voices|tuning|overtones|figures|settings` and `&sheet=offline|ringout`. Its CSS uses relative colour syntax (`rgb(from var(--lamp) r g b / 0.16)`), fine for current Chrome, Edge, Safari and Firefox.
- Springs: write one tiny `spring(k, c)` integrator in `src/ui` and read k and c from the tokens; use the `--ease-*` linear() curves only for pure CSS transitions (press, pill, switch).
- Everything reachable by Tab in reading order: movement header (Settings), tabs, buy amount, rows, ring-out, then the plate caption (mode button). The plate canvas itself is focusable (`role="button"`, "Bow the plate. Hold Space.").
- Phone: the plate dock (4.4) is the one piece of layout engineering that matters; do it with a transform on the canvas wrapper, not by resizing the WebGL canvas every frame.
- Do not add a shadow, gradient, blur or radius value that is not in the tokens.

## 12. Open questions and known weaknesses

- The sphere in `light.html` reads too much like a wireframe globe; the plate engineer should prefer tesseral modes with fewer, curvier lines and stronger limb darkening.
- Brygada 1918's diagonal fractions are small at 15 px on non-retina screens; if they blur in the real build, set the fret-scale labels at 16 px.
- Sofia Sans at weight 300 on low-DPI Windows renders slightly thin at 42 px (phone readout size); 320 is an acceptable fallback if it looks weak on device.
- The dynamics thresholds (section 5.7) assume no voice is ever below 0.1 % of the hum in a way that matters; if late game produces many *pp* voices, consider hiding dynamics below *p*.

---

## 13. Mechanics of the later movements

Addendum written against `docs/GAME.md` and `docs/ENGINE_API.md`. Where an earlier section disagrees with this one, this one wins (5.9 and 5.10 are partly superseded and say so). Mock states: `docs/mock/index.html?movement=2&tab=stations` and `?movement=3&tab=depth` (any tab works with any movement); shots in `shots/art/m2-stations*.png` and `m3-depth*.png`.

### 13.1 The overtone ladder, with branches

The real tree (`upgradesView`) is a spine of 15 harmonics (h2 to h16, `branch: 0`) with at most two nodes hanging off each rung: `branch: +1` are **hands** (things that play for you: bow arms, autobuyers, the Tuning hand, the Observatory) and `branch: −1` are **craft** (things that make you better: Rosin, Sympathetic strings, Koenig's workshop, Rich overtones, Seismic array, Another station, Sound archive, The listening Earth, Long sustain, Helioseismology). Every rung has at most one of each, so one rung = one horizontal **band**.

```
Score column, 524 px (desktop)
+--------------------------------------------------------------------------------+
| 9 overtones                                       +14 if you let it ring out   |  sticky header
| Each harmonic is yours for good.                                               |  64 px
|                                        Hands               Craft               |  12 px sans, muted
|- - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - |
| Four more harmonics, and what hangs from them, open on Earth.                  |  hidden summary, ink-3
|  ┊  7  ∞∞∞∞∞∞∞  Seventh harmonic      (hidden: Field crew) (hidden: array)     |  open band 52 px
|  ┊              100 overtones                                                  |
|  ┊  6  ∞∞∞∞∞∞   Sixth harmonic        Steadier arm         Rich overtones      |
|  ┊              Yours                 80 overtones         80 overtones        |
|  ┊  5  ∞∞∞∞∞    Fifth harmonic        Tuning hand          Koenig's workshop   |
|  ┊              Yours                 (o) On               Yours               |
|  ┊  4  ∞∞∞∞     Fourth harmonic   Yours   Mode finder (o)   Sympathetic strings |  owned band, 32 px
|  ┊  3  ∞∞∞      Third harmonic    Yours   Workshop hands (o)  Rosin            |
|  ┊  2  ∞∞       Second harmonic   Yours   Bow arm             –                |
|- - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - |
| Seventh harmonic                    Harmonic 7      [ Buy for 100 overtones ]  |  sticky inspector
| Tune to 7/4, 7/6, 7/5 and 8/7. Production ×1.5.                                |  112 px
| Needs the sixth harmonic. You have it.                                         |
+--------------------------------------------------------------------------------+
  ┊ = the pitch axis: ticks at log2(n), joined to each band by a thin curve (5.10)
```

**Grid of a band:** pitch axis 36 px | n (sans 12, muted, 16 px) | the string's nth mode, n loops (44 × 16) | spine name + state (minmax 150 px) | hands column (1fr) | craft column (1fr). Gaps 10 px. Column headers "Hands" and "Craft" (sans 12, muted, sentence case) sit once, in the sticky header, over their columns. They carry information (what kind of node lives there), so they stay.

**A node is text, not a box.** Two lines: name (serif 15 for the spine, serif 14 for leaves, ellipsis if needed) and a state line (sans 12.5). No borders, no cards. Leaves sit on the same baseline as their rung; the shared row says "this hangs from that harmonic" without connector lines. The one exception is the arm chain: arm1 → arm2 → arm3 sit in the hands column on h2, h6 and h10, and a 1 px hairline runs down the column between them, because each needs the one before.

**Statuses** (same rules for spine and leaves):

| Status (`status`, `affordable`) | Name | State line | Loops (spine) |
|---|---|---|---|
| owned | ink | "Yours" (muted) | sand |
| owned automation (has an `AutoKey`) | ink | mini switch 28 × 16 + "On" / "Off" (muted) | sand |
| available, affordable | ink | "40 overtones" in bronze | bronze |
| available, not affordable | ink | "40 overtones" in muted | ink-3 |
| locked (requirements) | ink-3 | the reason, ink-3: "Needs the sixth harmonic", "Needs Steadier arm" | ink-3 |
| hidden (later movement) | not drawn | | |
| selected (in the inspector) | + `--lamp-glow` fill behind the node's text block, radius 8 | | |

Hidden nodes leave their slot empty. Hidden spine rungs are not drawn at all: one ink-3 line at the top of the ladder replaces them, per movement: "Four more harmonics, and what hangs from them, open on Earth." / "Five more open in the sky." After the ending every node is visible (`state.ended`).

**Bands collapse when done.** A band whose visible nodes are all owned drops to one 32 px line: n, loops in sand, the spine name, "Yours", then each leaf's name inline in its column (with its switch, if it is automation). Open bands are 52 px. Late in Movement III that keeps about 8 collapsed and 7 open bands, roughly 620 px.

**Scrolling.** Header (64) and inspector (112) are sticky; the bands scroll between them (on desktop at 900 px that window is about 380 px, 7-11 bands). A 16 px fade (`mask-image`) at the top and bottom edges of the scroll window shows there is more. On opening the tab, scroll so the **frontier** (the lowest band with an unowned visible node) sits a third of the way up from the bottom; nothing auto-scrolls after that. Movement I fits without scrolling (6 bands, about 300 px).

**The inspector** is where buying happens. A permanent purchase is two deliberate steps: point at a node, then press its button.
- Contents: name (serif 18) and its kind on the right (sans 13 muted: "Harmonic 7", "Hands", "Craft"); the engine's `text` (sans 14 ink, max 2 lines); the requirement line (muted): "Needs the sixth harmonic. You have it." or "Opens on Earth.".
- Action on the right: "Buy for 100 overtones" (bronze fill) when affordable; when not, no button, a muted line "91 more overtones"; when owned, "Yours"; when owned automation, a full switch (50 × 30) labelled with what it does: "Buying workshop voices", "Finding modes", "Tuning", "Buying Earth voices", "Buying sky voices", "Placing stations".
- Selection: on opening, the cheapest affordable node, else the next spine rung. Desktop hover previews a node in the inspector; leaving returns to the selected one; click selects. Phone: tap selects.
- After buying: the node's loops (spine) or name (leaf) animate as in 5.10 (reveal spring, cue `chord` transposed to that harmonic, `upgradeBought`), the inspector moves on to the next affordable node after 600 ms, and the header count rolls down (number spring).
- Keyboard: the ladder is a grid. Up and Down move between bands, Left and Right move spine → hands → craft. Enter selects and moves focus to the inspector's button. Space on a focused automation node toggles it.

**Automation switches** (`setAuto`): Workshop hands → `workshop`, Field crew → `earth`, Observatory → `sky`, Mode finder → `modes`, Tuning hand → `tune`, Seismic array → `array`. The bow arms have no switch (the bow arm is always on; 13.7 shows it). Switches appear in three places, all bound to the same state: the leaf (mini), the inspector (full), and where the work happens: the voice list head ("Workshop hands" mini switch beside the buy amount when owned), the mode button caption ("Mode finder on"), the Tuning panel (13.2), the Stations tab (13.3).

**"Tune for me"** (`applyAutoTune`) does not live in the tree. It lives in the Tuning panel, beside the chord (13.2), because that is where you see what it did.

**Phone (390):** the band becomes a short stack: the spine row full width (n, loops, name, state), then its leaves as indented rows (24 px indent, 40 px tall, name left, state right). No hands/craft columns: the kind shows in the inspector. Collapsed bands are one 32 px row. The inspector is sticky above the tab bar (96 px). Same selection model.

**Motion:** band collapse uses the close spring on height (after the last node in it is bought, 800 ms later, so the purchase is seen first). Selection fill moves with the pill spring. Reduced motion: no collapse animation, instant selection.

### 13.2 Tuning, final

The palette (`palette(state)`) grows from 3 frets to 27 (1/1 and 2/1 included): 3-limit first, then 5, 7, 9, 11, 13 and 15 as the odd harmonics are bought. At 350 px of string, 1200 cents is 0.29 px a cent, and some neighbours are very close: 7/5 and 45/32 are 7.7 cents apart (2 px), 11/9 and 16/13 12 cents, 16/9 and 9/5 21 cents. The scale cannot label all of them and a finger cannot hit 2 px. Four decisions keep it a playable instrument.

1. **Fret length = simplicity.** Every fret is drawn at its true pitch, because the spacing is what you are learning. Its length follows the largest prime in the ratio, like the graduations on a ruler: 2 and 3 (1/1, 2/1, 3/2, 4/3, 9/8, 16/9) 12 px; 5 9 px; 7 7 px; 11 and 13 5 px. On each string the frets are 1 px ink-3. The ones in the current chord are 1.5 px ink. A muted line under the scale says it once: "Longer frets are simpler ratios."
2. **The shared scale labels only what matters.** It labels the 3-limit landmarks (1/1, 4/3, 3/2, 2/1) and every ratio sounding in the current chord. These are staggered on two lines, the same as now. A landmark that would collide with a sounding ratio gives way. Unlabelled frets show their fraction on hover (desktop) or while a dot is on them. The endgame chord (1/1, 9/8, 5/4, 11/8, 3/2, 13/8, 7/4, 15/8, 2/1) has a smallest gap of 128 cents, about 37 px, so it always fits.
3. **A reading while you tune.** While a dot is being dragged or a string has keyboard focus, the chosen fraction at the right of the row becomes a three-step reading: the frets below and above, in ink-3 serif 15, on either side of the current one in lamp serif 20, with its name under the row in serif italic 13 ("septimal tritone"). That way you always know which of two near frets you are on.
4. **Fine drag.** On the string the dot follows the finger 1:1 and snaps to the nearest fret. Moving the finger away from the string, up or down, slows it, as in a scrub control: half speed at 24 px away, a quarter at 48 px. A 1 px lamp thread joins the dot to the finger so the gearing is visible. Keyboard Left and Right still step fret by fret, so close frets are never out of reach.

**Many voices.** By Movement III up to 15 voices can be tuned. Strings drop to 32 px when there are more than 8. They are grouped by movement (I, II, III in roman, sans 12 muted, with no extra rule). The panel scrolls below a **sticky chord block**, so the chord and its multiplier stay in view while you tune the lower strings. Voices you do not own are not listed.

**The Tuning hand (`autoTune`), in the chord block's top right corner:**
- If you do not own it, nothing shows.
- If you own it and it is off, there is a quiet outline button "Tune for me" (`applyAutoTune`, one pass) and a mini switch "Tuning hand" (`setAuto('tune')`).
- If you own it and it is on, the switch reads "Tuning hand on", the button is hidden (the hand already retunes every pass), and when it moves a dot that dot glides with the snap spring.
- When you retune by hand, the engine switches the hand off. One muted line then appears under the chord: "The Tuning hand stopped so your tuning stays." with a text button "Turn it back on". It goes away the next time you leave the tab.

**The 20 named chords** (`chordView(state).chords`), under the strings, headed "Chords" (serif 18) and "7 of 20 found" (sans 14 muted). The list is one column at full width, because the hints need the width. Rows are 34 px, in the engine's order (simplest first), so every chord keeps its place as the list fills in.

Row grid: a 10 px mark | name or hint (1fr) | the ratio "4 : 5 : 6" (serif 14, 92 px) | the bonus (sans 13 tabular, 64 px, right).

| State | Mark | Text | Ratio | Bonus |
|---|---|---|---|---|
| held (sounding now) | 6 px lamp dot | name, serif 15, lamp | lamp | "×1.25 · ×1.06" lamp (found · while held) |
| found | none | name, serif 15, ink | muted | "×1.25" muted |
| found and `isNew` | 6 px lamp dot until the tab has been open 2 s (`markSeen`) | name in lamp for those 2 s, then ink | muted | muted |
| formable, not found | 6 px ring, ink-3 | the **hint**, serif italic 14, ink-2 ("Harmonics four, five and six.") | "? : ? : ?" in ink-3, one ? per note | "×1.25" ink-3 |
| not formable | not listed | | | |

- Chords that are not formable collapse into one ink-3 line at the end of the list: "13 more chords need notes you have not unlocked." When an unlock makes one formable, its row opens in place with the reveal spring.
- The name stays hidden until the chord is found. The hint says what to build. Finding it is the reward, and the name turning up in lamp is the announcement. There is no toast, as in 5.1: the chord block names it, and this row goes from hint to name.
- "The harmonic series" is the last row and sits under a hairline. It is the ending's chord, so its hint row also says "The last chord. Play it over the first sound." in muted.

### 13.3 Listening stations (Movement II)

**On the plate.** Station markers are the one thing allowed over the plate. They are drawn in a DOM or SVG layer above the canvas and placed with `plate.plateToClient`, so they stay sharp and the plate shader stays clean.

```
  marker, 1x                         while dragging (lifted)
     .--.                                .----.      92 %
    ( .  )  1                           (  .   )     hears nearly everything
     '--'                                '----'
  ring 14 px, 1.25 px stroke,         ring 18 px, shadow, the quality in sans 540 13
  centre dot 2 px, number sans 11       beside it; antinode spots glow beneath (below)
  at 4 px up-right
```

- **Ring.** The ring is the progress: an arc fills clockwise from 12 o'clock in lamp (1.5 px). The unfilled part is ink at 30 %. Inside the ring, a room-coloured fill at 42 %, so a marker sitting in sand still reads as a ring.
- **Two states only.** A station hearing well (quality ≥ 0.5) has its centre dot in lamp. A station near a nodal line has an ink-3 centre dot and an ink-3 arc. Below that the plate does the talking: after a mode change the sand piles onto stations that now sit on a line, and you can see the problem without any UI.
- **Capture.** On a capture the ring sends out one expanding ring (14 → 44 px, fading, reveal spring), the arc empties, and it starts again.
- **Hit area.** 44 px. Pressing on a marker drags it. Pressing anywhere else on the plate bows, as before. The cursor is `grab` over markers. Markers never block the bow: the hit area is the marker's circle only.

**Drag to place.**
- Pick up: the marker lifts to 18 px (snap spring) and gets a soft shadow.
- Live reading: beside the marker, on a small chip (room at 80 %, radius 6, padding 5/8, so sand never cuts through the text), the live `stationQualityAt` as a percentage (sans 540 13, lamp at ≥ 50 %, ink-2 below) and a muted word: "hears nearly everything" (≥ 85 %), "hears well" (≥ 50 %), "hears a little" (≥ 25 %), "on a still line" (below 25 %). The reading flips to the marker's left near the right rim.
- Spots: the hint spots appear (`stationsView.spots`): soft lamp discs, 28 px, radial `--lamp-glow` at 60 % fading to 0. They are drawn only while dragging, and for 3 s after a mode change if any station dropped below 50 %. The plate stays clean the rest of the time.
- Snap: within 16 px of a spot, the marker snaps onto it with the snap spring (one overshoot) and the reading shows the spot's quality.
- Release: `placeStation(i, x, y)` from `plate.clientToPlate`. Positions outside the disc clamp to the rim (the engine clamps at r 0.98), so the marker slides along the edge and is never lost.
- Keyboard: markers are focusable buttons ("Station 1, hears 92 %"). Arrow keys move 0.02 plate units, Shift+Arrow 0.1. Enter moves the station to the brightest free spot. The live reading shows while focused.
- Reduced motion: no lift scale, no capture ring. The arc still fills.

**The Stations tab.** In Movement II it sits second: Voices, Stations, Tuning, Overtones, Figures.

```
34 recordings                                              Everything ×5.4
A fourth station hangs from the eighth harmonic.                              header, sticky

Station 1   (o)        Whale song  v            hears 92 %           in 1m 14s
            ───────────────────────────────────────────────── (progress, lamp 2 px)
Station 2   (o)        Whale song  v            hears 31 %          in 9m 40s
            Move to the brightest free spot                               (text button, shown under 50 %)
Station 3   (o)        Evensong  v              hears 88 %              in 22s

What the Earth is saying                                                       serif 18
  Evensong            heard 9 times     the choir ×3.3          +2 each
  Impulse response    heard twice       the nave ×1.50           +4 each
  Whale song          heard once        the whale ×1.25          +8 each
                      Last: a blue whale, 17 Hz                  (serif italic, muted)
  Infrasound          Record whale song first.                                  ink-3
  The hum             Record infrasound first.                                  ink-3
```

- **Header.** "34 recordings" (sans 540, 24 px, ink, tabular) with "Everything ×5.4" right-aligned (sans 15, muted: `recordingMult`). Under it, the next station: "The third station arrives at 30 recordings." (`nextStationAt`). When the recording milestones are spent but Another station is not owned, it says "A fourth station hangs from the eighth harmonic." At capacity it says "Four stations, all the Earth allows."
- **Station rows.** 56 px each.
  - Left to right: "Station 1" (serif 16); the marker glyph at 1x, drawn exactly as on the plate (it is the legend); the target chooser; quality "hears 92 %" (sans 13, lamp or ink-2 as on the plate); ETA "in 1m 14s" (sans 14 tabular, right).
  - Progress is a 2 px lamp line on the row's bottom hairline, the same device as the mode button. It starts under the target chooser, not at the row's left edge: starting under "Station 1" made it read as a selected-tab underline.
  - Under 50 % a text button "Move to the brightest free spot" appears (it calls `placeStation` at the first spot not already taken).
  - Hovering a row brightens its marker on the plate to 18 px, and the reverse, so the eye links them.
- **Target chooser.** The current phenomenon's name (serif 15) with a 6 px drawn caret, which is a stroke and not a glyph. It opens a small menu (`--room-raised`, radius 10, one row per *available* phenomenon, 40 px rows).
  - Each row shows the name, "60 s at full hearing", and a lamp dot on any not yet heard.
  - Choosing one calls `setStationTarget`. Progress resets, as the engine says. If progress is above 10 % the menu row says so first: "Starts over (34 % done)."
- **The chain**, "What the Earth is saying".
  - Five rows in order, 40 px: name (serif 15); "heard 9 times" (sans 13 muted); the voice it feeds and its boost ("the choir ×3.3", from `boost`); "+2 each" (reward, muted).
  - A phenomenon that has been heard shows its last capture detail under the name, in serif italic 13 muted: "Last: a blue whale, 17 Hz".
  - A phenomenon that is available but not yet heard shows its flavour, shortened, in the detail line (what you are listening for), "not yet heard", and "reveals the thunderhead" in muted.
  - A phenomenon that is not yet available shows only its name in ink-3 and why: "Record whale song first."
  - The flavour line shows on hover or tap, in place of the detail line.
- **The array** (Seismic array, `setAuto('array')`).
  - The header gains a mini switch: "Seismic array: the stations follow the antinodes."
  - When it is on, markers on the plate lose their grab cursor and, after each mode change, glide to their new spots with the mode spring 1.2 s after the figure call, once the sand has visibly moved.
  - The "Move to …" buttons disappear.
  - Dragging a marker is still allowed. It turns the array off first (`setAuto('array', false)`, then `placeStation`), and the header shows "The array stopped so your placement stays." with a "Turn it back on" button. This is the Tuning hand's rule, kept identical on purpose.
  - The ETA column gets faster on its own (×1.5). There is no extra badge.
- **Movement III.** Stations need no placing. Markers leave the plate (the sphere has no nodal lines under them), the Stations tab disappears, and one quiet line at the foot of the Depth tab keeps the count: "Four stations still listen: 212 recordings, everything ×20."

**A first capture** (`stationCapture` with `firstTime`) is announced where the plate's state is always named: in the **plate caption**, not a toast.
- The caption's left block (mode and chord) is replaced for 6 s by "Recorded: a blue whale, 17 Hz" (serif italic 17, lamp) and "Whale song is now a voice." (sans 14 muted). Then it crossfades back (`--dur-reveal`).
- The capturing marker sends out its ring, cue `unlock`.
- The new voice row opens as in 6.3 moment 2.
- Later captures make no sound beyond the marker ring, apart from a `buy`-volume tick when the tab is open.
- If several firsts land together (offline), the caption shows the newest and the offline sheet lists all of them.

### 13.4 Descent (Movement III)

**The Depth tab.** In Movement III it sits second: Voices, Depth, Tuning, Overtones, Figures.

```
41 octaves below middle C                                                  48 px sans 300 + serif italic 21
1.19 × 10⁻¹⁰ Hz  ·  one cycle every 266 years                              sans 16, muted

 0  ┬  middle C            261.63 Hz        (ink-3 when passed, ink otherwise)
    │
 16 ┼─ the Sun             4.0 mHz           every 4 minutes
    │
 38 ┼─ a pulsar            9.5 × 10⁻¹⁰ Hz    every 33 years
 41 ●  you                                     (lamp dot 8 px, "41" in lamp to the left)
 43 ┊  a descent now reaches 43               (bronze dashed segment from 41 to 43)
    │
 57 ┼─ Perseus             1.8 × 10⁻¹⁵ Hz    every 17 million years
    ╧  the first sound     needs Perseus, 1/1 and the harmonic series above it

Next octave: 1.76 × 10³⁶ in one run  ─────────────────────────────────  46 %   (lamp 2 px)
+1,840 overtones and 2 octaves                              [ Descend 2 octaves ]
Four stations still listen: 212 recordings, everything ×20.
```

- **The sounding line.** A vertical scale 0 → 60 octaves (it grows past 60 in free play) at 4.6 px an octave, about 280 px tall, so the whole tab fits the column at 900 px without scrolling.
  - It is a 1 px hairline with small ticks every 4 octaves.
  - Landmarks have 12 px ticks and a label row to the right: name (serif 16), frequency (sans 14), and period (sans 13 muted). The period is the human handle: "every 33 years" says more than the hertz.
  - Passed landmarks are ink, unreached ones ink-3. The landmark whose voice is revealed has a 5 px lamp dot.
  - The player's depth is an 8 px lamp dot on the line with the number in lamp (sans 540 15) to its left.
  - `reachable` beyond the current depth is a bronze dashed segment. It is bronze because a descent pays overtones, and descending is the purchase.
  - The line runs downward because the music goes down. Vertical also matches the overtone ladder's pitch axis, so the two scales of the game read the same way.
- **Frequencies.**
  - From 1 Hz up: "261.63 Hz", "32.7 Hz".
  - From 1 mHz to 1 Hz: "4.0 mHz" (SI, with a space).
  - Below 1 mHz: `m.mm × 10<sup>−n</sup> Hz`, with a true minus (U+2212) inside a real `<sup>` (0.58em, `vertical-align: 0.72em`, `line-height: 0`, the mock's rule, so it never moves the line). Unicode superscript digits are never used: they render unevenly in both fonts.
  - Periods are "every 4 minutes / 33 years / 266 years / 17 million years", rounded to 2 significant figures, with the words spelled out.
- **The Descend control.**
  - It lives at the foot of the Depth tab: "Descend 2 octaves" (bronze outline, like the ring-out entry) with "+1,840 overtones and 2 octaves" to its left.
  - It also takes over the ring-out slot at the bottom of the Voices panel whenever `canDescend` is true, because that is where the eye is when a run peaks. Before that, the slot shows the ordinary ring-out entry, since a ring-out without depth is still allowed.
  - Above the control: "Next octave: 1.76 × 10³⁶ in one run" with a lamp progress line (`progress`, log scale) and the percentage. This is the "now or later" decision, made visible.
- **Confirm sheet** (`sheet: 'descend'`).
  - Title "Descend 2 octaves?" (serif 24).
  - Body "Every voice falls silent and the fundamental drops from 1.19 × 10⁻¹⁰ Hz to 2.97 × 10⁻¹¹ Hz."
  - Ledger:
    - You gain: "+2 octaves (41 → 43)", "+1,840 overtones", and "Everything ×1.12 per octave" (`perOctave`).
    - You keep: "every harmonic, figure, chord and recording".
    - You lose: "this run: 1.21 × 10³⁶ resonance, 2,140 voices".
  - One line of patience: "Waiting for 1.76 × 10³⁶ would reach 44." (muted, shown only if the next octave is under 5 minutes away at the current rate).
  - Fact: "In 2003 the Chandra telescope saw pressure waves rippling out from the black hole in the Perseus cluster: a B-flat 57 octaves below middle C."
  - Buttons: [Not yet] [Descend] (bronze fill).
- **What a descent looks and sounds like** (ceremony `descend`, about 6-10 s, skippable after 1.2 s):
  - 0.0 s: the sheet closes. The score column fades to ink-3, except the Depth tab's sounding line and readout, which are the subject. If the player is on another tab, the panel switches to Depth (pill spring) first.
  - 0.0-1.2 s: the voices ring out fast (`setVoices([])`, cue `prestige`), and the drive falls with τ 600 ms.
  - 1.2 s to 1.2 + G: the **glide**. G = clamp(0.9 s × octaves, 0.9, 6) s.
    - The audio root steps down one octave at a time: `audio.setFundamental(110 / 2^d, glideMs = G / octaves)` for each d from the old depth to the new one.
    - The engine keeps the voices in place and lowers the ground layer, so what you hear is the floor of the sound dropping octave by octave and the throb slowing.
    - In step, the lamp dot slides down the sounding line (linear in octaves, a spring only at the end), the depth number counts one octave per step, and the Hz and period update each step.
    - The room light dims 3 % per octave (to at most −15 %).
    - A landmark passed on the way lights to ink with a single `unlock` cue, and the caption names it for the rest of the ceremony: "Sixteen octaves down: the Sun." (then "Thirty-eight: a pulsar.", "Fifty-seven: Perseus.")
  - G + 1.2 s: 0.8 s of silence.
  - Then: "+1,840 overtones" rolls up in bronze in the readout's place. The plate sweeps back to its first sphere figure (`setFigure`, sand migrates), the room light returns, and the voices re-enter on the new root (`setVoices` from the reset run).
  - Reduced motion: the audio glide is unchanged (sound is content). The number and dot jump at the end of the glide, and the visuals use a 400 ms crossfade.

### 13.5 The Rest and the movement transitions

**Entry.** The locked group at the foot of the Voices panel ("II. The Earth", 5.7) becomes the Rest's progress, so the next movement is always visible as a destination:

```
II. The Earth                                                      (serif 18, ink-3 → lamp when ready)
  ✓ Own a bronze bell                                                (drawn tick, lamp; open ring when not done)
  ○ Earn 1.00 × 10¹⁷ in one run      ────────────────────── 34 %
```

- Checks come from `prestigeView.rest.checks`, with the run-earned check getting the log progress line.
- When `canRest` is true (`restReady`), the title turns lamp and the line under it reads "The workshop can rest. The Earth is next." A lamp-fill button "Rest" (48 px; with "Sound the first note", 13.6, one of only two lamp-fill buttons outside a sheet) appears on the right.
- "Rest" is the musical term, and the copy around it explains it.
- The ring-out entry stays above it. Both are allowed, and the Rest is the larger one.

**Confirm sheet** (`sheet: 'rest'`):
- Title "End the workshop?" (or "End the Earth?").
- Body: "A Rest is the silence between movements. Every voice falls silent, the plate becomes a disc, and the Earth begins."
- Ledger:
  - You gain: "+218 overtones", "Everything ×3, for good", "A new plate".
  - You keep: "every harmonic, figure, chord, ratio and recording".
  - You lose: "this run".
- Fact: "Ernst Chladni showed his plates to Napoleon in 1809; the emperor paid for a French translation of his book."
- Buttons: [Not yet] [Rest] (lamp fill).

**The transition ceremony** (`rest`, about 14 s; skippable after 2 s, but on the first time through the skip appears only after the title card, since it is the movement's opening).

| Time | Plate | Score column | Sound |
|---|---|---|---|
| 0.0 | | sheet closes; the whole column fades out (600 ms), not to ink-3: the movement is over | |
| 0.0-4.0 | drive decays (τ 1800) | empty | ring-out (cue `prestige`), voices leave highest first |
| 4.0-5.0 | still | empty | silence |
| 5.0-7.4 | **morph**: `setFigure(first figure of the new shape, { ms: 2400 })`. Square → circle runs through the superellipse; circle → sphere rounds and lifts the sand onto the globe | empty | the new movement's first voice is not there yet; only the bow-resonator tail |
| 5.0-7.4 | `setPalette(PLATE_PALETTES.earth, { ms: 2400 })` | **token crossfade**: `setLook('2', 2400)`, every colour token in OKLab over 2.4 s | |
| 7.4-11.4 | figure settles | **title card** in the column's place, vertically centred on the plate: "II." (sans 15 muted), "The Earth" (serif 48), *adagio* (serif italic 21), then one line of copy (8, "Movement transitions") at 8.4 s | at 7.4 s a single `unlock` on the new root |
| 11.4-12.4 | | the card fades (`--dur-reveal`) | |
| 12.4-14.0 | | the column returns: header "II. The Earth *adagio*", readout at 0, voices list (workshop voices at 0, the new teaser), new tab with its lamp dot | the reset run's voices |

- **The token crossfade** is the one in 2.3: every colour token interpolated in OKLab, which `src/ui/motion/look.ts` already does with `setLook(look, ms)`. Call `setLook('2', 2400)` at 5.0 s (tokens.css names the durations `--dur-movement` 2400 ms and `--dur-finale` 8000 ms). Pass `PLATE_PALETTES.earth` (or `sky`) to `plate.setPalette` with the same 2400 ms, so the plate and the room change together.
- On the phone the card sits below the plate in the score's place. The tab bar fades with the score.
- Reduced motion:
  - The plate shape changes with the plate's own reduced path (fade out, lay down settled, 0.7 s).
  - The tokens switch inside a 400 ms opacity dip of the whole UI.
  - The title card still shows (it is content), without travel.

### 13.6 The ending

**The checklist** (`endingView`) hangs from the last landmark on the sounding line, "the first sound".
- **Before depth 57.** It is one muted line: "needs Perseus, 1/1 and the harmonic series above it."
- **From depth 57.** It opens into four checks (drawn tick in lamp, or an open ink-3 ring), using the engine's labels:
  - Descend 57 octaves below middle C.
  - Own the first sound.
  - Tune the first sound to 1/1.
  - Sound the harmonic series.
- **The series check.** It shows its notes as a row of fractions: 1/1 9/8 5/4 11/8 3/2 13/8 7/4 15/8 2/1 (serif 16).
  - Each sounding one is in lamp and each `missing` one in ink-3, so you watch the chord assemble.
  - A text button "Tune it" switches to the Tuning tab.
  - If the Tuning hand is on, it does the job, and the row fills in by itself over a few passes.

**"Sound the first note."** When `endingReady` arrives:
- The **mode button's slot in the plate caption** becomes the control: a lamp-fill button, 56 px, label "Sound the first note" in Brygada italic 19. It is the only serif button in the game, earned once.
- The Depth tab's checklist ends with the same button.
- The mode button is gone at that moment. Modes can still be bought from the Figures tab (one quiet line: "Next mode: (7, 3) for 4.1 × 10⁴⁴").

**The sheet** (`sheet: 'ending'`).
- Title "Sound the first note?"
- Body "Everything you have tuned plays together, over the first sound. Nothing is lost: afterwards, the music goes on."
- Buttons: [Not yet] [Sound it] (lamp fill).
- The sheet has a job beyond politeness. If sound is off or the volume is under 0.2, it says "Sound is off. The ending is mostly sound." with a quiet "Turn sound on" button above the others.

**Finale timeline** (ceremony `finale`, about 45 s plus as long as the player listens; safety 90 s):

| Time | Plate | Score column / page | Sound |
|---|---|---|---|
| 0.0 | | sheet closes; column fades out (1.2 s); phone tab bar too | `playFirstSound`, cue `finale` |
| 0-4 | drive falls to a low hold | empty | every voice drops away except the first sound on 1/1 |
| 4-20 | the sphere climbs one degree per entry: nine `setFigure` calls 1.8 s apart, l from 8 to 16 (sectoral m = l, clean meridians) | the ratio builds in the column, serif 40: **8 : 9 : 10 : 11 : 12 : 13 : 14 : 15 : 16**, each integer appearing in lamp as its harmonic enters | the series enters one harmonic at a time, 8 → 16 (`setVoices` adding one voice per entry) |
| 20-28 | the sand settles into the last figure; drive eases to rest | **tokens crossfade to `finale` over 8 s** (`setLook('finale', 8000)`, `plate.setPalette(PLATE_PALETTES.finale, { ms: 8000 })`): starlight warms to 3000 K, the colour of the lamp the game began with | the full chord, swelling |
| 28-40 | still | the copy, one paragraph every 4 s (600 ms fades): "The first sound" *senza misura*; "380,000 years after the beginning …"; "It is still in the sky: a faint ring about 490 million light-years across." | sustained |
| 40+ | still | [Keep listening] (lamp fill) appears | sustained until pressed |
| on press | | the column returns in the finale palette | nothing stops: the chord keeps sounding |

- Reduced motion: the same audio; text without fades; figure changes through the plate's reduced path; the palette switch is a 400 ms dip.

**Free play** (`state.ended`):
- The movement header reads "Coda" *senza misura*. The palette stays `finale`: the game ends in the light it began in, and stays there.
- Every hidden upgrade is visible. h16 tops the ladder and is the frontier the ladder scrolls to.
- The sounding line extends past 60 ("deeper than anything known" as the label at the bottom of the scale), and Descend keeps working.
- The multiplier breakdown gains "Coda ×10".
- `nextGoal` says "Free play: keep descending, collect every figure". The Depth tab shows that line under its readout, the only place in the game where a goal is printed as a goal (see 13.7).

### 13.7 Small things

**No goal bar.** Every goal `goals()` produces already has a home where the player acts on it:

| Goal | Its home |
|---|---|
| next mode | the mode button's progress line |
| ring out | the entry at the foot of Voices |
| rest | the movement group's checklist |
| a new voice (earned, capture or depth) | the teaser row |
| descent | the Depth tab |
| ending | the checklist |

A separate goal line would say each of these twice and turn a piece of music into a to-do list. What the UI does take from `goals()`:
1. **The teaser row** uses its goal's `progress` as a 1 px lamp line under the hint and `eta` as "in about 4m" (rounded up to whole minutes).
2. **The phone docked header** (4.3) shows `nextGoal().label` in muted 13 px when the plate is docked. There, the homes are scrolled away.
3. **Free play** prints the goal in the Depth tab (13.6).

**Milestone flourish** (`milestone`: id, owned, mult), on the voice row only:
- The owned count flashes lamp and fades back to ink over 1.2 s.
- A lamp line runs along the row's bottom hairline from left to right (600 ms, reveal spring), then fades.
- The rate rolls to its doubled value (number spring), and a small "×2" (or "×2.5") in lamp sits after it for 2.4 s.
- Sound: the voice's own strike an octave up. A doubling is an octave, so the reward is the right interval.
- While the next milestone is 10 units away or fewer, the row's sub-line ends with "×2 at 50" in muted, so the flourish is anticipated, not random.
- Autobought milestones still flash, but play no sound.
- Reduced motion: colour only, no sweep.

**The bow arm** (`bowView.arm` > 0) shows on the plate's own edge, where a real bow would rest: a 2 × 44 px bow-hair mark on the left edge at mid-height (in the room, touching the plate, never over it).
- Colour: lamp at `0.25 + 0.5 × arm`. It trembles ±0.5 px at 9 Hz (stick-slip). Reduced motion: no tremble.
- When the player bows, the mark brightens to full lamp and the contact shimmer appears as before, so you see your hand add to the arm's.
- The room glow already follows `amp`, so with an arm the room never goes fully dark. That is the honest picture: the plate is always being played a little.
- Under the plate, the caption's muted second line gains "Bow arm at 45 %" after the chord multiplier.
- The overtone ladder's hands column shows the three arms as a chain (13.1).

**Earlier movements fold.** In Movements II and III the voice list shows the current movement's voices in full. Each earlier movement folds into one row in the movement-row style of 5.7, but in ink rather than ink-3: roman numeral, title ("The workshop"), and one line, "Six voices, 2,140 owned, 1 % of the hum. Workshop hands keep buying them." Tapping the row opens the movement's rows (reveal spring). Those voices are a rounding error by then, and the autobuyers own them.

**Phone readout at 10¹⁵ and up.** "1.207 × 10³⁶" at 42 px needs the full width, so the readout wraps: the number keeps its line and the rate drops under it, right-aligned. Neither ever breaks inside itself (`white-space: nowrap`).

**Tabs per movement** (`features` decide what appears):

| Movement | Tabs | Phone tab bar |
|---|---|---|
| I | Voices, Tuning, Overtones, Figures | 4 icons, as now |
| II | Voices, **Stations**, Tuning, Overtones, Figures | 5 icons: the stations icon is the marker (ring and dot) |
| III and free play | Voices, **Depth**, Tuning, Overtones, Figures | 5 icons: the depth icon is a chirp, a wave whose period lengthens to the right |

Five segments at 524 px are 104 px each, and "Overtones" (15 px sans 540, about 74 px) fits. A tab appears with the reveal spring and a lamp dot (`isNew('feature:…')` or `isNew('stations')`).
