// Figure-book thumbnails: drawn once per (figure, size bucket, colour, dpr) with the plate's own
// marching-squares drawing, then blitted into each cell's canvas. Never redrawn per frame.
//
// Memory (code review m11): sizes are quantised to 8 px buckets so a window drag does not mint a
// new set per pixel, the cache is a small LRU, and drawings in a colour no longer in use (the sand
// colour changes with the movement) are dropped as soon as a new colour arrives.
import { renderFigureThumbnail } from '../../../plate';
import type { Figure } from '../../../game';

const cache = new Map<string, HTMLCanvasElement>();
const MAX = 120;
const BUCKET = 8;
let liveColor = '';

/** The size thumbnails are drawn at for a cell `cssPx` wide: the next 8 px step up. */
export function thumbBucket(cssPx: number): number {
  return Math.max(BUCKET, Math.ceil(cssPx / BUCKET) * BUCKET);
}

export function thumbnail(f: Figure, key: string, cssPx: number, color: string, dpr: number): HTMLCanvasElement {
  if (color !== liveColor) {
    liveColor = color;
    for (const k of [...cache.keys()]) if (!k.endsWith(`|${color}|${dpr}`)) cache.delete(k);
  }
  const size = thumbBucket(cssPx);
  const k = `${key}|${size}|${color}|${dpr}`;
  const hit = cache.get(k);
  if (hit) {
    // least recently used goes first: move a hit to the back
    cache.delete(k);
    cache.set(k, hit);
    return hit;
  }
  const c = renderFigureThumbnail(f, size, { color, lineWidth: 1, outline: 0, padding: 0.5, dpr });
  cache.set(k, c);
  while (cache.size > MAX) {
    const first = cache.keys().next().value;
    if (first === undefined) break;
    cache.delete(first);
  }
  return c;
}

/** Copy a cached drawing into a cell's own canvas (a DOM node can only live in one place). */
export function blit(target: HTMLCanvasElement, src: HTMLCanvasElement): void {
  if (target.width !== src.width) target.width = src.width;
  if (target.height !== src.height) target.height = src.height;
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(src, 0, 0);
}
