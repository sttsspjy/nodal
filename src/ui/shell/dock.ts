// Phone plate dock (DESIGN 4.4). The one piece of layout engineering that matters.
//
// The plate's slot is `position: sticky` at the dock line, so the browser pins it without any
// script lag. While pinned, the plate scales (transform, origin top right) from full width down
// to a 64 px square, and its bottom edge rises exactly as fast as the page scrolls: the caption
// below stays glued to it (scroll-linked 1:1). When scrolling stops between the two states the
// page settles to the nearer one with the plate spring. A sheet docks the plate by force.

import { game } from '../game.svelte';
import { SpringValue } from '../motion/spring';
import { isReduced } from '../motion/reduced';

export const DOCK_SIZE = 64;

interface DockEls {
  sentinel: HTMLElement;
  slot: HTMLElement;
  float: HTMLElement;
}

export function installDock(els: DockEls): () => void {
  const { sentinel, slot, float } = els;
  let enabled = false;
  let touching = false;
  let idleTimer = 0;
  let settling: SpringValue | null = null;
  let forced = 0;
  let lastP = -1;
  let lastTransform = '';

  const forcer = new SpringValue(0, 'plate', (v) => {
    forced = v;
    update();
  });
  registerForceDock((on) => {
    if (enabled) forcer.to(on ? 1 : 0);
    else forcer.snap(0);
  });

  function dockTop(): number {
    const t = parseFloat(getComputedStyle(slot).top);
    return Number.isFinite(t) ? t : 10;
  }

  function measure() {
    const size = slot.offsetHeight || 1;
    const top = dockTop();
    const natural = sentinel.getBoundingClientRect().bottom;
    const past = top - natural; // px scrolled past the sticking point
    const range = Math.max(1, size - DOCK_SIZE);
    return { size, top, natural, past, range, pScroll: Math.max(0, Math.min(1, past / range)) };
  }

  function update() {
    if (!enabled) return;
    const m = measure();
    const p = Math.max(m.pScroll, forced);
    const scale = 1 - p * (1 - DOCK_SIZE / m.size);
    // A forced dock lifts the plate from wherever the page is to the dock line.
    const ty = forced > 0 ? (m.top - Math.max(m.top, m.natural)) * forced : 0;
    const tr = p <= 0 && ty === 0 ? '' : `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(5)})`;
    if (tr !== lastTransform) {
      float.style.transform = tr;
      lastTransform = tr;
    }
    const pr = Math.round(p * 100) / 100;
    if (pr !== lastP) {
      lastP = pr;
      game.ui.dock = pr;
    }
  }

  function settle() {
    if (!enabled || touching || forced > 0) return;
    const m = measure();
    if (m.pScroll <= 0.01 || m.pScroll >= 0.99) return;
    const y0 = window.scrollY - m.past; // scroll position where docking starts
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const target = Math.min(maxY, m.pScroll > 0.5 ? y0 + m.range : y0);
    if (isReduced()) {
      window.scrollTo(0, target);
      return;
    }
    settling?.stop();
    settling = new SpringValue(window.scrollY, 'plate', (y) => window.scrollTo(0, y), 0.3);
    settling.to(target, { onRest: () => (settling = null) });
  }

  function cancelSettle() {
    settling?.stop();
    settling = null;
  }

  const onScroll = () => {
    update();
    if (settling) return;
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(settle, 140);
  };
  const onTouchStart = () => {
    touching = true;
    cancelSettle();
  };
  const onTouchEnd = () => {
    touching = false;
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(settle, 140);
  };

  function enable(on: boolean) {
    if (on === enabled) return;
    enabled = on;
    // Rotating with a sheet open must not leave the plate force-docked afterwards: the forced
    // dock follows whether a sheet is open now.
    const f = on && game.ui.sheet ? 1 : 0;
    forcer.snap(f);
    forced = f;
    if (!on) {
      float.style.transform = '';
      lastTransform = '';
      game.ui.dock = 0;
      lastP = -1;
    } else update();
  }

  const mq = matchMedia('(max-width: 640px)');
  const onMq = () => enable(mq.matches);
  mq.addEventListener('change', onMq);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });
  window.addEventListener('wheel', cancelSettle, { passive: true });
  const ro = new ResizeObserver(update);
  ro.observe(slot);
  enable(mq.matches);

  return () => {
    mq.removeEventListener('change', onMq);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', update);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    window.removeEventListener('wheel', cancelSettle);
    ro.disconnect();
    cancelSettle();
    forcer.stop();
    clearTimeout(idleTimer);
  };
}

let forceFn: ((on: boolean) => void) | null = null;

/** Dock the plate regardless of scroll (phone sheets). */
export function forceDock(on: boolean): void {
  forceFn?.(on);
}

export function registerForceDock(fn: (on: boolean) => void): void {
  forceFn = fn;
}
