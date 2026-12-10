// Figure-book drawings: the ideal nodal lines of a figure as crisp anti-aliased strokes
// on a transparent canvas. Works without a Plate instance (and without WebGL).

import { nodalSegments, normalizeFigure, DEFAULT_SPHERE_VIEW, type Figure } from './field';
import { DEFAULT_PALETTE, parseColor, type PlateColor } from './palette';
import type { ThumbnailOptions } from './types';

function cssColor(c: PlateColor, fallback: PlateColor): string {
  const p = parseColor(c) ?? parseColor(fallback) ?? [1, 1, 1, 1];
  return `rgba(${Math.round(p[0] * 255)}, ${Math.round(p[1] * 255)}, ${Math.round(p[2] * 255)}, ${p[3]})`;
}

/** Draw the figure's nodal lines. sizePx is the CSS size; the bitmap is sizePx × dpr. */
export function renderFigureThumbnail(f: Figure, sizePx: number, opts: ThumbnailOptions = {}): HTMLCanvasElement {
  const fig = normalizeFigure(f);
  const dpr = Math.min(3, Math.max(1, opts.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)));
  const css = Math.max(8, sizePx);
  const W = Math.round(css * dpr);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = W;
  canvas.style.width = `${css}px`;
  canvas.style.height = `${css}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const lw = (opts.lineWidth ?? Math.max(1, css / 90)) * dpr;
  const pad = (opts.padding ?? (opts.lineWidth ?? Math.max(1, css / 90)) * 1.5) * dpr;
  const S = W - 2 * pad;
  const color = cssColor(opts.color ?? DEFAULT_PALETTE.sand, DEFAULT_PALETTE.sand);
  const outline = opts.outline ?? 0.32;
  const res = opts.resolution ?? Math.max(64, Math.min(256, Math.round(css * dpr * 0.6)));
  const X = (x: number) => pad + (x * 0.5 + 0.5) * S;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;

  if (outline > 0) {
    ctx.save();
    ctx.globalAlpha = outline;
    ctx.lineWidth = Math.max(1, lw * 0.75);
    ctx.beginPath();
    if (fig.shape === 'square') {
      const r = Math.min(3 * dpr, S * 0.02);
      ctx.roundRect(pad, pad, S, S, r);
    } else {
      ctx.arc(W / 2, W / 2, S / 2, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  // clip to the plate so marching squares never draws past the rim
  ctx.beginPath();
  if (fig.shape === 'square') ctx.rect(pad - lw, pad - lw, S + 2 * lw, S + 2 * lw);
  else ctx.arc(W / 2, W / 2, S / 2 + lw * 0.25, 0, Math.PI * 2);
  ctx.clip();
  const segs = nodalSegments(fig, res, DEFAULT_SPHERE_VIEW);
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i < segs.length; i += 4) {
    ctx.moveTo(X(segs[i]), X(segs[i + 1]));
    ctx.lineTo(X(segs[i + 2]), X(segs[i + 3]));
  }
  ctx.stroke();
  ctx.restore();
  return canvas;
}
