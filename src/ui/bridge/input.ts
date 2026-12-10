// Bowing input: hold the pointer on the plate, or hold Space. The frame loop reads `bow.pressure`
// and passes it to G.setBow; the plate bridge reads the contact point.

import { game } from '../game.svelte';

export const bow = {
  pointer: false,
  key: false,
  /** Forced by window.__nodal.bow(true) for screenshots. */
  forced: false,
  /** Contact point in plate coords (the plate projects it to the nearest rim point). */
  x: -1,
  y: 0,
  get held(): boolean {
    return this.pointer || this.key || this.forced;
  },
  get pressure(): number {
    return this.held ? 1 : 0;
  },
};

/** Each mounted plate input registers its reset here (see releaseBow). */
const resets = new Set<() => void>();

/**
 * Let go of everything (the tab is hidden, the window lost focus): the key, the pointer and
 * any captured pointer id, so the next press is never swallowed by a pointerup that never came.
 */
export function releaseBow(): void {
  bow.key = false;
  bow.pointer = false;
  for (const r of resets) r();
}

/** Called whenever a bow starts (first bow ends the intro). */
let onStart: (() => void) | null = null;
export function onBowStart(fn: () => void): void {
  onStart = fn;
}

function started(): void {
  onStart?.();
}

/**
 * Pointer bowing on the plate's hit area. Pointer capture keeps the bow on while the finger
 * slides off the plate; the contact point follows it.
 */
export function plateInput(node: HTMLElement) {
  let id: number | null = null;
  const contact = (e: PointerEvent) => {
    const p = game.plate?.clientToPlate(e.clientX, e.clientY);
    if (p) {
      bow.x = Math.max(-1.2, Math.min(1.2, p.x));
      bow.y = Math.max(-1.2, Math.min(1.2, p.y));
    } else {
      const r = node.getBoundingClientRect();
      bow.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      bow.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    }
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (id !== null) return;
    id = e.pointerId;
    try {
      node.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety */
    }
    contact(e);
    bow.pointer = true;
    node.classList.add('is-bowing');
    e.preventDefault();
    started();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId === id) contact(e);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    bow.pointer = false;
    node.classList.remove('is-bowing');
  };
  const reset = () => {
    if (id !== null) {
      try {
        if (node.hasPointerCapture(id)) node.releasePointerCapture(id);
      } catch {
        /* already gone */
      }
    }
    id = null;
    node.classList.remove('is-bowing');
  };
  resets.add(reset);
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  node.addEventListener('lostpointercapture', up);
  // A long press on touch screens must not open the context menu.
  const ctx = (e: Event) => e.preventDefault();
  node.addEventListener('contextmenu', ctx);
  return {
    destroy() {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('lostpointercapture', up);
      node.removeEventListener('contextmenu', ctx);
      resets.delete(reset);
      bow.pointer = false;
    },
  };
}

function typingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

/**
 * Space bows anywhere, except while typing, while a sheet is open (its buttons own Space),
 * and on a control the player reached with the keyboard (Space presses it). A control that
 * only has focus because it was clicked does not swallow Space: the bow wins.
 */
export function installKeyboardBow(): () => void {
  const isBowKey = (e: KeyboardEvent) => e.code === 'Space' || e.key === ' ';
  const keydown = (e: KeyboardEvent) => {
    if (!isBowKey(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = document.activeElement;
    if (typingTarget(el)) return;
    if (game.ui.sheet) return;
    const plateFocused = el instanceof HTMLElement && el.dataset.plate === 'hit';
    const keyboardControl =
      el instanceof HTMLElement && el !== document.body && !plateFocused && el.matches(':focus-visible') &&
      // A container focused by script (tabindex -1: a sheet, the ceremony layer) is not a control.
      el.matches('button, [role="button"], [role="tab"], [role="switch"], [role="slider"], a[href], summary, [tabindex]:not([tabindex="-1"])');
    if (keyboardControl) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!bow.key) {
      bow.key = true;
      started();
    }
  };
  const keyup = (e: KeyboardEvent) => {
    if (!isBowKey(e)) return;
    if (bow.key) {
      bow.key = false;
      e.preventDefault();
    }
  };
  const blur = () => releaseBow();
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', blur);
  };
}
