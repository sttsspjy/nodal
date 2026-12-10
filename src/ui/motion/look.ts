// The light in the room: <html data-movement="1|2|3|finale">, and the crossfade between looks.
//
// DESIGN 2.3: "The change between movements is a 2.4 s crossfade of every token (interpolate in
// OKLab), started by the movement transition, never by a page reload." CSS transitions on hex
// custom properties interpolate in sRGB, so the crossfade is done here: every frame writes the
// OKLab mix of the old and new values as inline custom properties on <html>; at the end the
// attribute switches and the inline values are removed, so the stylesheet is the truth again.

import { tween, smooth } from './spring';

export type Look = '1' | '2' | '3' | 'finale';

const TOKENS = [
  'room', 'room-raised', 'room-sunk', 'hairline', 'ink', 'ink-2', 'ink-3', 'lamp', 'lamp-glow', 'sand',
  'plate-base', 'plate-sheen', 'plate-grain', 'plate-grain-shade', 'plate-ridge', 'plate-glow', 'plate-clamp',
] as const;

type RGBA = [number, number, number, number];

function parse(c: string): RGBA | null {
  const s = c.trim().toLowerCase();
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((ch) => ch + ch).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h, 16);
    if (h.length === 6) return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
    return [((n >>> 24) & 255) / 255, ((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean).map((p) => (p.endsWith('%') ? parseFloat(p) / 100 : parseFloat(p)));
  if (parts.length < 3 || parts.some((p) => !Number.isFinite(p))) return null;
  return [parts[0] / 255, parts[1] / 255, parts[2] / 255, parts[3] ?? 1];
}

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function toOklab([r, g, b, a]: RGBA): RGBA {
  const R = toLin(r), G = toLin(g), B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    a,
  ];
}

function fromOklab([L, A, Bb, a]: RGBA): string {
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * Bb, 3);
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * Bb, 3);
  const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * Bb, 3);
  const R = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const G = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const B = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const ch = (x: number) => Math.round(Math.max(0, Math.min(1, toSrgb(x))) * 255);
  return `rgb(${ch(R)} ${ch(G)} ${ch(B)} / ${Math.round(a * 1000) / 1000})`;
}

/** Token values of a look, read from the stylesheet (so tokens.css stays the one source). */
function readLook(look: Look): Record<string, RGBA> {
  const root = document.documentElement;
  const savedStyle = root.getAttribute('style');
  const savedLook = root.dataset.movement;
  root.removeAttribute('style');
  root.dataset.movement = look;
  const cs = getComputedStyle(root);
  const out: Record<string, RGBA> = {};
  for (const t of TOKENS) {
    const v = parse(cs.getPropertyValue(`--${t}`));
    if (v) out[t] = v;
  }
  if (savedStyle !== null) root.setAttribute('style', savedStyle);
  if (savedLook !== undefined) root.dataset.movement = savedLook;
  else delete root.dataset.movement;
  return out;
}

/** The values on screen right now (inline mid-crossfade values win). */
function readCurrent(): Record<string, RGBA> {
  const cs = getComputedStyle(document.documentElement);
  const out: Record<string, RGBA> = {};
  for (const t of TOKENS) {
    const v = parse(cs.getPropertyValue(`--${t}`));
    if (v) out[t] = v;
  }
  return out;
}

let current: Look | null = null;
let running: { stop(): void } | null = null;

export function currentLook(): Look | null {
  return current;
}

function setThemeColor(): void {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const v = getComputedStyle(document.documentElement).getPropertyValue('--room').trim();
  if (v) meta.setAttribute('content', v);
}

/** Switch the room's light. ms = 0 switches at once (load, debug jumps). */
export function setLook(look: Look, ms = 2400): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (current === look && !running) {
    root.dataset.movement = look;
    return;
  }
  if (current === null || ms <= 0) {
    running?.stop();
    running = null;
    root.removeAttribute('style');
    root.dataset.movement = look;
    current = look;
    setThemeColor();
    return;
  }
  const from = readCurrent();
  const to = readLook(look);
  const fromLab: Record<string, RGBA> = {};
  const toLab: Record<string, RGBA> = {};
  for (const t of TOKENS) {
    if (from[t] && to[t]) {
      fromLab[t] = toOklab(from[t]);
      toLab[t] = toOklab(to[t]);
    }
  }
  running?.stop();
  current = look;
  running = tween(
    ms,
    (k) => {
      for (const t in fromLab) {
        const a = fromLab[t], b = toLab[t];
        root.style.setProperty(`--${t}`, fromOklab([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]));
      }
    },
    smooth,
    () => {
      running = null;
      root.dataset.movement = look;
      root.removeAttribute('style');
      setThemeColor();
    },
  );
}
