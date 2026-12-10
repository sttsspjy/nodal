# Nodal: design review

Independent critique, 2026-12-11. Build at `http://127.0.0.1:4100/`, judged against docs/BRIEF.md and docs/DESIGN.md, and through the frontend-design lens ("does this read as a deliberate, specific product or as a template?").

**Coverage.** Desktop 1440x900 for every movement and tab, the intro and first minute (bowing and the first buys), three ring-outs (debug and real), stations and marker drag, Rest, Movement III, Perseus, descent, the ending sheet and the finale (sampled every ~150 ms to 1 s), offline, settings, keyboard focus, and reduced motion (emulated, plus a ring-out under it). Phone 390x844 at dpr 2: intro, M1 and M2 tabs, the docked plate, sheets, settings, M3. Also 1280x720 and 1920x1080. Screenshots are in `shots/review-design/` (`d*` desktop, `p*` phone, `z*` crops).

**Caveat.** Debug jumps keep unseen keys (orchestrator note), so some "new" states may be artifacts. Where that matters I say so.

**Verdict in one line.** This does not look like slop. The Movement I plate, the type pairing and the ceremony writing have a real point of view. The weak spots are consistency, since the same thing gets different names and numbers in different places, and the later movements, where the hero loses its material and never sits still.

---

## Ranked issues

Severity: **blocker** (broken or unusable), **major** (hurts the product noticeably), **minor** (visible flaw), **polish**.

### 1. The same chord gets two names and three multipliers on one screen (major)
- **Shots:** `d30-m2-tuning.png`, `d11-m1-ringout-tuning.png`, `p11-m1-tuning.png`
- **What's wrong:** For 30:36:40:45:50:60 the Tuning header says *Major triad* while the plate caption says *Minor triad*. For the perfect fifth, one screen shows ×1.44 (tuning header), ×1.4 (caption) and "×1.15 · ×1.04" (chord list). In a game about exact ratios this reads as a bug and undermines the whole learning layer. The caption also breaks the spec's rule of two decimals below 2 (DESIGN.md l.519).
- **Fix:** Give chord identity one source. The caption should render the same chord object the Tuning header uses (the currently tuned chord), not "the held chord with the most intervals" (`def.ints.length >= best`). Format every multiplier with one `fmtMult` that follows l.519, so ×1.44 appears everywhere. In the chord list, show one number per row (the product) and put the breakdown in the row's `title` or inspector.
- **Files:** `src/ui/shell/Caption.svelte` (chord selection), `src/ui/panels/tuning/TuningPanel.svelte`, `src/ui/panels/tuning/ChordList.svelte`, `src/ui/format.ts`

### 2. The Movement III sphere loses the plate's material (major)
- **Shots:** `d50-m3-depth.png`, `d54-sphere-9s.png`, `d55-depth-ready.png`, `p50-m3-depth.png`
- **What's wrong:** The sphere's face samples around `#484F63`, roughly six times brighter than the plate family (`#0A0C12`). It is shaded as a matte slate ball with a bright limb rim, so it reads as a stock 3D render (bowling ball, beach ball) rather than the dark brushed metal of Movement I. The pale grey sand on mid blue is about 2:1, so the metal outshines the sand. That inverts the whole visual idea: the sand is the picture.
- **Fix:** Use the M3 plate colour as the base (luminance ≤ 0.04, about `#12151C`), the same brushed noise, and the same single upper-left lamp, with sheen at most 50 % toward about `#2A3040`. Cut the limb rim to ≤ 8 % and keep a soft terminator. Draw sand in the M1 sand ramp with the 22 % near-lamp brightening, aiming for sand:metal ≥ 8:1. The finale's bronze sphere (`d61-fin-36.png`) proves the shading can look right.
- **Files:** `src/plate/*` sphere shading and the M3 palette uniforms

### 3. Late game, the hero never settles (major)
- **Shots:** `d54-sphere-9s.png` (Figure 3 to Figure 9 in 9 s), `d56-desc-12500.png` (10 modes re-bought within seconds of a descent)
- **What's wrong:** The mode finder buys a figure about every second, so the sand is always migrating and never reaches the lines. With the sphere's stray grains this is exactly the "TV static" the spec forbids (DESIGN.md l.147). After a descent, the "sweep back to the first figure" moment is overwritten immediately.
- **Fix:** Throttle figure changes to at most one per 8 s. Alternatively, buy every affordable mode at once and migrate the sand once, to the highest. Suppress the auto finder for the 6 s settle after Rest or descent.
- **Files:** `src/ui/bridge/plate.ts` (setFigure throttle), plus the mode-finder autobuy tick

### 4. Dead end right after Rest, and again on entering Movement III (major)
- **Shots:** `d41-rest-18000.png`, `d50-m3-voices.png`
- **What's wrong:** The Voices tab says "6 of 15 voices heard", but the workshop is folded ("Six voices, 0 owned, 0 % of the hum") and the current movement shows only a locked teaser. There is nothing to click, straight after the game's biggest moment.
- **Fix:** When a fold has 0 owned and one of its voices is affordable, render it open. Add one muted line under the current movement header, "Stations record new voices.", with a link to the Stations tab.
- **Files:** `src/ui/voices/VoicesPanel.svelte`

### 5. At 1920x1080 the caption floats 155 px below the plate (major)
- **Shot:** `d92-1920-m1-voices.png`
- **What's wrong:** `Caption.svelte:184` sets `align-self: end`, which pins the caption to the bottom of the stage's `1fr` row. Once `--plate` hits its 820 px cap, the caption detaches from the object it labels and leaves a void.
- **Fix:** Use `align-self: start`; the 22 px row gap already spaces it. To centre the pair vertically, use `.stage { grid-template-rows: var(--plate) auto; align-content: center; }`.
- **Files:** `src/ui/shell/Caption.svelte`, `src/ui/shell/Shell.svelte`

### 6. Station markers are too small to find (major; the spec should change too)
- **Shots:** `z-marker-crop.png`, `d31-drag-2.png`, `p30-m2-stations.png`, `d91-1280-m2-stations.png`
- **What's wrong:** The core Movement II mechanic is a 14 px grey ring with a thin stroke on a dark grey disc, and its number is a tiny superscript. It is invisible at dpr 1 unless you know where to look, and the lift on drag isn't perceptible.
- **Fix:** Change the spec diagram too. At rest: 22 px ring, 2 px stroke, unfilled arc in ink at 55 %, a 5 px lamp centre dot, and the number in 12 px sans 540 ink-2. When lifted: 28 px with `0 4px 12px rgba(0,0,0,.5)`. Keep the 44 px hit area.
- **Files:** `src/ui/movement/StationsLayer.svelte`, DESIGN.md marker section

### 7. The overtone ladder reads as disabled and shows costs instead of reasons (major)
- **Shots:** `z-overtones-crop.png`, `d11-m1-ringout-overtones.png`, `d91-1280-m1-overtones.png`, `p12b-m1-overtones-scrolled.png`
- **What's wrong:** Locked nodes draw both name and cost in `--ink-3` (`#78726a`, 3.4:1, which the token's own note says is "never for text you must read"). Their state line shows "60 overtones" where the spec asks for the reason ("Needs the sixth harmonic", DESIGN.md l.729), so on first visit about 90 % of the ladder is near-invisible grey. At 1280x720 the ladder's scroll area is about 200 px (four rows), and the selected row is clipped.
- **Fix:** `.locked .nm` → `--ink-2`, and `.locked .st` → the reason text, not the cost. Below 800 px viewport height, collapse the inspector to one line (name, cost, button).
- **Files:** `src/ui/panels/overtones/OvertonesPanel.svelte`

### 8. The tabs appear mid-play and push the list 76 px down under the cursor (major)
- **Shots:** `d04-buy-0150.png` vs `d04-glass-reveal.png`
- **What's wrong:** At about 200 resonance all four tabs arrive at once and the voice list jumps. My next "buy" click landed on the tab bar.
- **Fix:** Reserve the segmented control's 44 + 32 px from the first frame: render "Voices" alone and fade the other tabs in place. Reveal one tab per unlock, not four together.
- **Files:** `src/ui/shell/Shell.svelte`, `Segmented.svelte`

### 9. Mode notation is cryptic (major)
- **Shots:** `p10-m1-voices.png`, `d10-m1-tuning-voices.png`, `d80-focus-1.png`
- **What's wrong:** "Mode (1, 3)⁻" sits next to a button "Find mode (1, 3)⁺". The button names the mode you are already on, distinguished only by a 9 px superscript sign, so it reads as a no-op or a typo. "Figure 1." is a fragment with a stray period.
- **Fix:** Label the button with what you get: "Find figure 4", with the sub-line "(1, 3), mirrored" in muted text. Make the caption sub-line "Figure 3 of 16. Everything ×4", and drop the period when nothing follows. If the sign stays, render it as a word, not a superscript.
- **Files:** `src/ui/format.ts` (`figureLabelHtml`), `src/ui/shell/ModeButton.svelte`, `Caption.svelte`

### 10. The hero number shows wrong values after big jumps (major)
- **Shots:** `d55-depth-ready.png` (reads "0" with 10^33 banked); also seen on the offline return (114 to 1.42 B) and after Rest (rolls 270 to 20)
- **What's wrong:** The readout spring interpolates in linear value space (`spring.shift(-f.discrete)`), so a jump of many orders of magnitude rolls through nonsense or rounds to 0.
- **Fix:** Spring on `log10(value)` whenever the target differs from the current value by more than 10×, or snap and run a 250 ms crossfade.
- **Files:** `src/ui/shell/readout.ts`

### 11. Too many "new" rows at once (minor; spec)
- **Shots:** `d22-entry.png`, `d23-entry.png`, `d80-focus-1.png`, `d90-rm-cer-9500.png`
- **What's wrong:** Five rows at once have lamp names plus italic flavour lines. Elsewhere lamp means "you can act", but these rows are unaffordable, and the column becomes a wall of italics. Debug jumps inflate this, but the spec (l.375) allows it for any multi-reveal.
- **Fix:** Keep the lamp name and the flavour only on the most recent reveal. Older "new" rows keep just the 6 px dot.
- **Files:** `src/ui/voices/VoiceRow.svelte`

### 12. Time-to-afford breaks the duration format and jumps (minor)
- **Shot:** `d04-glass-reveal.png`
- **What's wrong:** The teaser shows "in about 186m"; the spec format (l.524) is "3h 6m". The estimate also jumps from 3m to 29m the moment you release the bow.
- **Fix:** Route `teaserGoal` through the shared duration formatter. Compute the estimate from the idle rate, or label it "while bowing".
- **Files:** `src/ui/voices/VoiceRow.svelte`

### 13. The ring-out ledger is stale and formatted differently from the readout (minor)
- **Shots:** `d20-ringout-sheet.png` ("You lose 52 resonance" while the readout says 106), `p20-ringout-sheet.png` (2.8 vs 6), `d90-rm-sheet-080.png` ("50.0B" vs "50.00B")
- **Fix:** Bind the ledger to live resonance and use the readout's formatter.
- **Files:** `src/ui/sheets/RingOutSheet.svelte`

### 14. "+0 per second" while idle or during ceremonies (minor)
- **Shots:** `d02-release-1650.png`, `d56-desc-3500.png`
- **Fix:** Hide the rate line when it is 0 or a ceremony is running. Before the first voice, show "Hold the plate to bow" in muted text instead.
- **Files:** `src/ui/shell/Readout.svelte`

### 15. Caption wrapping and orphans (minor)
- **Shots:** `p50-m3-depth.png`, `d50-m3-depth.png`, `d41-rest-18000.png`, `d90-rm-cer-9500.png`
- **What's wrong:** Long ratios end in an ellipsis ("… : 63…"). The wrapped second line starts with a literal space (" Everything ×10."). After a reset, "Bow arm at 30%" sits alone in the chord slot under an `&nbsp;` title.
- **Fix:** Put the ratio and the multiplier in a `flex-wrap` row with `column-gap: 8px` instead of a space character. When there is no chord, collapse the chord block and move "Bow arm at N%" under the mode block.
- **Files:** `src/ui/shell/Caption.svelte`

### 16. Several things are called "Everything ×N" (minor)
- **Shots:** `d50-m3-depth.png` ("Everything ×59.6K" and "Everything ×10" on one screen), `d30-m2-stations.png` ("Everything ×1.00" at 0 recordings)
- **What's wrong:** The figure, chord and recording multipliers all read as competing totals.
- **Fix:** Name each multiplier by its source: "Figures ×59.6K", "Chord ×10", "Recordings ×5.4". Hide the recordings multiplier until the first recording.
- **Files:** `Caption.svelte`, `StationsPanel.svelte`

### 17. The Skip button is orphaned in the gutter (minor)
- **Shots:** `d23-cer-6500.png`, `d90-rm-cer-7000.png`
- **What's wrong:** A bare 13 px "Skip" floats beside the plate's corner with no container.
- **Fix:** Make it a 44 px ghost button in ink-2 at the bottom-right of the score column, on the caption's baseline, where the ring-out entry sat.
- **Files:** `src/ui/movement/Ceremonies.svelte` (`skipStyle`)

### 18. The overtone panel's sticky header looks like a box (minor)
- **Shots:** `p12b-m1-overtones-scrolled.png` (text sliced through mid-glyph), `d11-m1-ringout-overtones.png` (an opaque `--c-bg` rectangle over the room glow)
- **Fix:** Make the header background transparent and add a 16 px `mask-image` fade at its bottom edge, matching the list's bottom mask.
- **Files:** `OvertonesPanel.svelte`

### 19. Phone: the buy loop starts below the fold (minor)
- **Shot:** `p10-m1-voices.png`
- **What's wrong:** Only one voice row shows above the tab bar. The plate (357 px), caption, a 56 px mode button and the sound notice take everything else. The docked plate (`p32-m2-stations-scrolled.png`) is lovely, but you have to discover it.
- **Fix:** On phone, put the mode button at the right of the caption, 44 px tall with only the thumbnail and cost. Hide the sound notice after 8 s. That saves about 90 px, so 2.5 rows show.
- **Files:** `Shell.svelte`, `ModeButton.svelte`, `Caption.svelte`

### 20. Phone hit targets under 44 px (minor)
- **What's wrong:** Measured on phone: Settings is 56x39 and the station picker ("Evensong ▾") is 107x36.
- **Fix:** Set `min-height: 44px` on both.
- **Files:** `Shell.svelte` header, `StationsPanel.svelte`

### 21. The sound notice copy and position (minor)
- **Shots:** `p10-m1-voices.png`, `d10-m1-tuning-voices.png`
- **What's wrong:** On touch the notice says "…or press a key". On desktop it sits 15 px from the viewport's bottom edge.
- **Fix:** On `(pointer: coarse)`, say "Tap the plate to turn sound on." On desktop, keep it ≥ 24 px from the bottom.
- **Files:** `Caption.svelte` (`SOUND_LOCKED`, `.notice`)

### 22. Inconsistent percent spacing and middle-dot meta strings (minor)
- **What's wrong:** Percent spacing varies: "45 %", "hears 100 %", "4 %" vs "Bow arm at 30%". Meta strings are joined with middle dots: "×1.15 · ×1.04" and "261.63 Hz · 261 cycles a second", which is tautological and also a template tell.
- **Fix:** Use one `fmtPct` everywhere (a narrow no-break space or none, pick one). Write meta as sentences: "261.63 Hz, about 262 beats a second".
- **Files:** `format.ts`, `ChordList.svelte`, `DepthPanel.svelte`

### 23. The Movement II disc looks like a vinyl LP (polish)
- **Shots:** `d30-m2-voices.png`, `p31-m2-voices.png`
- **What's wrong:** The concentric brushing is too regular.
- **Fix:** Drop it to the spec's ±5 % row / ±2 % pixel noise, or use an isotropic lapped finish for the Earth disc.
- **Files:** `src/plate/*`

### 24. Bowed sand looks embossed (polish)
- **Shots:** `d02-bow-1000.png`, `d02-afterhold.png`
- **What's wrong:** Warm blotches sit at the plate corners, and stray grains vanish, leaving clean, vector-like lines with a dark drop shadow.
- **Fix:** Cap the line shadow at 15 % opacity with a 1 px offset, and keep the 0.2 % strays.
- **Files:** `src/plate/*`

### 25. First minute (polish)
- **Shots:** `d01-intro-4000.png`, `p01-intro.png`
- **What's wrong:** The key instruction ("Hold on the plate to bow it.") is small muted text at the bottom-left, far from where the eye is (the title paragraph). The first buy is signalled only by a small lamp "10".
- **Fix:** On desktop, put the hint in serif 19 directly under the intro paragraph. Pulse the first affordable cost once with a 1 px lamp ring.
- **Files:** `Intro.svelte`, `Caption.svelte`, `VoiceRow.svelte`

### 26. Copy nits (polish)
- **What's wrong:**
  - The Tuning tab says "Tune a second voice against the fork to hear a chord." even though the glass is already owned at 1/1.
  - The inspector says "Needs the second harmonic. You have it." (`d91-1280-m1-overtones.png`) and "Nothing to unlock first."; both should say "Ready."
  - "Second harmonic" next to "Harmonic 2" says the same thing twice.
  - The Rest sheet's "You lose: this run" doesn't say what you lose; list it.
  - Flavour lines leave widows ("1761." alone).
- **Fix:** Rewrite the strings above, and set `text-wrap: pretty` on `.flavour`.

### 27. The Figures tab is dominated by empty boxes (polish)
- **Shot:** `d10-m1-tuning-figures.png`
- **What's wrong:** Sixteen empty hairline boxes outweigh the figures you have drawn.
- **Fix:** Draw unseen figures as their number only, or as a hairline at 40 %.
- **Files:** `FiguresPanel.svelte`

### 28. Two identical primary buttons at the ending (polish)
- **Shot:** `d52-ending-depth.png`
- **What's wrong:** Two identical lamp-filled "Sound the first note" buttons are on screen together.
- **Fix:** Keep the Depth tab's button as an outline.
- **Files:** `DepthPanel.svelte`

**Checked and fine:**
- **Keyboard focus** (`d80-focus-1/3/8.png`, `d81-focus-string.png`): a 2 px lamp outline that follows the radius on the plate, Settings, voice rows and tuning strings. Exactly to spec.
- **Reduced motion** (`d90-rm-*`): sheets appear in place within 80 ms, and the ceremony keeps the figure still.
- **Offline sheet** (`d70-offline-sheet.png`, `p21-offline.png`): clean.
- **Settings** (`p14-settings.png`): clean.

---

## What is genuinely excellent

- **The Movement I plate** looks like a photograph of an object, not a UI. It has brushed steel with a single lamp, grainy sand that piles up, a bronze centre nut and one soft shadow (`d10-m1-tuning-voices.png`, `p01-intro.png`). This is the product, and it is not templated.
- **Typography with a point of view.** Sofia Sans for numbers and controls, Brygada 1918 for names and ratios. Diagonal fractions (³⁄₂), dynamics in bold italic (*ff*, *f*), and tempo words beside movement titles (*moderato*, *adagio*, *grave*) give the interface the vocabulary of a score. None of the usual tells: no all-caps eyebrows, no arrows, no emoji, no card grid.
- **The ceremonies.** In the Rest morph from square to disc with the title card "II. The Earth / adagio" (`d41-rest-6700.png`, `d41-rest-9500.png`), and in the finale, the ratio builds in serif, the palette warms toward 3000 K, the sphere turns bronze, and it closes on "Keep listening" and the post-finale header "The first sound, *senza misura*" (`d61-fin-*.png`). These are the best moments in the build.
- **Copy that is specific and true.** "The plate kept ringing… A struck tuning fork can ring for over a minute. Your workshop managed six hours." "The chord repeats 440 times a second. Shorter repeats sound sweeter." "Nodal. Sand on the still lines, since 1787."
- **One palette per movement:** a warm workshop, the green-grey Earth, the blue night sky. It is carried by tokens, so the whole room changes key.
- **Phone docking.** On scroll the plate becomes a corner thumbnail with the resonance and the next goal ("Record evensong") beside it (`p32-m2-stations-scrolled.png`). It feels native.
- **Interaction details:** the tuning monochord (fret length shows how simple the ratio is), the station drag chip ("69 % hears well") with hint spots, and the ring-out entry pinned at the column foot.

## If I could change one thing

**Make every plate look and behave like the Movement I plate.** Dark brushed metal, one lamp, sand that settles. Movement III breaks both halves of that at once: the sphere is a bright matte ball (issue 2), and the mode finder keeps the sand moving (issue 3). The hero of the last third of the game therefore looks like a generic 3D render covered in static. Give the sphere the plate's material, and let it change figure no more than once every eight seconds.
