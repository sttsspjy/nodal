# Nodal: design system

Owner: art director. Source of truth for colour, type, layout, motion, copy and numbers.
Code mirror: `src/ui/tokens.css` (every value below exists there as a custom property) and `src/ui/fonts.ts`.
Proof: `docs/mock/index.html` (main screen, all panels and sheets, via URL params), `docs/mock/light.html` (the four lights), screenshots in `shots/art/final-*.png`.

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
- Interaction: drag the dot along the string (or tap a fret); while dragging, audio glides with the finger; on release the dot snaps to the nearest fret with the snap spring (it overshoots once, like a plucked string settling). Keyboard: focus the string, Left/Right move fret by fret, Home = 1/1, End = 2/1. Ratios the player has not unlocked are not drawn (suggestion to the economy designer: the overtone ladder unlocks prime limits, 5th harmonic → 5/4, 5/3, 8/5; 7th → 7/4, 7/6).
- Untuned voice: name muted, string replaced by "Own a bell to tune it."
- **Chords found**: header "Chords found ... 4 of 12"; two-column list (one on phone) of name (serif) and ratio (serif, muted). Newest has a lamp dot. Unfound chords show only their size: "A chord of three voices ? : ? : ?" in ink-3.

### 5.10 Overtone ladder
- Header: "9 overtones" (sans 540, 24 px, bronze) + "Each harmonic is yours for good. Letting the workshop ring out now adds 14."
- Body: a 52 px **pitch axis** on the left: a hairline with ticks placed at `log2(n)`, so they crowd together toward the top exactly as the harmonic series does on a piano. A thin curve connects each tick to its rung. Rungs on the right are evenly spaced (41 px), the 2nd harmonic at the bottom, climbing upward. The connectors are the honest part: they show the true spacing while the rows stay readable.
- Rung anatomy: n (sans 12 muted) | the string's nth mode drawn as n loops (64 x 18, both extremes of the standing wave) | name ("Seventh harmonic", serif 15) and effect (sans 12.5 muted) | cost ("5 overtones") or state.
- States: *yours* (loops and connector in sand, "Yours" muted); *affordable* (loops, connector and cost in bronze); *unaffordable* (cost muted); *locked* (all ink-3, reason as the effect line: "Needs the sixth.", "Sounds only on Earth.").
- Buying: press spring; the rung's loops animate once from flat to full amplitude (0.6 s, reveal spring), connector turns sand, cue `chord` transposed to that harmonic.
- Effects shown in the mock are placeholders for the economy designer.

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
4. **The first sound** (finale). See 9.7. The movement tokens crossfade to `finale` over 8 s while the sphere's sand settles into its last figure.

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
- Multipliers: "×2.4", "×8", one decimal below 10, integer above.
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

**Finale (9.7)**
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
