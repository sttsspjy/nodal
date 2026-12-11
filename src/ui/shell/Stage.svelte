<script lang="ts">
  // The plate: the big thing to press. Hold it (or Space) to play; gains float up from it.
  import { onMount, untrack } from 'svelte';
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
    return () => detachPlate();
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
    return { first: !game.ui.bowHintDone, bonus, arm };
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
            spawn(t, clamp(x, 0.1, 0.9), clamp(y - 0.07, top, 0.88), 'big');
            sincePop = 0;
          }
        }
      } else if (!held && since >= 1.5) {
        const t = quiet ? null : takeWhole();
        if (t && f.rates.total > 0 && pops.childElementCount < 28) spawn(t, 0.2 + Math.random() * 0.6, 0.25 + Math.random() * 0.5, 'small');
        since = 0;
      }
    }),
  );
  function clamp(v: number, a: number, b: number) {
    return Math.min(b, Math.max(a, v));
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

<div class="stage-area">
  <div class="plate-box plate-slot" bind:this={box} class:is-holding={holding && !spot} class:spot>
    <canvas class="plate-canvas" bind:this={canvas} aria-hidden="true"></canvas>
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

    {#if hint.arm > 0}
      <span class="chip auto" title="Auto-play keeps the plate going for you">
        <Icon name="hand" size={16} stroke={2.4} /> Auto-play {Math.round(hint.arm * 100)}%
      </span>
    {/if}
    {#if !showStations || game.s.movement !== 2}
      <span class="prompt" class:first={hint.first} class:hidden={holding || spot} aria-hidden="true">
        <Icon name="hand" size={hint.first ? 22 : 18} stroke={2.4} />
        {#if hint.first}
          Hold to play
        {:else if hint.bonus}
          Hold for {hint.bonus}
        {:else}
          Hold to play
        {/if}
      </span>
    {/if}
  </div>
</div>

<style>
  .stage-area {
    flex: 1;
    min-height: 0;
    width: 100%;
    display: grid;
    place-items: center;
    container-type: size;
  }
  .plate-box {
    position: relative;
    width: min(100cqw, 100cqh);
    height: min(100cqw, 100cqh);
    z-index: var(--z-plate);
    transition: transform 420ms cubic-bezier(0.3, 1.6, 0.5, 1);
  }
  .plate-box.is-holding {
    transform: scale(0.975);
    transition: transform 140ms cubic-bezier(0.2, 0.8, 0.3, 1);
  }
  .plate-box::before {
    content: '';
    position: absolute;
    inset: -14%;
    z-index: -1;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0));
    opacity: 0;
    transition: opacity 600ms ease-out;
    pointer-events: none;
  }
  .plate-box.spot {
    transform: scale(1.03);
    transition: transform 700ms cubic-bezier(0.3, 1.3, 0.5, 1);
  }
  .plate-box.spot::before {
    opacity: 1;
  }
  @media (prefers-reduced-motion: reduce) {
    .plate-box,
    .plate-box.is-holding {
      transform: none;
      transition: none;
    }
  }
  :global([data-reduce-motion='on']) .plate-box {
    transform: none !important;
  }
  .pops :global(.ring) {
    position: absolute;
    width: 120px;
    height: 120px;
    border-radius: 50%;
    border: 4px solid rgb(255 255 255 / 0.9);
    box-shadow: 0 0 18px rgb(255 214 10 / 0.6), inset 0 0 18px rgb(255 214 10 / 0.45);
    transform: translate(-50%, -50%);
    opacity: 0;
  }
  .pops :global(.ring.strong) {
    width: 150px;
    height: 150px;
    border-width: 5px;
  }
  .plate-canvas {
    position: absolute;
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
    border-radius: 18px;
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
    opacity: 0.7;
  }
  .plate-hit {
    position: absolute;
    inset: 0;
    border-radius: 18px;
    cursor: pointer;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .plate-hit:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 4px;
  }
  .stations {
    position: absolute;
    inset: 0;
    pointer-events: none;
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
    font-weight: 900;
    color: #fff;
    white-space: nowrap;
    -webkit-text-stroke: 7px #24126b;
    paint-order: stroke fill;
    text-shadow: 0 4px 0 #24126b;
    font-variant-numeric: tabular-nums;
    opacity: 0;
  }
  .pops :global(.pop.big) {
    font-size: 34px;
    color: var(--note);
  }
  .pops :global(.pop.small) {
    font-size: 20px;
    color: #fff;
    -webkit-text-stroke-width: 4px;
  }
  .chip {
    position: absolute;
    top: 12px;
    left: 12px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 12px 0 9px;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 0.38);
    color: #fff;
    font-size: 13px;
    font-weight: 800;
    pointer-events: none;
  }
  .prompt {
    position: absolute;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 38px;
    padding: 0 16px 0 12px;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 0.42);
    color: #fff;
    font-size: 15px;
    font-weight: 800;
    white-space: nowrap;
    pointer-events: none;
    transition: opacity 220ms ease-out;
  }
  .prompt.first {
    height: 52px;
    padding: 0 22px 0 16px;
    font-size: 20px;
    background: #fff;
    color: var(--label);
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.25);
    animation: breathe 1.6s ease-in-out infinite;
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
      transform: translateX(-50%) scale(1.06);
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
  :global(.is-phone) .stage-area {
    flex: none;
    height: min(calc(100vw - 32px), 31dvh);
  }
  :global(.is-phone) .prompt {
    bottom: 10px;
  }
  :global(.is-phone) .prompt.first {
    height: 44px;
    font-size: 17px;
  }
  :global(.is-phone) .chip {
    top: 8px;
    left: 8px;
  }
</style>
