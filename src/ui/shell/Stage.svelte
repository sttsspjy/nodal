<script lang="ts">
  // The stage: the plate and its caption (DESIGN 5.1). Nothing ever sits on the plate except
  // the figure-book ghost and the Earth's listening stations, both drawn by the plate's light.
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { renderFigureThumbnail } from '../../plate';
  import { game } from '../game.svelte';
  import { attachPlate, detachPlate } from '../bridge/plate';
  import { plateInput } from '../bridge/input';
  import { currentLook } from '../motion/look';
  import { tween, easeOut } from '../motion/spring';
  import { isReduced } from '../motion/reduced';
  import { installDock } from './dock';
  import Caption from './Caption.svelte';
  import StationsLayer from '../movement/StationsLayer.svelte';
  import { onFrame } from '../loop';
  import { bow } from '../bridge/input';

  let sentinel: HTMLDivElement;
  let slot: HTMLDivElement;
  let float: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let ghostBox: HTMLDivElement;
  let fallbackBox: HTMLDivElement | undefined = $state();

  const showStations = $derived.by(() => {
    game.v;
    return game.s.features.includes('stations') && game.s.movement >= 2;
  });

  // The bow arm (DESIGN 13.7): a 2 × 44 px bow-hair mark resting on the plate's left edge at
  // mid-height, in lamp at 0.25 + 0.5 × arm; it trembles ±0.5 px at 9 Hz (stick-slip) and goes to
  // full lamp while the player bows too.
  let armMark: HTMLDivElement;
  const arm = $derived.by(() => {
    game.v;
    return game.s.upgrades.some((u) => u.startsWith('arm')) ? G.bowView(game.s).arm : 0;
  });
  onMount(() =>
    onFrame((f) => {
      if (!armMark) return;
      const a = arm;
      if (a <= 0 || (game.ui.ceremony && game.ui.ceremony.kind !== 'finale')) {
        if (armMark.style.opacity !== '0') armMark.style.opacity = '0';
        return;
      }
      const o = bow.held ? 1 : 0.25 + 0.5 * a;
      armMark.style.opacity = o.toFixed(3);
      const dx = game.ui.reducedMotion ? 0 : 0.5 * Math.sin((f.now / 1000) * 2 * Math.PI * 9);
      armMark.style.transform = `translateX(${dx.toFixed(2)}px)`;
    }),
  );

  onMount(() => {
    attachPlate(canvas, currentLook() ?? '1');
    const undock = installDock({ sentinel, slot, float });
    return () => {
      undock();
      detachPlate();
    };
  });

  // WebGL missing: a still drawing of the current figure stands in for the plate.
  $effect(() => {
    if (!game.ui.plateError || !fallbackBox) return;
    game.v;
    const f = G.currentFigure(game.s);
    const key = G.figureKey(f);
    untrack(() => {
      if (fallbackBox!.dataset.key === key) return;
      fallbackBox!.dataset.key = key;
      const size = fallbackBox!.clientWidth || 300;
      const sand = getComputedStyle(document.documentElement).getPropertyValue('--sand').trim() || '#e9dcc3';
      const c = renderFigureThumbnail(f, size, { color: sand, lineWidth: Math.max(1.5, size / 260), outline: 0, padding: 0 });
      c.style.width = c.style.height = '100%';
      fallbackBox!.replaceChildren(c);
    });
  });

  // Figure-book ghost (DESIGN 5.11): the lines in lamp at 30 % over the plate for 3 s, then gone.
  let ghostTimer = 0;
  let ghostFade: { stop(): void } | null = null;
  $effect(() => {
    const f = game.ui.ghostFigure;
    untrack(() => showGhost(f));
  });

  function showGhost(f: G.Figure | null) {
    clearTimeout(ghostTimer);
    ghostFade?.stop();
    if (!f) {
      fadeGhost(0, () => ghostBox?.replaceChildren());
      return;
    }
    const size = ghostBox.clientWidth || 600;
    const lamp = getComputedStyle(document.documentElement).getPropertyValue('--lamp').trim() || '#f4d7a6';
    const c = renderFigureThumbnail(f, size, { color: lamp, lineWidth: Math.max(1.5, size / 300), outline: 0, padding: 0 });
    c.style.width = c.style.height = '100%';
    ghostBox.replaceChildren(c);
    ghostBox.style.opacity = '0';
    fadeGhost(1);
    ghostTimer = window.setTimeout(() => {
      if (game.ui.ghostFigure === f) game.ui.ghostFigure = null;
    }, 3000);
  }

  function fadeGhost(to: number, done?: () => void) {
    if (!ghostBox) return;
    const from = parseFloat(ghostBox.style.opacity || '0');
    if (isReduced()) {
      ghostBox.style.opacity = String(to);
      done?.();
      return;
    }
    ghostFade = tween(to > from ? 280 : 700, (t) => (ghostBox.style.opacity = String(from + (to - from) * t)), easeOut, done);
  }
</script>

<div class="plate-sentinel" bind:this={sentinel} aria-hidden="true"></div>
<div class="plate-slot" bind:this={slot}>
  <div class="plate-float" bind:this={float}>
    <canvas class="plate-canvas" bind:this={canvas} aria-hidden="true"></canvas>
    {#if game.ui.plateError}
      <div class="plate-fallback" bind:this={fallbackBox} aria-hidden="true"></div>
    {/if}
    <div class="ghost" bind:this={ghostBox} aria-hidden="true"></div>
    <div class="arm-mark" bind:this={armMark} aria-hidden="true"></div>
    <div
      class="plate-hit"
      data-plate="hit"
      role="button"
      tabindex="0"
      aria-label="Bow the plate. Hold Space."
      use:plateInput
    ></div>
    {#if showStations}
      <div class="stations"><StationsLayer /></div>
    {/if}
  </div>
</div>
<Caption />

<style>
  .plate-sentinel {
    height: 0;
  }
  .plate-slot {
    position: relative;
    width: var(--plate);
    height: var(--plate);
    z-index: var(--z-plate);
  }
  .plate-float {
    position: absolute;
    inset: 0;
    transform-origin: 100% 0;
  }
  .plate-canvas {
    position: absolute;
    /* The canvas is 1.2 × the plate: the margin holds the plate's own shadow and the bow halo. */
    left: -10%;
    top: -10%;
    width: 120%;
    height: 120%;
    display: block;
    pointer-events: none;
  }
  .plate-fallback {
    position: absolute;
    inset: 0;
    background: var(--plate-base);
    border-radius: var(--r-plate);
    box-shadow: var(--shadow-plate);
  }
  .ghost {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
  }
  .ghost :global(canvas) {
    display: block;
    opacity: 0.3;
  }
  .arm-mark {
    position: absolute;
    left: -4px;
    top: calc(50% - 22px);
    width: 2px;
    height: 44px;
    border-radius: 1px;
    background: var(--lamp);
    opacity: 0;
    pointer-events: none;
  }
  .plate-hit {
    position: absolute;
    inset: 0;
    border-radius: var(--r-plate);
    cursor: grab;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .plate-hit:global(.is-bowing) {
    cursor: grabbing;
  }
  .plate-hit:focus-visible {
    outline: 2px solid var(--c-focus);
    outline-offset: 3px;
  }
  .stations {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  /* Phone: the slot sticks at the dock line; the float scales toward the top right. */
  :global(.is-phone) .plate-sentinel {
    height: 16px;
    order: 3;
  }
  :global(.is-phone) .plate-slot {
    order: 3;
    position: sticky;
    top: calc(env(safe-area-inset-top, 0px) + 10px);
    z-index: calc(var(--z-tabbar) - 2);
    pointer-events: none;
  }
  :global(.is-phone) .plate-float {
    pointer-events: auto;
    will-change: transform;
  }
</style>
