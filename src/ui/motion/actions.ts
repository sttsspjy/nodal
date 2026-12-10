// Svelte actions for the small, always-present motions: press springs and rolling numbers.

import { SpringValue } from './spring';
import { isReduced } from './reduced';
import { num, count, type NumMode } from '../format';

/**
 * Press spring (DESIGN 6.1): scale 1 → `scale` while held, back on release. Interruptible:
 * a quick tap dips a little and returns from wherever it got to.
 */
export function press(node: HTMLElement, opts: { scale?: number; disabled?: boolean } = {}) {
  let o = opts;
  const s = new SpringValue(1, 'press', (x) => {
    node.style.transform = Math.abs(x - 1) < 1e-4 ? '' : `scale(${x.toFixed(4)})`;
  }, 1e-4);
  const down = () => {
    if (o.disabled || isReduced()) return;
    s.to(o.scale ?? 0.97);
  };
  const up = () => s.to(1);
  const onPointerDown = (e: PointerEvent) => {
    if (e.button === 0) down();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target === node) down();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') up();
  };
  node.addEventListener('pointerdown', onPointerDown);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointerleave', up);
  node.addEventListener('pointercancel', up);
  node.addEventListener('keydown', onKeyDown);
  node.addEventListener('keyup', onKeyUp);
  node.addEventListener('blur', up);
  return {
    update(next: { scale?: number; disabled?: boolean } = {}) {
      o = next;
    },
    destroy() {
      s.stop();
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointerleave', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('keydown', onKeyDown);
      node.removeEventListener('keyup', onKeyUp);
      node.removeEventListener('blur', up);
    },
  };
}

export interface RollOptions {
  value: number;
  /** 'long' | 'short' number, or 'count' (owned counts: integers). */
  as?: NumMode | 'count';
  /** Prefix text (e.g. '+'). */
  prefix?: string;
}

/**
 * A number that rolls to each new value with the number spring (critically damped, never
 * overshoots a real number). Writes the element's HTML directly, only when the text changes.
 */
export function roll(node: HTMLElement, opts: RollOptions) {
  let o = opts;
  let lastHtml = '';
  const render = (x: number) => {
    const v = o.as === 'count' ? Math.round(x) : x;
    const html = (o.prefix ?? '') + (o.as === 'count' ? count(v) : num(v, o.as ?? 'short'));
    if (html !== lastHtml) {
      node.innerHTML = html;
      lastHtml = html;
    }
  };
  const s = new SpringValue(o.value, 'number', render, 1e-3);
  render(o.value);
  return {
    update(next: RollOptions) {
      const prev = o;
      o = next;
      if (next.value === s.target && next.as === prev.as && next.prefix === prev.prefix) return;
      if (!Number.isFinite(next.value)) {
        s.snap(0);
        return;
      }
      // Rolling across many orders of magnitude reads as noise: jump when the ratio is huge.
      const from = s.value;
      const big = Math.max(Math.abs(from), Math.abs(next.value));
      const small = Math.min(Math.abs(from), Math.abs(next.value));
      if (big > 0 && small > 0 && big / small > 1e6) s.snap(next.value);
      else s.to(next.value);
      if (!s.moving) render(next.value);
    },
    destroy() {
      s.stop();
    },
  };
}
