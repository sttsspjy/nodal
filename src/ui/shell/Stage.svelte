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

  // ---- Floating gains. While held: every 0.3 s at the finger. Idle: every 1.2 s, smaller, at a
  // random spot. Each is a pooled element animated with WAAPI.
  let since = 0;
  let acc = 0;
  let px = 0.5;
  let py = 0.5;
  function pointerAt(e: PointerEvent) {
    const r = box.getBoundingClientRect();
    px = (e.clientX - r.left) / r.width;
    py = (e.clientY - r.top) / r.height;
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
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-in' });
      a.onfinish = () => el.remove();
      return;
    }
    const dx = (Math.random() - 0.5) * 30;
    const rise = size === 'big' ? 90 : 50;
    const a = el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.3}px), calc(-50% - 14px)) scale(1.08)`, opacity: 1, offset: 0.18 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% - ${rise}px)) scale(1)`, opacity: 0 },
      ],
      { duration: size === 'big' ? 1000 : 1300, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
    a.onfinish = () => el.remove();
  }
  onMount(() =>
    onFrame((f) => {
      const held = bow.held;
      if (held !== holding) holding = held;
      if (game.ui.ceremony || document.hidden) return;
      acc += f.rates.total * f.dt;
      since += f.dt;
      const every = held ? 0.3 : 1.2;
      if (since >= every) {
        if (acc > 0 && pops.childElementCount < 24) {
          if (held) {
            const x = bow.pointer ? px : 0.3 + Math.random() * 0.4;
            const y = bow.pointer ? py : 0.35 + Math.random() * 0.25;
            spawn(`+${short(acc)}`, Math.min(0.92, Math.max(0.08, x)), Math.min(0.9, Math.max(0.12, y - 0.06)), 'big');
          } else if (f.rates.total > 0) {
            spawn(`+${short(acc)}`, 0.2 + Math.random() * 0.6, 0.25 + Math.random() * 0.5, 'small');
          }
        }
        since = 0;
        acc = 0;
      }
    }),
  );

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
  <div class="plate-box plate-slot" bind:this={box} class:is-holding={holding}>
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
      onpointerdown={pointerAt}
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
      <span class="prompt" class:first={hint.first} class:hidden={holding} aria-hidden="true">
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
    text-shadow: 0 2px 0 rgb(0 0 0 / 0.35), 0 0 12px rgb(0 0 0 / 0.25);
    font-variant-numeric: tabular-nums;
    opacity: 0;
  }
  .pops :global(.pop.big) {
    font-size: 26px;
    color: var(--note);
  }
  .pops :global(.pop.small) {
    font-size: 17px;
    color: rgb(255 255 255 / 0.9);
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
