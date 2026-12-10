<script lang="ts">
  // Bench for the score-column panels. Mimics the shell just enough: a real game state from
  // debugJumpTo, a tick loop that drains events into game.emit, the movement attribute, the audio
  // bridge, a stand-in plate (with the figure-book ghost), and a 524 px score column.
  import { onMount } from 'svelte';
  import * as G from '../src/game';
  import { game, type Tab } from '../src/ui/game.svelte';
  import { createAudio } from '../src/audio';
  import { renderFigureThumbnail } from '../src/plate';
  import TuningPanel from '../src/ui/panels/tuning/TuningPanel.svelte';
  import OvertonesPanel from '../src/ui/panels/overtones/OvertonesPanel.svelte';
  import FiguresPanel from '../src/ui/panels/figures/FiguresPanel.svelte';

  const q = new URLSearchParams(location.search);
  const panel = (['tuning', 'overtones', 'figures'].includes(q.get('panel') ?? '') ? q.get('panel') : 'tuning') as 'tuning' | 'overtones' | 'figures';
  const jumpParam = q.get('jump') ?? 'tuning';
  const jump: G.JumpPoint = (G.JUMP_POINTS as readonly string[]).includes(jumpParam) ? (jumpParam as G.JumpPoint) : 'tuning';
  const ticking = q.get('tick') !== '0';

  let ready = $state(false);
  let plateBox: HTMLDivElement | undefined = $state();

  const titles: Record<string, [string, string]> = {
    '1': ['I. The workshop', 'moderato'],
    '2': ['II. The Earth', 'adagio'],
    '3': ['III. The sky', 'grave'],
    finale: ['The first sound', 'senza misura'],
  };
  const movementKey = $derived.by(() => { game.v; return game.s.ended ? 'finale' : String(game.s.movement); });
  const resonance = $derived.by(() => { game.v; return game.s.resonance; });
  const figure = $derived.by(() => { game.v; return G.figureKey(G.currentFigure(game.s)); });

  function long(x: number): string {
    if (x < 1e9) return Math.floor(x).toLocaleString('en-US');
    const e = Math.floor(Math.log10(x));
    if (e < 15) { const g = Math.floor(e / 3); return (x / 1000 ** g).toPrecision(4) + ['', 'K', 'M', 'B', 'T'][g]; }
    return `${(x / 10 ** e).toFixed(3)} × 10^${e}`;
  }

  onMount(() => {
    const s = G.debugJumpTo(jump);
    const ot = Number(q.get('overtones') ?? 0);
    const res = Number(q.get('resonance') ?? 0);
    if (ot > 0 || res > 0) G.debugGrant(s, { overtones: ot || undefined, resonance: res || undefined });
    game.replaceState(s);
    game.ui.tab = panel as Tab;
    game.ui.reducedMotion = q.get('rm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phoneMq = matchMedia('(max-width: 640px)');
    game.ui.phone = phoneMq.matches;
    phoneMq.addEventListener('change', () => (game.ui.phone = phoneMq.matches));

    const audio = createAudio();
    game.audio = audio;
    const unlock = () => void audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });

    (window as unknown as { __nodal: unknown }).__nodal = { game, G };
    ready = true;

    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (ticking && !game.ui.ceremony) {
        G.tick(game.s, dt);
        game.emit(G.drainEvents(game.s));
        game.bump();
      }
      audio.setVoices(G.chordForAudio(game.s));
      audio.setFundamental(G.audioRootHz(game.s));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); void audio.dispose(); };
  });

  $effect(() => {
    document.documentElement.dataset.movement = movementKey;
  });

  // Stand-in plate: the current figure as a still drawing, and the ghost over it (DESIGN 5.11).
  $effect(() => {
    const box = plateBox;
    const key = figure;
    const ghost = game.ui.ghostFigure;
    if (!box || !ready) return;
    void movementKey;
    const size = Math.round(box.clientWidth * 0.86);
    const cs = getComputedStyle(document.documentElement);
    const f = G.parseFigureKey(key);
    box.replaceChildren();
    if (f) {
      const c = renderFigureThumbnail(f, size, { color: cs.getPropertyValue('--sand').trim(), lineWidth: 2.2, outline: 0.5 });
      c.className = 'still';
      box.append(c);
    }
    if (ghost) {
      const g = renderFigureThumbnail(ghost, size, { color: cs.getPropertyValue('--lamp').trim(), lineWidth: 2.2, outline: 0 });
      g.className = 'ghost';
      box.append(g);
      const t = setTimeout(() => { if (game.ui.ghostFigure === ghost) game.ui.ghostFigure = null; }, 3000);
      return () => clearTimeout(t);
    }
  });

  const tabs = [['voices', 'Voices'], ['tuning', 'Tuning'], ['overtones', 'Overtones'], ['figures', 'Figures']] as const;
  const tabIndex = tabs.findIndex(([id]) => id === panel);
</script>

<div class="frame">
  <section class="stage" aria-label="The plate (stand-in)">
    <div class="plate" bind:this={plateBox}></div>
    <p class="note">Bench: {jump}. The plate here is a still drawing; the ghost shows in lamp.</p>
  </section>

  <section class="score">
    <header class="movement">
      <h1>{titles[movementKey][0]}</h1>
      <span class="tempo">{titles[movementKey][1]}</span>
    </header>
    <div class="readout">
      <p class="res">{long(resonance)}</p>
      <p class="unit">resonance</p>
    </div>
    <nav class="tabs" style="--i: {tabIndex}">
      <span class="pill" aria-hidden="true"></span>
      {#each tabs as [id, label] (id)}
        <a href="?panel={id === 'voices' ? panel : id}&jump={jump}" aria-current={id === panel ? 'page' : undefined}>{label}</a>
      {/each}
    </nav>
    <div class="host">
      {#if ready}
        {#if panel === 'tuning'}<TuningPanel />{:else if panel === 'overtones'}<OvertonesPanel />{:else}<FiguresPanel />{/if}
      {/if}
    </div>
  </section>
  <nav class="tabbar" aria-hidden="true">
    {#each tabs as [id, label] (id)}<span class:on={id === panel}>{label}</span>{/each}
  </nav>
</div>

<style>
  :global(*), :global(*::before), :global(*::after) { box-sizing: border-box; }
  :global(html), :global(body) { margin: 0; height: 100%; }
  :global(body) {
    background: var(--c-bg);
    color: var(--c-text);
    font-family: var(--font-sans);
    font-size: var(--t-body);
    font-weight: var(--w-regular);
    line-height: var(--lh-sans);
    -webkit-font-smoothing: antialiased;
  }
  .frame {
    --plate: min(calc(100dvh - 152px), 54vw, 820px);
    display: grid;
    grid-template-columns: var(--plate) minmax(0, 1fr);
    column-gap: 72px;
    height: 100dvh;
    padding: 36px var(--gutter) 28px;
    overflow: clip;
  }
  .stage { display: grid; grid-template-rows: var(--plate) 1fr; row-gap: 22px; min-height: 0; }
  .plate {
    position: relative;
    width: var(--plate); height: var(--plate);
    background: var(--plate-base);
    border-radius: var(--r-plate);
    box-shadow: var(--shadow-plate);
    display: grid; place-items: center;
  }
  .plate :global(canvas) { grid-area: 1 / 1; }
  .plate :global(.still) { opacity: 0.55; }
  .plate :global(.ghost) { opacity: 0.3; }
  .note { margin: 0; align-self: end; font-size: 13px; color: var(--c-text-muted); }
  .score { display: flex; flex-direction: column; min-height: 0; }
  .movement { display: flex; align-items: baseline; gap: 14px; }
  .movement h1 { margin: 0; font-family: var(--font-serif); font-weight: var(--w-serif); font-size: var(--t-title); line-height: 1.2; }
  .tempo { font-family: var(--font-serif); font-style: italic; color: var(--c-text-muted); }
  .readout { margin-top: 34px; }
  .res { margin: 0 0 0 -4px; font-size: var(--t-read-l); font-weight: var(--w-light); line-height: 1; letter-spacing: var(--track-readout); font-variant-numeric: tabular-nums; }
  .unit { margin: 12px 0 0; font-family: var(--font-serif); font-style: italic; color: var(--c-text-muted); }
  .tabs {
    position: relative; margin-top: 36px; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr;
    background: var(--c-well); border-radius: var(--r-control); padding: 3px; flex: none;
  }
  .tabs .pill {
    position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 4);
    transform: translateX(calc(var(--i) * 100%)); background: var(--c-surface); border-radius: 7px;
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.05), 0 1px 2px rgb(0 0 0 / 0.4);
  }
  .tabs a {
    position: relative; height: 34px; display: grid; place-items: center; text-decoration: none;
    font-size: var(--t-small); font-weight: var(--w-medium); letter-spacing: var(--track-small); color: var(--c-text-muted);
  }
  .tabs a[aria-current] { color: var(--c-text); }
  .host {
    flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
    scrollbar-width: thin; scrollbar-color: var(--c-rule) transparent;
  }
  .tabbar { display: none; }

  @media (max-width: 640px) {
    .frame { display: block; height: auto; padding: 14px var(--gutter-phone) calc(84px + env(safe-area-inset-bottom)); }
    .stage { display: none; }
    .movement h1 { font-size: var(--t-name); }
    .readout { margin-top: 14px; display: flex; align-items: baseline; justify-content: space-between; }
    .res { font-size: 2.625rem; }
    .unit { margin: 0; }
    .tabs { display: none; }
    .host { overflow: visible; display: block; margin-top: 8px; }
    .tabbar {
      display: grid; grid-template-columns: repeat(4, 1fr); position: fixed; z-index: var(--z-tabbar);
      left: 0; right: 0; bottom: 0; height: calc(64px + env(safe-area-inset-bottom));
      background: rgb(from var(--room) r g b / 0.92); backdrop-filter: blur(18px) saturate(1.2);
      box-shadow: 0 -1px 0 var(--c-rule);
    }
    .tabbar span { display: grid; place-items: center; font-size: 13px; font-weight: var(--w-medium); color: var(--c-text-muted); }
    .tabbar span.on { color: var(--c-text); }
  }
</style>
