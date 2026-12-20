<script lang="ts">
  // The world and the plate in it. The world (src/ui/world) draws the workshop, the Earth or
  // space behind the whole screen and puts the plate where its camera says; the plate box below
  // follows the plate on screen and carries the hit area, the number pops and the stations.
  // Hold the plate (or Space) to play.
  import { onMount, untrack } from 'svelte';
  import { World } from '../world/world';
  import * as G from '../../game';
  import { renderFigureThumbnail } from '../../plate';
  import { game } from '../game.svelte';
  import { attachPlate, detachPlate } from '../bridge/plate';
  import { plateInput, bow } from '../bridge/input';
  import { currentLook } from '../motion/look';
  import { tween, easeOut } from '../motion/spring';
  import { isReduced } from '../motion/reduced';
  import { onFrame } from '../loop';
  import { short } from '../copy';
  import { inSpotlight } from '../fx';
  import Icon from '../Icon.svelte';
  import StationsLayer from '../movement/StationsLayer.svelte';

  let box: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let root: HTMLDivElement;
  let sceneEl: HTMLCanvasElement;
  let lightsEl: HTMLCanvasElement;
  let labelsEl: HTMLDivElement;
  let ghostBox: HTMLDivElement;
  let pops: HTMLDivElement;
  let hit: HTMLDivElement;
  let fallbackBox: HTMLDivElement | undefined = $state();

  const showStations = $derived.by(() => {
    game.v;
    return game.s.features.includes('stations') && game.s.movement >= 2;
  });

  onMount(() => {
    attachPlate(canvas, currentLook() ?? '1');
    const slot = document.querySelector<HTMLElement>('[data-world-slot]') ?? root;
    const world = new World({ root, scene: sceneEl, lights: lightsEl, plateCanvas: canvas, plateBox: box, hit, labels: labelsEl, slot });
    return () => {
      world.destroy();
      detachPlate();
    };
  });

  // ---- The prompt and the auto-play chip.
  let holding = $state(false);
  /** A new pattern is drawing itself: everything else on the plate holds still. */
  let spot = $state(false);
  const hint = $derived.by(() => {
    game.v;
    const s = game.s;
    const r = G.production(s);
    const voices = r.voiceTotal;
    const bv = G.bowView(s);
    const arm = s.upgrades.some((u) => u.startsWith('arm')) ? bv.arm : 0;
    let bonus = '';
    if (voices > 0 && bv.full > 0) {
      const extra = bv.full / voices;
      bonus = extra < 1 ? `+${Math.round(extra * 100)}%` : `×${Math.round((1 + extra) * 10) / 10}`;
    }
    return { first: !game.ui.bowHintDone, bonus, arm, movement: s.movement };
  });

  // ---- Holding: the plate presses in, a ring spreads from the finger, the sand jumps there,
  // and every half second the notes earned since the last pop float up as one whole number.
  // Not holding: a smaller pop every 1.5 s at a random spot.
  let since = 0;
  let sincePop = 0;
  let acc = 0;
  let px = 0.5;
  let py = 0.5;
  function pointerAt(e: PointerEvent) {
    const r = box.getBoundingClientRect();
    px = (e.clientX - r.left) / r.width;
    py = (e.clientY - r.top) / r.height;
  }
  /** Where the plate is being played, as fractions of the plate box. */
  function contact(): [number, number] {
    if (bow.pointer) return [px, py];
    return [0.5, 0.5];
  }
  function onDown(e: PointerEvent) {
    pointerAt(e);
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ripple(px, py, true);
    game.plate?.kick(0.35, ...plateXY(px, py));
    since = 0.2;
  }
  function ripple(x: number, y: number, strong: boolean) {
    if (!pops || isReduced()) return;
    const el = document.createElement('span');
    el.className = strong ? 'ring strong' : 'ring';
    el.style.left = `${(x * 100).toFixed(2)}%`;
    el.style.top = `${(y * 100).toFixed(2)}%`;
    pops.appendChild(el);
    const a = el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 1 },
        { transform: `translate(-50%, -50%) scale(${strong ? 1.0 : 0.8})`, opacity: 0.85, offset: 0.5 },
        { transform: `translate(-50%, -50%) scale(${strong ? 1.6 : 1.25})`, opacity: 0 },
      ],
      { duration: strong ? 760 : 680, easing: 'cubic-bezier(.15,.7,.3,1)' },
    );
    a.onfinish = () => el.remove();
  }
  function spawn(text: string, x: number, y: number, size: 'big' | 'small') {
    if (!pops) return;
    const el = document.createElement('span');
    el.className = `pop ${size}`;
    el.textContent = text;
    el.style.left = `${(x * 100).toFixed(2)}%`;
    el.style.top = `${(y * 100).toFixed(2)}%`;
    pops.appendChild(el);
    if (isReduced()) {
      const a = el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 800, easing: 'linear' });
      a.onfinish = () => el.remove();
      return;
    }
    const dx = (Math.random() - 0.5) * 40;
    const rise = size === 'big' ? 110 : 56;
    const a = el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.2}px), calc(-50% - 18px)) scale(1.18)`, opacity: 1, offset: 0.14 },
        { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% - ${rise * 0.8}px)) scale(1)`, opacity: 1, offset: 0.82 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% - ${rise}px)) scale(0.96)`, opacity: 0 },
      ],
      { duration: size === 'big' ? 1150 : 1300, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
    a.onfinish = () => el.remove();
  }
  /** Whole numbers where the amount allows: the fraction carries over to the next pop. */
  function takeWhole(): string | null {
    if (acc >= 1) {
      const whole = acc < 1e6 ? Math.floor(acc) : acc;
      acc -= whole;
      return `+${short(whole)}`;
    }
    return null;
  }
  onMount(() =>
    onFrame((f) => {
      const held = bow.held;
      if (held !== holding) holding = held;
      const q = inSpotlight();
      if (q !== spot) spot = q;
      if (game.ui.ceremony || document.hidden) return;
      acc += f.rates.total * f.dt;
      since += f.dt;
      sincePop += f.dt;
      const quiet = inSpotlight();
      if (held && since >= 0.5) {
        since = 0;
        if (!quiet) {
          const [x, y] = contact();
          ripple(x, y, false);
          game.plate?.kick(0.16, ...plateXY(x, y));
          let t = takeWhole();
          if (!t && sincePop >= 1.5 && acc > 0) {
            t = `+${short(acc)}`;
            acc = 0;
          }
          if (t && pops.childElementCount < 28) {
            // Start low enough that the whole rise stays on the plate, not over the score above it.
            const top = Math.min(0.5, 134 / Math.max(1, pops.clientHeight));
            const at = freeSpot(t, clamp(x, 0.1, 0.9), clamp(y - 0.07, top, 0.88), 'big');
            if (at) spawn(t, at[0], at[1], 'big');
            sincePop = 0;
          }
        }
      } else if (!held && since >= 1.5) {
        const t = quiet ? null : takeWhole();
        if (t && f.rates.total > 0 && pops.childElementCount < 28) {
          const at = freeSpot(t, 0.2 + Math.random() * 0.6, 0.25 + Math.random() * 0.5, 'small');
          if (at) spawn(t, at[0], at[1], 'small');
        }
        since = 0;
      }
    }),
  );
  function clamp(v: number, a: number, b: number) {
    return Math.min(b, Math.max(a, v));
  }
  /**
   * A place for a pop (fractions of the plate box) whose whole rise keeps clear of the world's
   * labels, the mics and the chips. Big pops (while holding) always show; small ones are
   * skipped when there is no clear place.
   */
  function freeSpot(text: string, x: number, y: number, size: 'big' | 'small'): [number, number] | null {
    const r = box.getBoundingClientRect();
    if (r.width < 2) return [x, y];
    const blockers: DOMRect[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('.wl:not(.hid), .mk, [data-avoid]')) {
      const b = el.getBoundingClientRect();
      if (b.width > 0) blockers.push(b);
    }
    const w = (size === 'big' ? 14 : 10) * text.length + 10;
    const h = size === 'big' ? 30 : 22;
    const rise = size === 'big' ? 110 : 56;
    const cands: [number, number][] = [[x, y], [0.5, 0.55], [0.36, 0.62], [0.64, 0.62], [0.5, 0.74], [0.3, 0.45], [0.7, 0.45], [0.5, 0.4], [0.5, 0.86]];
    for (const [cx, cy] of cands) {
      const px = r.left + cx * r.width;
      const py = r.top + cy * r.height;
      const x0 = px - w / 2;
      const x1 = px + w / 2;
      const y0 = py - h / 2 - rise;
      const y1 = py + h / 2;
      let hit = false;
      for (const b of blockers) {
        if (x0 < b.right + 4 && x1 > b.left - 4 && y0 < b.bottom + 4 && y1 > b.top - 4) {
          hit = true;
          break;
        }
      }
      if (!hit) return [cx, cy];
    }
    return size === 'big' ? [x, y] : null;
  }
  function plateXY(x: number, y: number): [number, number] {
    const r = box.getBoundingClientRect();
    const p = game.plate?.clientToPlate(r.left + x * r.width, r.top + y * r.height);
    return p ? [p.x, p.y] : [x * 2 - 1, y * 2 - 1];
  }

  // ---- WebGL missing: a still drawing of the current figure stands in for the plate.
  $effect(() => {
    if (!game.ui.plateError || !fallbackBox) return;
    game.v;
    const f = G.currentFigure(game.s);
    const key = G.figureKey(f);
    untrack(() => {
      if (fallbackBox!.dataset.key === key) return;
      fallbackBox!.dataset.key = key;
      const size = fallbackBox!.clientWidth || 300;
      const sand = getComputedStyle(document.documentElement).getPropertyValue('--plate-grain').trim() || '#ffe9a6';
      const c = renderFigureThumbnail(f, size, { color: sand, lineWidth: Math.max(2, size / 200), outline: 0, padding: 0 });
      c.style.width = c.style.height = '100%';
      fallbackBox!.replaceChildren(c);
    });
  });

  // ---- Pattern preview from the Patterns tab: its lines over the plate for 3 s.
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
    const c = renderFigureThumbnail(f, size, { color: '#ffffff', lineWidth: Math.max(2, size / 220), outline: 0, padding: 0 });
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

<div class="world" bind:this={root} aria-hidden="false">
  <canvas class="scene" bind:this={sceneEl} aria-hidden="true"></canvas>
  <canvas class="lights" bind:this={lightsEl} aria-hidden="true"></canvas>
  <canvas class="plate-canvas" bind:this={canvas} aria-hidden="true"></canvas>
  <div class="labels" bind:this={labelsEl} aria-hidden="true"></div>
  <div class="plate-box plate-slot" bind:this={box} class:spot>
    {#if game.ui.plateError}
      <div class="plate-fallback" bind:this={fallbackBox} aria-hidden="true"></div>
    {/if}
    <div class="ghost" bind:this={ghostBox} aria-hidden="true"></div>
    <div
      class="plate-hit"
      bind:this={hit}
      data-plate="hit"
      role="button"
      tabindex="0"
      aria-label="Hold to play. You can also hold Space."
      use:plateInput
      onpointerdown={onDown}
      onpointermove={pointerAt}
    ></div>
    {#if showStations}
      <div class="stations"><StationsLayer /></div>
    {/if}
    <div class="pops" bind:this={pops} aria-hidden="true"></div>
  </div>

  {#if hint.arm > 0 && !(game.ui.phone && hint.movement > 1)}
    <span class="chip auto" data-avoid title="The Auto-play upgrade plays the plate for you at {Math.round(hint.arm * 100)}% of a full hold. Hold the plate yourself for 100%.">
      <Icon name="hand" size={15} stroke={2.2} /> Auto-play at {Math.round(hint.arm * 100)}% power
    </span>
  {/if}
  {#if !showStations || game.s.movement !== 2}
    <span class="prompt" data-avoid class:first={hint.first} class:hidden={holding || spot} aria-hidden="true">
      <Icon name="hand" size={hint.first ? 18 : 16} stroke={2.2} />
      {#if hint.first}
        Hold the plate to play
      {:else if hint.bonus}
        Hold for {hint.bonus}
      {:else}
        Hold to play
      {/if}
    </span>
  {/if}
</div>

<style>
  /* The world fills the window behind the interface. Only the plate's hit area takes pointers. */
  .world {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
    background: #070a11;
    contain: strict;
  }
  .scene,
  .lights {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
  .plate-canvas {
    position: absolute;
    left: 0;
    top: 0;
    display: block;
    transform-origin: 0 0;
  }
  .labels {
    position: absolute;
    inset: 0;
  }
  .labels :global(.wl) {
    position: absolute;
    left: 0;
    top: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    background: rgb(12 17 28 / 0.78);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: -0.003em;
    white-space: nowrap;
    will-change: transform;
  }
  .labels :global(.wl) {
    transition: opacity 220ms ease-out;
  }
  .labels :global(.wl.hid) {
    opacity: 0;
  }
  :global(.is-phone) .labels :global(.wl) {
    height: 22px;
    padding: 0 8px;
    font-size: 11px;
    gap: 5px;
  }
  .labels :global(.wl .v) {
    color: var(--text-2);
    font-weight: 550;
  }
  .labels :global(.wl.dim) {
    background: rgb(12 17 28 / 0.6);
    color: var(--text-2);
  }
  .labels :global(.wl.dim .v) {
    color: var(--text-3);
  }
  .labels :global(.wl.earth) {
    color: #cfeee8;
  }
  .labels :global(.wl.earth .v) {
    color: rgb(155 231 217 / 0.8);
  }
  .plate-box {
    position: absolute;
    left: 0;
    top: 0;
    width: 200px;
    height: 200px;
    z-index: 1;
    transform-origin: 0 0;
  }
  .pops :global(.ring) {
    position: absolute;
    width: 110px;
    height: 110px;
    border-radius: 50%;
    border: 2px solid rgb(255 236 200 / 0.85);
    box-shadow: 0 0 22px rgb(242 196 109 / 0.45), inset 0 0 14px rgb(242 196 109 / 0.3);
    transform: translate(-50%, -50%);
    opacity: 0;
  }
  .pops :global(.ring.strong) {
    width: 140px;
    height: 140px;
    border-width: 2.5px;
  }
  .plate-fallback {
    position: absolute;
    inset: 0;
    background: var(--plate-base);
    border-radius: 12%;
  }
  .ghost {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
  }
  .ghost :global(canvas) {
    display: block;
    opacity: 0.75;
  }
  .plate-hit {
    position: absolute;
    inset: 0;
    border-radius: 18%;
    cursor: pointer;
    pointer-events: auto;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .plate-hit:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
  }
  .stations {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .stations :global(*) {
    pointer-events: auto;
  }
  .pops {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: visible;
  }
  .pops :global(.pop) {
    position: absolute;
    transform: translate(-50%, -50%);
    font-weight: 650;
    color: #fff;
    white-space: nowrap;
    letter-spacing: -0.01em;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.6), 0 0 14px rgb(0 0 0 / 0.45);
    font-variant-numeric: tabular-nums;
    opacity: 0;
  }
  .pops :global(.pop.big) {
    font-size: 24px;
    color: var(--accent);
  }
  .pops :global(.pop.small) {
    font-size: 15px;
    color: rgb(255 255 255 / 0.85);
  }
  .chip,
  .prompt {
    position: absolute;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
    pointer-events: none;
    border-radius: 999px;
    background: rgb(12 17 28 / 0.72);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 8px 24px rgb(0 0 0 / 0.35);
    -webkit-backdrop-filter: blur(16px) saturate(1.4);
    backdrop-filter: blur(16px) saturate(1.4);
    color: var(--text);
  }
  .chip {
    left: calc(var(--slot-x, 0px) + 4px);
    top: calc(var(--slot-y, 0px) + 4px);
    height: 28px;
    padding: 0 11px 0 9px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-2);
  }
  .prompt {
    left: calc(var(--slot-x, 0px) + var(--slot-w, 0px) / 2);
    top: calc(var(--slot-y, 0px) + var(--slot-h, 0px) - 44px);
    transform: translateX(-50%);
    height: 36px;
    padding: 0 16px 0 12px;
    font-size: 14px;
    font-weight: 600;
    transition: opacity 220ms ease-out;
  }
  .prompt.first {
    height: 44px;
    padding: 0 20px 0 15px;
    font-size: 15px;
    background: var(--accent);
    color: var(--on-accent);
    box-shadow: 0 10px 30px rgb(242 196 109 / 0.25), 0 2px 6px rgb(0 0 0 / 0.3);
    animation: breathe 1.8s ease-in-out infinite;
  }
  .prompt.hidden {
    opacity: 0;
  }
  @keyframes breathe {
    0%,
    100% {
      transform: translateX(-50%) scale(1);
    }
    50% {
      transform: translateX(-50%) scale(1.04);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .prompt.first {
      animation: none;
    }
  }
  :global([data-reduce-motion='on']) .prompt.first {
    animation: none;
  }
  :global(.is-phone) .prompt {
    top: calc(var(--slot-y, 0px) + var(--slot-h, 0px) - 40px);
    height: 32px;
    font-size: 13px;
  }
  :global(.is-phone) .prompt.first {
    height: 38px;
    font-size: 14px;
  }
</style>
