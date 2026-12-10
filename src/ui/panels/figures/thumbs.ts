// Figure-book thumbnails: drawn once per (figure, size, colour, dpr) with the plate's own
// marching-squares drawing, then blitted into each cell's canvas. Never redrawn per frame.
import { renderFigureThumbnail } from '../../../plate';
import type { Figure } from '../../../game';

const cache = new Map<string, HTMLCanvasElement>();
const MAX = 480;

export function thumbnail(f: Figure, key: string, cssPx: number, color: string, dpr: number): HTMLCanvasElement {
  const k = `${key}|${cssPx}|${color}|${dpr}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const c = renderFigureThumbnail(f, cssPx, { color, lineWidth: 1, outline: 0, padding: 0.5, dpr });
  cache.set(k, c);
  if (cache.size > MAX) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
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
