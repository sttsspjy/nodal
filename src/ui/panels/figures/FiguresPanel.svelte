<script lang="ts">
  // The figure book (DESIGN.md 5.11): every figure the sand has drawn, one page per plate shape.
  // Clicking a figure asks the shell to ghost it over the plate (game.ui.ghostFigure); nothing
  // else happens, it is pure looking. Thumbnails are drawn once and cached (./thumbs).
  import { onMount } from 'svelte';
  import * as G from '../../../game';
  import type { Figure, Shape } from '../../../game';
  import { game } from '../../game.svelte';
  import { thumbnail, thumbBucket, blit } from './thumbs';
  import { priceText } from '../shared/format';

  const PAGES: Record<Shape, { title: string; fact: string }> = {
    square: { title: 'The square plate', fact: 'Chladni published the first of these in 1787.' },
    circle: { title: 'The circular plate', fact: 'Bells and gongs are circular plates, curved.' },
    sphere: { title: 'The sphere', fact: 'The Sun rings in millions of these patterns at once.' },
  };

  interface Cell {
    key: string;
    index: number;
    figure: Figure;
    state: 'seen' | 'next' | 'unseen';
    current: boolean;
  }
  interface Page {
    shape: Shape;
    drawn: number;
    cells: Cell[];
  }

  // A cheap signature: the book only changes when a figure is reached, the mode or movement
  // changes. The heavy derive below re-runs on that, not on every frame's bump.
  const sig = $derived.by(() => {
    game.v;
    const s = game.s;
    return `${s.figures.length}|${s.movement}|${s.mode}|${s.ended ? 1 : 0}|${s.features.includes('modes') ? 1 : 0}`;
  });

  // 13.6: once the ending is ready the plate's mode button gives way to "Sound the first note",
  // and modes can still be bought here, from one quiet line.
  const lateMode = $derived.by(() => {
    game.v;
    const s = game.s;
    if (s.ended || !G.endingReady(s)) return null;
    const mv = G.modeView(s);
    if (!mv.unlocked) return null;
    const l = label(mv.nextFigure);
    return { text: l.text + (l.mark ?? ''), spoken: l.spoken, cost: mv.nextCost, can: mv.canBuy };
  });
  function buyLateMode(): void {
    const r = game.act((s) => G.buyMode(s));
    if (r.ok) game.audio?.cue('mode');
  }

  const pages = $derived.by((): Page[] => {
    void sig;
    const s = game.s;
    const seen = new Set(s.figures);
    const curKey = G.figureKey(G.currentFigure(s));
    const mv = G.modeView(s);
    const nextKey = mv.unlocked ? G.figureKey(mv.nextFigure) : '';
    const reached: Shape[] = (['square', 'circle', 'sphere'] as Shape[]).slice(0, s.ended ? 3 : s.movement);
    // The book opens at the page you are on: the current plate first, then the earlier ones.
    return reached.reverse().map((shape) => {
      const list = G.figureList(shape);
      let last = -1;
      let drawn = 0;
      list.forEach((f, i) => {
        const k = G.figureKey(f);
        if (seen.has(k)) { drawn++; last = i; }
        else if (k === nextKey) last = Math.max(last, i);
      });
      const n = Math.min(list.length, Math.max(20, Math.ceil((last + 2) / 5) * 5));
      const cells: Cell[] = list.slice(0, n).map((f, i) => {
        const key = G.figureKey(f);
        const state = seen.has(key) ? 'seen' : key === nextKey ? 'next' : 'unseen';
        return { key, index: i, figure: f, state, current: key === curKey && seen.has(key) };
      });
      return { shape, drawn, cells };
    });
  });

  // Figures that were new when the book was opened (or arrived while it is open): their caption
  // stays lit for this viewing. The engine's "new" keys are cleared as soon as they are seen here.
  let fresh = $state(new Set<string>());

  function clearNew(): void {
    const keys = game.s.unseen.filter((k) => k.startsWith('figure:'));
    if (!keys.length) return;
    fresh = new Set([...fresh, ...keys.map((k) => k.slice(7))]);
    game.act((s) => {
      for (const k of keys) G.markSeen(s, k);
      return { ok: true as const };
    }, { quiet: true });
  }

  onMount(() => {
    clearNew();
    const off = game.on((e) => {
      if (e.type === 'modeReached' && e.firstTime) queueMicrotask(clearNew);
    });
    return off;
  });

  // Cell size for the thumbnails: measured once, then on resize after the drag settles (150 ms),
  // and kept as an 8 px bucket so small changes do not redraw anything.
  let cellPx = $state(0);
  let dpr = $state(1);
  let root: HTMLDivElement | undefined = $state();
  onMount(() => {
    if (!root) return;
    const measure = () => {
      const c = root?.querySelector<HTMLElement>('.art');
      if (c) {
        const b = thumbBucket(Math.round(c.getBoundingClientRect().width));
        if (b !== cellPx) cellPx = b;
      }
      const d = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      if (d !== dpr) dpr = d;
    };
    measure();
    let t: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(measure, 150);
    });
    ro.observe(root);
    return () => { clearTimeout(t); ro.disconnect(); };
  });

  // The sand colour follows the movement (it is a token); re-read it when the movement changes.
  const movementKey = $derived.by(() => { game.v; return game.s.ended ? 'finale' : String(game.s.movement); });
  let sand = $state('');
  $effect(() => {
    void movementKey;
    if (!root) return;
    // the tokens cross-fade for 2.4 s on a movement change; read the settled value after it
    const read = () => (sand = getComputedStyle(root!).getPropertyValue('--sand').trim() || '#e9dcc3');
    read();
    const t = setTimeout(read, 2600);
    return () => clearTimeout(t);
  });

  function paint(cell: Cell) {
    return (canvas: HTMLCanvasElement) => {
      if (!cellPx || !sand) return;
      blit(canvas, thumbnail(cell.figure, cell.key, cellPx, sand, dpr));
    };
  }

  function label(f: Figure): { text: string; mark: string; spoken: string } {
    if (f.shape === 'square') {
      const sum = (f.variant ?? 0) === 1;
      return { text: `(${f.m}, ${f.n})`, mark: sum ? '+' : '−', spoken: `mode ${f.m}, ${f.n}, ${sum ? 'sum' : 'difference'}` };
    }
    if (f.shape === 'circle') return { text: `(${f.m}, ${f.n})`, mark: '', spoken: `${f.m} circles, ${f.n} diameters` };
    const l = f.l ?? f.n;
    return { text: `(${l}, ${f.m})`, mark: '', spoken: `degree ${l}, order ${f.m}` };
  }

  const ghostKey = $derived(game.ui.ghostFigure ? G.figureKey(game.ui.ghostFigure) : '');

  function show(cell: Cell): void {
    game.ui.ghostFigure = { ...cell.figure };
  }

  // One tab stop per page; arrow keys move through the drawn figures (a grid).
  function onGridKey(e: KeyboardEvent): void {
    const grid = e.currentTarget as HTMLElement;
    const items = [...grid.querySelectorAll<HTMLButtonElement>('button.cell')];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || 5;
    let j = i;
    if (e.key === 'ArrowRight') j = i + 1;
    else if (e.key === 'ArrowLeft') j = i - 1;
    else if (e.key === 'ArrowDown') j = i + cols;
    else if (e.key === 'ArrowUp') j = i - cols;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = items.length - 1;
    else return;
    e.preventDefault();
    j = Math.max(0, Math.min(items.length - 1, j));
    for (const b of items) b.tabIndex = -1;
    items[j].tabIndex = 0;
    items[j].focus();
  }

  function rovingStop(page: Page): string {
    const cur = page.cells.find((c) => c.current);
    if (cur) return cur.key;
    for (let i = page.cells.length - 1; i >= 0; i--) if (page.cells[i].state !== 'unseen') return page.cells[i].key;
    return page.cells[0]?.key ?? '';
  }
</script>

<div class="book" class:rm={game.ui.reducedMotion} bind:this={root}>
  {#if lateMode}
    <button type="button" class="late" disabled={!lateMode.can} onclick={buyLateMode}
            aria-label="Buy the next mode, {lateMode.spoken}, for {priceText(lateMode.cost)} resonance">
      Next mode: <span class="nd-num">{lateMode.text}</span> for <span class="nd-num">{priceText(lateMode.cost)}</span>
    </button>
  {/if}
  {#each pages as page (page.shape)}
    {@const stop = rovingStop(page)}
    <section class="page" aria-labelledby="fig-{page.shape}">
      <header class="head">
        <h3 class="title" id="fig-{page.shape}">{PAGES[page.shape].title}</h3>
        <p class="sub"><span class="nd-num">{page.drawn}</span> {page.drawn === 1 ? 'figure' : 'figures'} drawn. {PAGES[page.shape].fact}</p>
      </header>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <ol class="grid" class:round={page.shape !== 'square'} onkeydown={onGridKey}>
        {#each page.cells as cell (cell.key)}
          {@const lab = label(cell.figure)}
          {#if cell.state === 'unseen'}
            <li class="slot is-unseen" aria-label="Figure {cell.index + 1}, not drawn yet">
              <span class="art empty" aria-hidden="true"></span>
              <span class="cap nd-num" aria-hidden="true">{cell.index + 1}</span>
            </li>
          {:else}
            <li class="slot" class:is-next={cell.state === 'next'} class:is-current={cell.current}
                class:is-fresh={fresh.has(cell.key)} class:is-ghost={ghostKey === cell.key}>
              <button class="cell" type="button" tabindex={cell.key === stop ? 0 : -1}
                aria-label="{cell.state === 'next' ? 'The next figure' : `Figure ${cell.index + 1}`}, {lab.spoken}{cell.current ? ', on the plate now' : ''}{fresh.has(cell.key) ? ', new' : ''}. Show it over the plate."
                aria-pressed={ghostKey === cell.key}
                onclick={() => show(cell)}>
                <canvas class="art" aria-hidden="true" {@attach paint(cell)}></canvas>
                <span class="cap" aria-hidden="true">
                  {#if cell.state === 'next'}Next{:else}{lab.text}{#if lab.mark}<span class="mark">{lab.mark}</span>{/if}{/if}
                </span>
              </button>
            </li>
          {/if}
        {/each}
      </ol>
    </section>
  {/each}
</div>

<style>
  .book { padding-top: 26px; padding-bottom: 24px; }
  .page + .page { margin-top: 40px; }
  .head { display: block; }
  .late {
    display: block;
    margin: 0 0 22px;
    padding: 6px 0;
    min-height: 32px;
    border: 0;
    background: none;
    font: inherit;
    font-size: var(--t-small);
    letter-spacing: var(--track-small);
    color: var(--c-text);
    text-align: left;
    cursor: pointer;
    border-radius: 4px;
  }
  .late:hover:not(:disabled) { color: var(--lamp); }
  .late:disabled { color: var(--c-text-muted); cursor: default; }
  .late:focus-visible { outline: 2px solid var(--c-focus); outline-offset: 4px; }
  .title {
    margin: 0;
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-name);
    line-height: 1.2;
  }
  .sub {
    margin: 3px 0 0;
    font-size: var(--t-small);
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    max-width: 52ch;
  }
  .grid {
    list-style: none;
    margin: 18px 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px 18px;
  }
  .slot { display: flex; flex-direction: column; min-width: 0; }
  .cell {
    display: flex;
    flex-direction: column;
    gap: 7px;
    width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .cell:focus-visible { outline: none; }
  .art {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    border-radius: 2px;
    background: var(--plate-base);
    transition: transform var(--dur-press) var(--ease-press), box-shadow 160ms linear, opacity 160ms linear;
  }
  .round .art { border-radius: 50%; }
  .empty { background: none; box-shadow: inset 0 0 0 1px var(--c-rule); }
  .cell:focus-visible .art { outline: 2px solid var(--c-focus); outline-offset: 3px; }
  .cell:active .art { transform: scale(0.97); }
  @media (hover: hover) {
    .cell:hover .art { box-shadow: 0 0 0 1px rgb(from var(--lamp) r g b / 0.38); }
    .cell:hover .cap { color: var(--c-text); }
  }
  .cap {
    font-family: var(--font-serif);
    font-size: 13px;
    line-height: 1.2;
    color: var(--c-text-muted);
    font-variant-numeric: lining-nums;
    white-space: nowrap;
  }
  .cap.nd-num { font-family: var(--font-serif); }
  .mark { margin-left: 0.3em; color: var(--c-locked); }
  .is-unseen .cap { color: var(--c-locked); margin-top: 7px; }
  .is-next .art { opacity: 0.4; }
  .is-next .cap { color: var(--c-locked); }
  .is-current .cap { color: var(--c-text); }
  .is-current .cap::after {
    content: '';
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--c-new);
    margin-left: 7px;
    vertical-align: 2px;
  }
  .is-fresh .cap { color: var(--c-new); }
  .is-ghost .art { box-shadow: 0 0 0 1px var(--lamp); }
  .is-ghost .cap { color: var(--c-text); }

  @media (max-width: 640px) {
    .book { padding-top: 22px; }
    .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 14px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .art { transition: none; }
    .cell:active .art { transform: none; }
  }
  .rm .art { transition: none; }
  .rm .cell:active .art { transform: none; }
</style>
