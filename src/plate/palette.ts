// Plate colours. Every colour the renderer draws comes from a PlatePalette.
// Colours are CSS strings ('#rgb', '#rrggbb', '#rrggbbaa', 'rgb(...)', 'transparent')
// or sRGB float triples [r, g, b] (0..1), so DESIGN.md floats can be passed as-is.

export type PlateColor = string | readonly [number, number, number] | readonly [number, number, number, number];

export interface PlatePalette {
  /** Canvas backdrop around the plate. 'transparent' lets the page show through (the plate shadow stays). */
  background: PlateColor;
  /** The metal: base colour of the plate (blued steel, bronze...). */
  plate: PlateColor;
  /** The lamp's reflection on the metal and the machined edge highlight. */
  sheen: PlateColor;
  /** Sand, lit side. */
  sand: PlateColor;
  /** Sand, side away from the lamp (and grains in their own shadow). */
  sandShade: PlateColor;
  /** Where grains pile up: highlight on dense ridges and grain glints. */
  ridge: PlateColor;
  /** Vibration glow: antinode shimmer, bow contact, strike ring. Additive. */
  glow: PlateColor;
  /** The centre clamp (the nut on the post that holds the plate). */
  clamp: PlateColor;
}

/**
 * Presets mirroring the art director's tokens (src/ui/tokens.css, docs/DESIGN.md):
 * one light per movement. `workshop` is the default.
 */
export const PLATE_PALETTES = {
  // Redesign 2026-12-11: a coloured metal per stage with bright sand, so the plate reads as a
  // toy on the stage's colour instead of an object in a dark room.
  workshop: {
    background: '#255fdc',
    plate: '#1b2a4e',
    sheen: '#4c6cb3',
    sand: '#ffe9a6',
    sandShade: '#e8c66b',
    ridge: '#fff8dc',
    glow: '#ffd54a',
    clamp: '#ff9f0a',
  },
  earth: {
    background: '#138a52',
    plate: '#0f3a2d',
    sheen: '#2f8f6b',
    sand: '#f4ffe0',
    sandShade: '#c8e6a0',
    ridge: '#fffff0',
    glow: '#8dffbe',
    clamp: '#ffcc00',
  },
  sky: {
    background: '#1d2880',
    plate: '#121a44',
    sheen: '#3b4fb0',
    sand: '#dce8ff',
    sandShade: '#a9bef0',
    ridge: '#ffffff',
    glow: '#8fb8ff',
    clamp: '#bf5af2',
  },
  finale: {
    background: '#ec6b1f',
    plate: '#3b1608',
    sheen: '#b5541e',
    sand: '#ffe4b5',
    sandShade: '#f2b66b',
    ridge: '#fff6e5',
    glow: '#ffb15c',
    clamp: '#ff453a',
  },
} as const satisfies Record<string, PlatePalette>;

export const DEFAULT_PALETTE: PlatePalette = PLATE_PALETTES.workshop;

export const PALETTE_KEYS = ['background', 'plate', 'sheen', 'sand', 'sandShade', 'ridge', 'glow', 'clamp'] as const;
export type PaletteKey = (typeof PALETTE_KEYS)[number];

/** sRGB + alpha in 0..1. Unparseable input returns null. */
export function parseColor(c: PlateColor): [number, number, number, number] | null {
  if (Array.isArray(c)) {
    const a = c as readonly number[];
    if (a.length < 3) return null;
    return [clamp01(a[0]), clamp01(a[1]), clamp01(a[2]), a.length > 3 ? clamp01(a[3]) : 1];
  }
  if (typeof c !== 'string') return null;
  const s = c.trim().toLowerCase();
  if (s === 'transparent') return [0, 0, 0, 0];
  if (s.startsWith('#')) {
    const h = s.slice(1);
    const hex = (str: string) => parseInt(str, 16) / 255;
    if (h.length === 3 || h.length === 4) {
      const v = [...h].map((ch) => hex(ch + ch));
      return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1];
    }
    if (h.length === 6 || h.length === 8) {
      return [hex(h.slice(0, 2)), hex(h.slice(2, 4)), hex(h.slice(4, 6)), h.length === 8 ? hex(h.slice(6, 8)) : 1];
    }
    return null;
  }
  const m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const ch = (p: string) => (p.endsWith('%') ? parseFloat(p) / 100 : parseFloat(p) / 255);
    const al = parts[3] !== undefined ? (parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])) : 1;
    const out: [number, number, number, number] = [ch(parts[0]), ch(parts[1]), ch(parts[2]), al];
    return out.some((v) => !Number.isFinite(v)) ? null : (out.map(clamp01) as [number, number, number, number]);
  }
  return null;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function srgbToLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** Palette resolved to linear-light floats: 8 colours × 4 (rgb + alpha). */
export function resolvePalette(p: Partial<PlatePalette> | undefined, base: PlatePalette = DEFAULT_PALETTE, out = new Float32Array(32)): Float32Array {
  PALETTE_KEYS.forEach((k, i) => {
    const parsed = parseColor((p && p[k]) ?? base[k]) ?? parseColor(base[k]) ?? [0, 0, 0, 1];
    out[i * 4] = srgbToLinear(parsed[0]);
    out[i * 4 + 1] = srgbToLinear(parsed[1]);
    out[i * 4 + 2] = srgbToLinear(parsed[2]);
    out[i * 4 + 3] = parsed[3];
  });
  return out;
}
