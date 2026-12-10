// The phone tab bar's drawn icons (DESIGN 9): 24 px grid, 1.4 px stroke, round caps, no fill.
// Each is drawn from the game's own pictures.

function lissajous(p: number, q: number, size: number, phase: number, steps: number, ox: number, oy: number): string {
  const r = size / 2 - 1.5;
  let d = '';
  for (let k = 0; k <= steps; k++) {
    const t = (k / steps) * 2 * Math.PI;
    const x = ox + size / 2 + r * Math.sin(p * t + phase);
    const y = oy + size / 2 + r * Math.sin(q * t);
    d += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
  }
  return d;
}

function stringMode(n: number, w: number, h: number, ox: number, oy: number): string {
  const steps = 96;
  let up = '';
  let down = '';
  for (let k = 0; k <= steps; k++) {
    const x = ox + (k / steps) * w;
    const y = Math.sin((n * Math.PI * k) / steps) * (h / 2 - 1);
    up += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + (oy + h / 2 - y).toFixed(2);
    down += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + (oy + h / 2 + y).toFixed(2);
  }
  return up + down;
}

/** A chirp: the frequency falls across the width (about two octaves), so the period lengthens. */
function descent(): string {
  let d = '';
  const steps = 160;
  const k = Math.log(3.2); // f(u) = f0 · 3.2^(−u)
  const cycles = 2.75;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = 2.5 + u * 19;
    const phase = (2 * Math.PI * cycles * (1 - Math.exp(-k * u))) / (1 - Math.exp(-k));
    const y = 12 - 6 * Math.sin(phase);
    d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
  }
  return d;
}

export const ICONS: Record<string, string> = {
  // a tuning fork: two tines joined in a U, one stem
  voices: '<path d="M9 3v8a3 3 0 0 0 6 0V3M12 14v7"/>',
  // the Lissajous figure of a fifth (3 : 2)
  tuning: `<path d="${lissajous(3, 2, 20, Math.PI / 2, 200, 2, 2)}"/>`,
  // a string vibrating in its 3rd harmonic: three loops
  overtones: `<path d="${stringMode(3, 18, 12, 3, 6)}"/>`,
  // a square with both diagonals and a circle: the simplest Chladni figure
  figures: '<rect x="3.5" y="3.5" width="17" height="17" rx="1"/><path d="M3.5 3.5l17 17M20.5 3.5l-17 17"/><circle cx="12" cy="12" r="4.2"/>',
  // the station marker as it sits on the plate: a ring (its progress) around a centre dot
  stations: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.3"/><path d="M12 2.2v1.6"/>',
  // a chirp: a wave whose period lengthens to the right, the fundamental sinking by octaves
  depth: `<path d="${descent()}"/>`,
};
