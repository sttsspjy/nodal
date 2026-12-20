<script lang="ts">
  // Patterns: every sand pattern you have made, as a sticker book. Tap one to see it on the plate.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { NOTES, STAGES, times } from '../copy';
  import Icon from '../Icon.svelte';
  import PatternThumb from '../PatternThumb.svelte';

  const SHAPE_STAGE: Record<G.Shape, 1 | 2 | 3> = { square: 1, circle: 2, sphere: 3 };
  const view = $derived.by(() => {
    game.v;
    const s = game.s;
    const book = G.figureBook(s, 24);
    const current = G.figureKey(G.currentFigure(s));
    const shapes = (['square', 'circle', 'sphere'] as G.Shape[]).filter((sh) => SHAPE_STAGE[sh] <= s.movement || book[sh].some((e) => e.seen));
    const mv = G.modeView(s);
    let seen = 0;
    let total = 0;
    for (const sh of shapes) {
      seen += book[sh].filter((e) => e.seen).length;
      total += book[sh].length;
    }
    return { book, current, shapes, seen, total, mv };
  });

  function show(f: G.Figure) {
    game.ui.ghostFigure = f;
    game.announce('Showing this pattern on the plate.');
  }
</script>

<div class="pt">
  <div class="head">
    <h2>Patterns</h2>
    <span class="count num">{view.seen} / {view.total} found</span>
  </div>
  <div class="info">
    <span class="ii"><Icon name="pattern" size={22} stroke={2.2} /></span>
    <span>
      <b class="num">{view.mv.mode > 0 ? `Pattern level ${view.mv.mode}: all ${NOTES} ${times(view.mv.total)}` : 'No new patterns this round yet'}</b>
      <span class="num">Each new pattern: {times(view.mv.perMode)} more. Tap a pattern to see it on the plate.</span>
    </span>
  </div>

  {#each view.shapes as sh (sh)}
    {#if view.shapes.length > 1}<h3>Stage {SHAPE_STAGE[sh]}: {STAGES[SHAPE_STAGE[sh]].name}</h3>{/if}
    <div class="grid">
      {#each view.book[sh] as e, i (e.key)}
        {#if e.seen}
          <button
            class="cell"
            class:now={e.key === view.current}
            type="button"
            onclick={() => show(e.figure)}
            use:press={{ scale: 0.94 }}
            aria-label="Pattern {i + 1}{e.key === view.current ? ', on the plate now' : ''}. Show it on the plate."
          >
            <PatternThumb figure={e.figure} size={game.ui.phone ? 64 : 72} />
            <span class="n num">{i + 1}</span>
          </button>
        {:else}
          <span class="cell locked" aria-label="Pattern {i + 1}, not found yet">
            <span class="q">?</span>
            <span class="n num">{i + 1}</span>
          </span>
        {/if}
      {/each}
    </div>
  {/each}
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 6px 10px;
  }
  h2 {
    font-size: 22px;
    font-weight: 600;
  }
  .count {
    padding: 5px 12px;
    border-radius: var(--r-pill);
    background: var(--card-2);
    font-weight: 600;
    font-size: 14px;
    color: var(--label-2);
  }
  .info {
    display: flex;
    gap: 12px;
    align-items: center;
    margin: 0 4px 8px;
    padding: 12px 14px;
    border-radius: 18px;
    background: rgb(255 159 10 / 0.14);
    font-size: 13px;
    font-weight: 600;
    color: var(--label-2);
  }
  .info b {
    display: block;
    font-size: 16px;
    font-weight: 600;
    color: var(--label);
  }
  .ii {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: rgb(242 196 109 / 0.16);
    color: var(--accent);
    flex: none;
  }
  h3 {
    margin: 14px 8px 6px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--label-3);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
    gap: 8px;
    padding: 4px;
  }
  .cell {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    border-radius: 16px;
    background: var(--card-2);
  }
  .cell.now {
    box-shadow: 0 0 0 1.5px var(--accent), 0 0 18px rgb(242 196 109 / 0.25);
  }
  .n {
    position: absolute;
    right: 6px;
    bottom: 4px;
    font-size: 11px;
    font-weight: 600;
    color: rgb(255 255 255 / 0.85);
  }
  .locked .n {
    color: var(--label-3);
  }
  .q {
    font-size: 26px;
    font-weight: 600;
    color: var(--label-3);
  }
  :global(.is-phone) .grid {
    grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  }
</style>
