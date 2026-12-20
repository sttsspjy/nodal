<script lang="ts">
  // A sheet (DESIGN 5.13): rises from the bottom of the score column (desktop) or the screen
  // (phone) with the sheet spring; height = content. Drag down to dismiss, with the release
  // velocity projected forward like a thrown object; Escape closes; focus is trapped inside and
  // returns to the opener. A scrim dims the score column only, never the plate.
  import { onMount, type Snippet } from 'svelte';
  import { game } from '../game.svelte';
  import { SpringValue } from '../motion/spring';
  import { isReduced } from '../motion/reduced';
  import { forceDock } from '../shell/dock';

  interface Props {
    label: string;
    /** The host sets this when the game closed the sheet from outside; the sheet animates out. */
    closing: boolean;
    /** Called once the sheet has left the screen. */
    onclosed: () => void;
    /** Whether Escape / drag / scrim may dismiss it. */
    dismissible?: boolean;
    children: Snippet;
  }

  let { label, closing, onclosed, dismissible = true, children }: Props = $props();

  let sheet: HTMLElement;
  let scrim: HTMLElement;
  let y: SpringValue | null = null;
  let height = 0;
  let leaving = false;
  let opener: HTMLElement | null = null;

  function paint(v: number) {
    const h = Math.max(1, height);
    const p = Math.max(0, Math.min(1, 1 - v / h));
    if (sheet) sheet.style.transform = `translate3d(0, ${Math.max(v, -40).toFixed(2)}px, 0)`;
    if (scrim) scrim.style.opacity = p.toFixed(3);
  }

  function measure() {
    const h = sheet ? sheet.getBoundingClientRect().height : 400;
    // Phone: off the bottom edge. Desktop: the card sits mid-screen, so it starts below the fold.
    height = game.ui.phone ? h + 32 : (window.innerHeight + h) / 2 + 24;
  }

  onMount(() => {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    measure();
    forceDock(true); // the dock ignores it on desktop
    if (isReduced()) {
      sheet.style.transform = 'none';
      sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    } else {
      y = new SpringValue(height, 'sheet', paint, 0.3);
      paint(height);
      y.to(0);
    }
    // Focus the sheet itself (no ring on a button the player has not chosen); Tab enters it,
    // Escape closes it.
    requestAnimationFrame(() => sheet?.focus({ preventScroll: true }));
    return () => {
      y?.stop();
      forceDock(false); // always: the phone may have rotated to desktop width meanwhile
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  });

  $effect(() => {
    if (closing) leave(0);
  });

  function leave(velocity: number) {
    if (leaving) return;
    leaving = true;
    if (game.ui.sheet) game.closeSheet();
    if (isReduced() || !y) {
      const a = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' });
      scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = () => onclosed();
      return;
    }
    measure();
    y.setParams('close');
    y.to(height, { velocity, onRest: () => onclosed() });
  }

  function dismiss() {
    if (dismissible) leave(0);
  }

  // ---- Focus trap and Escape
  function focusables(): HTMLElement[] {
    if (!sheet) return [];
    return Array.from(
      sheet.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dismiss();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = focusables();
    if (!list.length) {
      e.preventDefault();
      return;
    }
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (i < 0) {
      e.preventDefault();
      (e.shiftKey ? list[list.length - 1] : list[0]).focus();
    } else if (e.shiftKey && i === 0) {
      e.preventDefault();
      list[list.length - 1].focus();
    } else if (!e.shiftKey && i === list.length - 1) {
      e.preventDefault();
      list[0].focus();
    }
  }

  // ---- Drag to dismiss, with velocity projection
  let drag: { id: number; startY: number; last: number; lastT: number; v: number; base: number } | null = null;
  function onDown(e: PointerEvent) {
    if (!dismissible || leaving || isReduced() || !y) return;
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    if (t.closest('button, a, input, textarea, select, [role="slider"], [data-no-drag]')) return;
    drag = { id: e.pointerId, startY: e.clientY, last: e.clientY, lastT: performance.now(), v: 0, base: y.value };
    sheet.setPointerCapture(e.pointerId);
  }
  function onMove(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id || !y) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastT) / 1000;
    const inst = (e.clientY - drag.last) / dt;
    drag.v = drag.v * 0.6 + inst * 0.4;
    drag.last = e.clientY;
    drag.lastT = now;
    let d = drag.base + (e.clientY - drag.startY);
    if (d < 0) d = -Math.sqrt(-d) * 3; // rubber band upward
    y.set(d, 0);
  }
  function onUp(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id || !y) return;
    const v = performance.now() - drag.lastT > 80 ? 0 : drag.v;
    drag = null;
    // DESIGN 6.2: project the release like a thrown object (deceleration 0.998 per ms).
    const projected = y.value + (v * 0.998) / (1 - 0.998) / 1000;
    if (projected > height * 0.5) leave(v);
    else y.to(0, { velocity: v });
  }
</script>

<div class="scrim" bind:this={scrim} onclick={dismiss} aria-hidden="true"></div>
<div class="sheet-wrap">
  <div
    class="sheet"
    bind:this={sheet}
    role="dialog"
    aria-modal="true"
    aria-label={label}
    tabindex="-1"
    onkeydown={onKey}
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onUp}
    onpointercancel={onUp}
  >
    <span class="grabber" aria-hidden="true"></span>
    {@render children()}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-sheet) - 1);
    background: rgb(3 5 10 / 0.6);
  }
  .sheet-wrap {
    position: fixed;
    inset: 0;
    z-index: var(--z-sheet);
    display: grid;
    place-items: center;
    padding: 24px;
    pointer-events: none;
  }
  .sheet {
    pointer-events: auto;
    position: relative;
    width: min(460px, 100%);
    max-height: calc(100dvh - 48px);
    overflow-y: auto;
    padding: 28px 24px 22px;
    background: #111826;
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10), 0 30px 80px rgb(0 0 0 / 0.6);
    color: var(--label);
    border-radius: 28px;
    box-shadow: 0 24px 60px rgb(0 0 0 / 0.3);
    display: flex;
    flex-direction: column;
    touch-action: pan-x;
    will-change: transform;
    outline: none;
  }
  .grabber {
    display: none;
  }
  :global(.is-phone) .sheet-wrap {
    place-items: end stretch;
    padding: 0;
  }
  :global(.is-phone) .sheet {
    width: 100%;
    max-height: calc(100dvh - 60px - env(safe-area-inset-top));
    padding: 26px 20px calc(18px + env(safe-area-inset-bottom));
    border-radius: 28px 28px 0 0;
  }
  :global(.is-phone) .grabber {
    display: block;
    position: absolute;
    top: 8px;
    left: 50%;
    width: 40px;
    height: 5px;
    margin-left: -20px;
    border-radius: 3px;
    background: var(--sep);
  }
</style>
