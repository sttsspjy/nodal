// The resonance readout's displayed value, computed once per frame for every view of it
// (the big readout, the phone's docked readout).
//
// DESIGN 5.4: continuous income is written directly each frame (no spring, no lag); discrete
// jumps (a purchase, offline gains, a reset) roll with the number spring. So the display is
// `true + lag`, and only the lag springs: a jump of D adds −D to the lag, which rolls to 0.
// During a ceremony (ring out, rest, descent) the number holds still; afterwards it rolls.

import { game } from '../game.svelte';
import { onFrame } from '../loop';
import { Spring, springParams } from '../motion/spring';
import { isReduced } from '../motion/reduced';

export const readout = {
  /** The value to show this frame. */
  shown: 0,
  /** Resonance per second right now (includes bowing). */
  rate: 0,
};

let spring: Spring | null = null;
let frozen: number | null = null;
let real = 0;
let lastT = 0;

onFrame((f) => {
  const s = game.s;
  if (!spring) spring = new Spring(0, springParams('number'), 1e-9);
  const dtReal = lastT ? Math.min(0.1, (f.now - lastT) / 1000) : 0;
  lastT = f.now;
  real = s.resonance;
  const cer = game.ui.ceremony;
  if (cer && cer.kind !== 'finale') {
    if (frozen === null) frozen = readout.shown;
    // Hold the number where it was; when the ceremony ends the lag rolls to 0 (the reset or
    // the gain arrives as one discrete jump, DESIGN 6.3).
    spring.snap(frozen - real);
    spring.target = 0;
  } else {
    if (frozen !== null) frozen = null;
    if (f.discrete !== 0 && Number.isFinite(f.discrete)) spring.shift(-f.discrete);
    if (isReduced()) spring.snap(0);
    else {
      spring.step(dtReal);
      // Close enough to be invisible in the long format: stop rolling.
      if (Math.abs(spring.x) <= Math.max(0.5, real * 2e-5) && Math.abs(spring.v) < Math.max(5, real * 1e-4)) spring.snap(0);
    }
  }
  const v = real + spring.value;
  readout.shown = Math.max(0, v);
  readout.rate = f.rates.total;
});
