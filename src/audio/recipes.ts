// Modal recipes for one-shot sounds (cues, strikes, bell and pulsar events).
// Ratios are relative to the pitch the sound is played at.
import type { ModalPartial, ModalRecipe } from './synth';
import type { VoiceId } from './types';

// Church-bell partials relative to the prime (strike note):
// hum (octave below), prime, minor-third tierce, quint, nominal (octave), then the upper series.
const BELL: ModalPartial[] = [
  { r: 0.5, a: 0.5, tau: 3.0 },
  { r: 1.0, a: 0.45, tau: 2.0, beat: 0.6 },
  { r: 1.2, a: 0.24, tau: 1.5 },
  { r: 1.5, a: 0.16, tau: 1.1 },
  { r: 2.0, a: 0.6, tau: 1.3, beat: 0.9 },
  { r: 2.5, a: 0.12, tau: 0.6 },
  { r: 2.67, a: 0.1, tau: 0.5 },
  { r: 4.0, a: 0.11, tau: 0.32 },
  { r: 5.33, a: 0.045, tau: 0.2 },
];

function pluck(): ModalPartial[] {
  const out: ModalPartial[] = [];
  for (let n = 1; n <= 8; n++) out.push({ r: n * (1 + 0.0004 * n * n), a: 1 / Math.pow(n, 1.25), tau: 1.3 / Math.pow(n, 0.6) });
  return out;
}

export const RECIPES = {
  // --- UI cues -------------------------------------------------------------
  // Three round-robin variants of a soft glass-marimba ping for 'buy'.
  ping1: { attack: 0.003, partials: [{ r: 1, a: 1, tau: 0.34 }, { r: 2, a: 0.1, tau: 0.16 }, { r: 3.98, a: 0.03, tau: 0.05 }] },
  ping2: { attack: 0.0035, partials: [{ r: 1, a: 1, tau: 0.4 }, { r: 2, a: 0.07, tau: 0.2 }, { r: 5.4, a: 0.014, tau: 0.035 }] },
  ping3: { attack: 0.003, partials: [{ r: 1, a: 1, tau: 0.3 }, { r: 2, a: 0.09, tau: 0.22 }, { r: 3, a: 0.035, tau: 0.09 }] },
  glassbell: {
    attack: 0.004,
    partials: [{ r: 1, a: 1, tau: 0.85, beat: 0.6 }, { r: 2, a: 0.2, tau: 0.45 }, { r: 3, a: 0.06, tau: 0.22 }, { r: 4.2, a: 0.02, tau: 0.1 }],
  },
  swell: { attack: 0.45, partials: [{ r: 1, a: 1, tau: 1.6 }, { r: 2, a: 0.22, tau: 1.0 }, { r: 0.5, a: 0.3, tau: 2.0 }] },
  tok: {
    attack: 0.002,
    partials: [{ r: 1, a: 1, tau: 0.07 }, { r: 2, a: 0.18, tau: 0.035 }, { r: 3.93, a: 0.06, tau: 0.012 }],
    noise: { a: 0.04, tau: 0.004, lp: 1200 },
    lp: 1500,
  },
  bell: { attack: 0.0015, partials: BELL, noise: { a: 0.03, tau: 0.005, lp: 3500 } },
  bellSoft: { attack: 0.018, partials: BELL, lp: 2400 },
  tick: {
    attack: 0.0015,
    partials: [{ r: 1, a: 0.9, tau: 0.032 }, { r: 2, a: 0.2, tau: 0.016 }, { r: 0.25, a: 0.5, tau: 0.05 }],
    noise: { a: 0.06, tau: 0.002, lp: 3000 },
    lp: 3200,
  },

  // --- strikes, one per voice ---------------------------------------------
  s_fork: { attack: 0.0012, partials: [{ r: 1, a: 1, tau: 2.2 }, { r: 6.27, a: 0.35, tau: 0.16 }, { r: 17.55, a: 0.05, tau: 0.035 }] },
  s_glass: {
    attack: 0.002,
    partials: [{ r: 1, a: 1, tau: 1.6, beat: 0.4 }, { r: 2.61, a: 0.28, tau: 0.7 }, { r: 4.94, a: 0.1, tau: 0.32 }, { r: 7.9, a: 0.04, tau: 0.14 }],
  },
  s_string: { attack: 0.0015, partials: pluck(), lp: 3500 },
  s_bowl: {
    attack: 0.003,
    partials: [{ r: 1, a: 1, tau: 3.4, beat: 1.1 }, { r: 2.71, a: 0.5, tau: 2.3, beat: 1.8 }, { r: 5.15, a: 0.22, tau: 1.3 }, { r: 8.4, a: 0.08, tau: 0.6 }],
  },
  s_pipe: {
    attack: 0.012,
    partials: [{ r: 1, a: 1, tau: 0.5 }, { r: 2, a: 0.45, tau: 0.35 }, { r: 3, a: 0.25, tau: 0.24 }, { r: 4, a: 0.12, tau: 0.15 }],
    noise: { a: 0.12, tau: 0.035, lp: 1800 },
  },
  s_bell: { attack: 0.0015, partials: BELL, noise: { a: 0.03, tau: 0.005, lp: 3500 } },
  s_choir: {
    attack: 0.035,
    partials: [{ r: 1, a: 0.9, tau: 0.6 }, { r: 2, a: 0.5, tau: 0.45 }, { r: 3, a: 0.35, tau: 0.35 }, { r: 4, a: 0.22, tau: 0.3 }, { r: 5, a: 0.1, tau: 0.25 }],
    lp: 1500,
  },
  s_nave: { attack: 0.0015, partials: [{ r: 1, a: 0.25, tau: 0.06 }], noise: { a: 1, tau: 0.03, lp: 900 } },
  s_whale: { attack: 0.06, partials: [{ r: 1, a: 1, tau: 1.1 }, { r: 2, a: 0.35, tau: 0.8 }, { r: 3, a: 0.12, tau: 0.5 }] },
  s_storm: { attack: 0.004, partials: [{ r: 1, a: 0.25, tau: 0.8 }], noise: { a: 1, tau: 0.8, lp: 260 } },
  s_earth: { attack: 0.005, partials: [{ r: 1, a: 1, tau: 1.4 }, { r: 2, a: 0.45, tau: 0.8 }, { r: 3, a: 0.15, tau: 0.4 }] },
  s_sun: { attack: 0.08, partials: [{ r: 1, a: 1, tau: 2.2, beat: 0.5 }, { r: 2, a: 0.3, tau: 1.5, beat: 0.8 }, { r: 0.5, a: 0.4, tau: 2.6 }] },
  s_pulsar: {
    attack: 0.0012,
    partials: [{ r: 1, a: 0.9, tau: 0.032 }, { r: 2, a: 0.2, tau: 0.016 }, { r: 0.25, a: 0.5, tau: 0.05 }],
    noise: { a: 0.12, tau: 0.002, lp: 4000 },
    lp: 3800,
  },
  s_perseus: { attack: 0.012, partials: [{ r: 1, a: 1, tau: 3.0 }, { r: 2, a: 0.7, tau: 2.2 }, { r: 4, a: 0.2, tau: 1.0 }] },
  s_first: {
    attack: 0.02,
    partials: [{ r: 1, a: 1, tau: 3 }, { r: 2, a: 0.5, tau: 2.5 }, { r: 3, a: 0.2, tau: 1.5 }, { r: 4, a: 0.15, tau: 1.2 }, { r: 0.5, a: 0.4, tau: 3.5 }],
  },
} satisfies Record<string, ModalRecipe>;

export type RecipeKey = keyof typeof RECIPES;

export const STRIKE_RECIPE: Record<VoiceId, RecipeKey> = {
  fork: 's_fork', glass: 's_glass', string: 's_string', bowl: 's_bowl', pipe: 's_pipe', bell: 's_bell',
  choir: 's_choir', nave: 's_nave', whale: 's_whale', storm: 's_storm', earth: 's_earth',
  sun: 's_sun', pulsar: 's_pulsar', perseus: 's_perseus', first: 's_first',
};
