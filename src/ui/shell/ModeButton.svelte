<script lang="ts">
  // "Find mode (3, 7)" (DESIGN 5.3): the next figure as a line drawing, the label, the cost, and a
  // lamp line along the bottom edge from 0 to have / cost. Lit when affordable. Maxed: text.
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { renderFigureThumbnail } from '../../plate';
  import { game } from '../game.svelte';
  import { figureLabelHtml, figureLabelText, numText, waitText } from '../format';
  import { press, roll } from '../motion/actions';
  import { tween } from '../motion/spring';
  import { isReduced } from '../motion/reduced';
  import { frameRates } from '../loop';
  import { autoOn } from '../voices/auto';

  const SHAPE_NAME: Record<string, string> = { square: 'square plate', circle: 'circular plate', sphere: 'sphere' };

  const view = $derived.by(() => {
    game.v;
    return G.modeView(game.s);
  });
  const maxed = $derived.by(() => {
    game.v;
    return game.s.mode + 1 >= G.figureList(view.figure.shape).length;
  });
  const progress = $derived(view.nextCost > 0 ? Math.max(0, Math.min(1, game.s.resonance / view.nextCost)) : 0);
  const label = $derived(`Find mode ${figureLabelText(view.nextFigure)}`);
  const labelHtml = $derived(`Find mode ${figureLabelHtml(view.nextFigure)}`);
  const finder = $derived.by(() => {
    game.v;
    return autoOn(game.s, 'modes');
  });
  // Scientific costs are too wide to sit beside the label: label over cost (DESIGN 5.3).
  const stacked = $derived(view.nextCost >= 1e15 || game.s.movement > 1 || finder);
  const aria = $derived.by(() => {
    const cost = numText(view.nextCost);
    if (view.canBuy) return `${label}. Costs ${cost} resonance.`;
    const rate = frameRates().total;
    const w = rate > 0 ? waitText((view.nextCost - game.s.resonance) / rate) : null;
    return `${label}. Costs ${cost} resonance. You have ${Math.floor(progress * 100)} percent${w ? `, enough ${w}` : ''}.`;
  });

  // The thumbnail of the next figure; after a purchase it crossfades to the following one at 600 ms.
  let thumbBox: HTMLSpanElement | undefined = $state();
  let shownKey = '';
  let swapTimer = 0;
  $effect(() => {
    const f = view.nextFigure;
    const key = G.figureKey(f);
    untrack(() => {
      if (!thumbBox || key === shownKey) return;
      const first = shownKey === '';
      shownKey = key;
      clearTimeout(swapTimer);
      const draw = () => {
        if (!thumbBox) return;
        const muted = getComputedStyle(document.documentElement).getPropertyValue('--ink-2').trim() || '#a39c90';
        const c = renderFigureThumbnail(f, 40, { color: muted, lineWidth: 0.9, outline: 0.25, padding: 2 });
        c.className = 'thumb-img';
        const old = thumbBox.querySelector('canvas');
        thumbBox.append(c);
        if (!old || isReduced()) {
          old?.remove();
          return;
        }
        c.style.opacity = '0';
        tween(220, (t) => {
          c.style.opacity = String(t);
          old.style.opacity = String(1 - t);
        }, (t) => t, () => old.remove());
      };
      if (first) draw();
      else swapTimer = window.setTimeout(draw, 600);
    });
  });

  onMount(() => () => clearTimeout(swapTimer));

  function buy() {
    const r = game.act(G.buyMode);
    if (r.ok) game.announce(`Found mode ${figureLabelText(G.currentFigure(game.s))}.`);
    else if (r.reason === 'cannot-afford') game.announce('Not enough resonance.');
  }
</script>

{#if view.unlocked}
  {#if maxed}
    <p class="maxed">Every figure of the {SHAPE_NAME[view.figure.shape]} is drawn.</p>
  {:else}
    <button
      class="mode-btn"
      class:is-affordable={view.canBuy}
      class:is-stacked={stacked}
      type="button"
      style="--p: {progress.toFixed(4)}"
      aria-label={aria}
      onclick={buy}
      use:press={{ scale: 0.97 }}
    >
      <span class="thumb" bind:this={thumbBox} aria-hidden="true"></span>
      <span class="label">{@html labelHtml}</span>
      <span class="cost num"
        ><span use:roll={{ value: view.nextCost, as: 'short' }}></span>{#if finder}<span class="finder"
            >Mode finder on</span
          >{/if}</span
      >
    </button>
  {/if}
{:else}
  <span></span>
{/if}

<style>
  .mode-btn {
    justify-self: end;
    position: relative;
    display: grid;
    grid-template-columns: 40px auto auto;
    align-items: center;
    column-gap: 14px;
    height: 56px;
    padding: 0 18px 0 8px;
    border-radius: var(--r-control);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-rule);
    overflow: hidden;
    transition: box-shadow 200ms linear, background-color 160ms linear;
  }
  .mode-btn::before {
    content: '';
    position: absolute;
    left: 0;
    bottom: 0;
    height: 2px;
    width: 100%;
    transform-origin: 0 0;
    transform: scaleX(var(--p));
    background: var(--lamp);
    opacity: 0.8;
  }
  .mode-btn > * {
    position: relative;
  }
  .mode-btn:hover {
    background: color-mix(in oklab, var(--c-surface), var(--lamp) 4%);
  }
  .thumb {
    position: relative;
    width: 40px;
    height: 40px;
    border-radius: 2px;
    background: var(--plate-base);
    overflow: hidden;
  }
  .thumb :global(canvas) {
    position: absolute;
    inset: 0;
    display: block;
  }
  .label {
    font-weight: var(--w-medium);
    font-size: 15px;
    white-space: nowrap;
  }
  .cost {
    color: var(--c-unaffordable);
    font-size: 15px;
    white-space: nowrap;
    text-align: right;
  }
  .finder {
    margin-left: 10px;
    font-size: 12px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
  }
  .mode-btn.is-stacked {
    grid-template-columns: 40px auto;
    grid-template-rows: auto auto;
    row-gap: 1px;
    padding-right: 20px;
  }
  .mode-btn.is-stacked .thumb {
    grid-row: 1 / span 2;
  }
  .mode-btn.is-stacked .label {
    align-self: end;
  }
  .mode-btn.is-stacked .cost {
    align-self: start;
    font-size: 13px;
    text-align: left;
  }
  .mode-btn.is-affordable {
    box-shadow: inset 0 0 0 1px var(--lamp);
  }
  .mode-btn.is-affordable .label,
  .mode-btn.is-affordable .cost {
    color: var(--c-affordable);
  }
  .maxed {
    justify-self: end;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 15px;
    color: var(--c-text-muted);
    text-align: right;
    max-width: 30ch;
  }
  @media (hover: none) {
    .mode-btn:hover {
      background: var(--c-surface);
    }
  }
  :global(.is-phone) .mode-btn {
    grid-column: 1 / -1;
    justify-self: stretch;
    grid-template-columns: 40px 1fr auto;
  }
  :global(.is-phone) .mode-btn.is-stacked {
    grid-template-columns: 40px minmax(0, 1fr);
  }
  :global(.is-phone) .maxed {
    grid-column: 1 / -1;
    justify-self: start;
    text-align: left;
  }
</style>
