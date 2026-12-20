# The plate: API

`src/plate` is a self-contained WebGL2 renderer of a vibrating plate dusted with sand. Grains hop off the parts that move and settle on the nodal lines, drawing Chladni figures. It has no dependencies and does not touch the DOM outside the canvas you give it.

```ts
import { createPlate, PlateUnavailableError, PLATE_PALETTES } from '../plate';

let plate;
try {
  plate = createPlate(canvas, { figure: { shape: 'square', m: 1, n: 2 }, drive: 0.35 });
} catch (e) {
  if (e instanceof PlateUnavailableError) showStillImage(e.reason); // 'no-webgl2' | 'shader'
  else throw e;
}

plate.setFigure({ shape: 'square', m: 2, n: 5 });        // the reward moment: sand migrates
canvas.addEventListener('pointerdown', (ev) => {
  const p = plate.clientToPlate(ev.clientX, ev.clientY);
  plate.bow(1, p.x, p.y);                                 // the bow touches the nearest rim point
});
canvas.addEventListener('pointerup', () => plate.bow(0));
plate.kick(0.15 + 0.1 * Math.log10(amount));              // a purchase (DESIGN.md 5.1)
```

The bench at `demos/plate.html` exposes every knob (run Vite and open `/demos/plate.html`). In its console, `__plate` is the live plate and `__demo.measureFps(ms)` counts frames.

## Sizing

**Size the canvas with CSS.** The plate reads the canvas's CSS size and the device pixel ratio (capped by `maxDpr`, default 2) and sets the backing store itself. A ResizeObserver and a DPR media query keep it in step (`autoResize: true`). Don't set `canvas.width`/`height` yourself, and don't let the canvas's CSS size depend on its backing store, or the two will chase each other.

The canvas may be any shape. The plate is a square of `fit × min(width, height)` (default 0.86) centred at `center` (fractions of the canvas, default `[0.5, 0.5]`). The rest of the canvas is the room: the palette's background colour, a soft lamp pool, and the plate's shadow. `setLayout({ fit, center })` is cheap and may be animated every frame, for example to dock the plate. `plateRect()` returns the plate's square in client CSS px for placing UI around it.

## Figures

```ts
interface Figure { shape: 'square' | 'circle' | 'sphere'; m: number; n: number; variant?: 0 | 1 }
```

| shape | field | m | n | variant |
|---|---|---|---|---|
| square | `cos(nπu)cos(mπv) ∓ cos(mπu)cos(nπv)`, u, v ∈ [0, 1] | 0..16 | 0..16 | 0 = difference, 1 = sum. `m = n` forces 1 (the difference is zero) |
| circle | `J_n(k_{n,m} r) cos(nθ)`, clamped centre | nodal circles **counting the rim**, 1..10 | nodal diameters, 0..20 | 1 = turned half a step (sin) |
| sphere | real `Y_l^m` on the visible hemisphere, slowly turning | order m, 0..l | degree l, 1..30 | 0 = cos mφ, 1 = sin mφ |

`normalizeFigure` clamps and resolves degenerate input; `figureKey` and `sameFigure` compare figures. Every field is normalised so that the largest |f| on the plate is 1.

`setFigure(f, { ms })` is interruptible: a new call mid-morph folds the current blend into a single field and morphs on from there. The default is 2200 ms; DESIGN.md asks for 2400. What happens:

- **Same shape.** The old field fades out and the new one fades in (gain curves, not a plain lerp). In the first fifth of the morph the plate gives a lift that throws sand about a cell's width, so every arm of the new figure gets a share. Then the drive rises, holds through the morph, and rings down (τ 1.1 s) while the lines tighten. A figure is fully drawn about 4 to 5 s after the call at idle drive.
- **Square and circle.** The plate's outline morphs through a superellipse, and the sand is squeezed or stretched with it.
- **Flat and sphere.** The plate rounds into a disc and the sand is lifted onto the globe (half of it to the far side) at 42 % of the morph. Going back, the far side's sand fades in on the plate. These morphs take at least 1600 ms.

## Excitation

| call | meaning |
|---|---|
| `setDrive(0..1)` | Continuous hum (smoothed, τ 0.35 s). About 0.35 is a good idle: lines stay crisp, antinodes shimmer faintly. |
| `bow(level, x?, y?)` | Bowing intensity (attack τ 0.07 s, release τ 0.4 s). The contact point is projected to the rim and drawn as a warm spot. The energy is higher near the bow, lines tighten, and the room's lamp pool brightens (alpha `0.045 + 0.05 × bow`, DESIGN.md 2.4). |
| `kick(strength, x?, y?)` | A strike. Without (x, y) the whole plate jumps (purchases). With (x, y) a local burst and a ring are added. Strength ~0..1.5. |
| `setMetal(alpha)` | Opacity of the plate itself (0..1, default 1); the sand is always drawn. v3 sets 0 on the Earth so the sand lies on the globe painted behind the canvas, and fades it during the zoom between stages. The centre clamp shows only above 0.5. |
| `setSurface({ globe?, sun? })` | What the plate is drawn as (each 0 or 1, default 0). `globe: 1`: the sand on a plate disc is wrapped onto the front of a sphere (`GLOBE_ROT`) so its lines curve with the Earth, thinner, fading toward the limb, no metal edge; pointer and mic positions go through `plateToGlobe` / `globeToPlate`. `sun: 1`: the sphere plate is the Sun: emissive, limb-darkened, with granulation, and the sand shows as faint bright filaments (on the sky shape only). |

Energy is `0.5 × drive + 1.15 × bow + transition boost`. Locally, a grain is thrown when `|f|^0.65 × energy` exceeds the lift-off threshold, so a wider still band sits around each line at low energy and a narrower one at high energy. That is the real reason a bowed plate draws sharper lines.

## Coordinates

- **Plate coords:** x, y ∈ [-1, 1], x right, **y down** (screen order). The plate is the square `[-1, 1]²` or the unit disc. `clientToPlate(clientX, clientY)` returns `{ x, y, inside }` from pointer-event coordinates; `plateToClient` is the inverse.
- **Sphere:** body-frame unit vectors. The harmonic's pole is +y, θ = acos(by), φ = atan2(bx, bz). The view is `Rz(roll)·Rx(tilt)·Ry(spin)`. Defaults: tilt 0.42, roll -0.22, one turn per 100 s (`sphereSpin`; 0 in reduced motion).

## Palette

Every colour is a parameter. Keys: `background, plate, sheen, sand, sandShade, ridge, glow, clamp`. Values are CSS colour strings (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`, `transparent`) or sRGB float triples. `PLATE_PALETTES` holds the four movements from DESIGN.md 2.4: `workshop` (default), `earth`, `sky` and `finale`. `setPalette(partial, { ms })` crossfades.

`background: 'transparent'` makes the room clear (premultiplied alpha), so the page shows through and the plate's shadow stays. Use it if the UI draws its own room.

## Thumbnails

`plate.renderThumbnail(figure, sizePx, { color, lineWidth, outline, dpr, padding })` returns a new `HTMLCanvasElement`: the ideal nodal lines (marching squares on the exact field) on a transparent background, with a faint outline of the plate (square, rim or limb). The default colour is the current sand colour. It works without WebGL; `renderFigureThumbnail` is the same function without a plate. `nodalSegments(figure, res)` returns the raw segments for SVG.

## Lifecycle and robustness

- `createPlate` throws `PlateUnavailableError('no-webgl2' | 'shader')`. `isPlateSupported()` is a cheap probe.
- **Context loss:** the plate stops, calls `onContextLost`, rebuilds everything on restore (the sand is re-laid settled in the current figure) and calls `onContextRestored`.
- **Hidden tab:** rendering stops (`pauseWhenHidden`). `pause()`/`resume()` do it by hand. Long gaps are clamped, so nothing jumps on return.
- **Reduced motion** (`reducedMotion` option, default from `prefers-reduced-motion`; `setReducedMotion(on)`):
  - No hops, no shimmer, no sphere spin, no palette crossfades.
  - `setFigure` fades the sand out and lays the new figure down settled (0.7 s) instead of migrating it.
  - The bow still tightens the lines, by gliding.
- `destroy()` frees every GL object and listener.
- `settle()` snaps the sand into the current figure; `scatter()` pours it evenly (it forms the figure as soon as the plate is driven).
- **No per-frame allocations.** Uniform uploads reuse typed arrays and nothing is created in the frame loop. The `figure` getter returns a copy, so don't poll it every frame.
- **Without float render targets** (`stats.floatPipeline === false`): fields are baked on the CPU at 256² (cube 64²) and density uses 8-bit targets. It looks coarser but works.

## Performance

`grains: 'auto'` (the default) starts at 131 072 grains (65 536 on small touch screens). It steps down ×0.72 when the mean frame interval stays above 21 ms for 1.6 s; at the floor (16 384) it lowers the DPR cap instead. It steps up ×1.25, to at most 196 608, after 6 s with GPU time under 4.5 ms. Explicit counts are honoured (multiples of 4096, up to `maxGrains` = 262 144).

All timings were measured on the bench in headless Edge on an RTX 4070 SUPER, with the plate filling 676 CSS px:

| | DPR 1 | DPR 2 |
|---|---|---|
| rAF rate, 131k grains | 240 fps (the headless cap) | 236–240 fps |
| rAF rate, 262k grains | 240 fps | 238 fps |
| Whole pipeline at full GPU clocks (pipeline run 16× per frame), 131k grains | 0.24 ms | 0.38 ms |
| Same, 262k grains | 0.41 ms | 0.52 ms |

At idle clocks the per-pass split for 131k grains at DPR 2 is about 0.4 ms each for sim, splat and blur, and 0.2 ms for the composite. A mid laptop GPU is roughly 10 to 15 times slower, so expect 3 to 6 ms a frame at DPR 2 with 131k grains, well inside 16.7 ms. The adaptive step-down covers anything weaker. `stats` reports fps, frame interval, GPU ms (timer query), CPU ms, grains, DPR and plate px.

Debug hooks on the plate object (not part of the `Plate` type):

- `debugStress(k)` runs the whole pipeline k times per frame.
- `debugPassTimes(frames)` resolves to mean GPU ms for each pass (sim, splat, blur, composite).

## How it works

1. **Field bake.** For each figure, an `RGBA16F` texture holds (f, ∂f/∂x, ∂f/∂y): 512² for flat plates, a 256² cube map for the sphere. Circles and spheres read a 1D profile (Bessel radial or normalised Legendre polar) computed on the CPU. Transitions blend up to three slots on the GPU.
2. **Grains.** Grains live in transform-feedback ping-pong buffers: position, hop height and velocity. Each frame every grain computes its local plate acceleration from the field. If it is above lift-off, the grain may be thrown into a ballistic hop, mostly downslope toward the node, with scatter that grows toward the antinodes. If it is below, it creeps toward its own resting offset from the line, and that offset varies from grain to grain, so each line has a dense core and a loose fringe. Grains also wander slowly along the line, so crossings fill. The gradient is floored near saddles so crossings do not bloom into stars. A few grains are wedged in place (about 0.2 %, per DESIGN.md).
3. **Splat.** Grains are drawn as exact sub-pixel boxes into an `RGBA16F` density buffer (coverage, tone, airborne shadow), additively.
4. **Height.** Density is downsampled to half and quarter resolution and blurred, giving a heap height field.
5. **Composite.** In one full-screen pass:
   - the room: background, lamp pool and the plate's drop shadow;
   - the metal: brushed steel (rows on the square, lathe rings on the disc, latitude rings on the sphere), lit by a Ward anisotropic lobe plus a broad lamp sheen from upper left;
   - the sand: shaded from the heap's normal, with self-shadow, contact and airborne shadows, a ridge highlight and sparse glints;
   - details: the bronze centre clamp, a machined edge highlight, the bow spot, the strike ring and a faint antinode shimmer;
   - output: soft tone shoulder, sRGB, dither, premultiplied alpha.

Tests: `npx vitest run src/plate` covers the Bessel values and zeros, Legendre normalisation, figure normalisation, symmetries, the rim and nodal counts, the sphere rotation, nodal segments and the palette parser.
