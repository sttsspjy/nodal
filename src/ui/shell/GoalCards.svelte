<script lang="ts">
  // Two cards under the plate: buy the next pattern, and start over with a bonus (or the bigger
  // step that replaces it: the next stage, going deeper, the final chord).
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { frameRates } from '../loop';
  import { press } from '../motion/actions';
  import { short, shortWords, times, timeStr, NOTES } from '../copy';
  import Icon from '../Icon.svelte';
  import PatternThumb from '../PatternThumb.svelte';
  import { bonusCard } from './goals';
  import { spent } from '../fx';
  import { fly } from 'svelte/transition';
  import { backOut } from 'svelte/easing';

  const mode = $derived.by(() => {
    game.v;
    const s = game.s;
    const mv = G.modeView(s);
    const rate = frameRates().total;
    const wait = !mv.canBuy && rate > 0 ? (mv.nextCost - s.resonance) / rate : null;
    const auto = s.auto.modes && G.getMods(s).autos.has('modes');
    return { ...mv, wait, auto };
  });
  const bonus = $derived.by(() => {
    game.v;
    return bonusCard(game.s);
  });
  // The start-over card waits until the first pattern is bought: before that it is hours away
  // and the pattern card gets the whole row.
  const showBonus = $derived.by(() => {
    game.v;
    const s = game.s;
    return !!bonus.sheet || s.figures.length > 1 || s.movement > 1 || s.overtonesEarned > 0 || s.stats.ringOuts > 0;
  });
  const wide = $derived(!game.ui.phone || !showBonus);

  function buyPattern() {
    const before = game.s.resonance;
    const r = game.act(G.buyMode);
    if (r.ok) {
      spent(before - game.s.resonance);
      game.announce(`New pattern. All ${NOTES} ${times(mode.perMode)}.`);
    } else game.announce(`Not enough ${NOTES} yet.`);
  }
  function openBonus() {
    if (bonus.sheet) game.openSheet(bonus.sheet);
  }
</script>

<div class="cards" class:solo={!showBonus}>
  <!-- New pattern -->
  {#if mode.unlocked}
    <button
      class="gc pattern"
      class:ready={mode.canBuy}
      type="button"
      onclick={buyPattern}
      use:press={{ scale: 0.97 }}
      aria-label="Buy a new pattern for {short(mode.nextCost)} {NOTES}. All {NOTES} {times(mode.perMode)}."
    >
      <PatternThumb figure={mode.nextFigure} size={game.ui.phone ? 44 : 56} />
      <span class="body">
        <span class="t">New pattern</span>
        {#if wide}
          <span class="s">{`All notes ${times(mode.perMode)}`}</span>
        {:else}
          <span class="price num" class:on={mode.canBuy} title="{shortWords(mode.nextCost)} {NOTES}">
            <Icon name="note" size={14} stroke={2.6} />
            {short(mode.nextCost)}
          </span>
        {/if}
      </span>
      {#if wide}
        <span class="price num" class:on={mode.canBuy} title="{shortWords(mode.nextCost)} {NOTES}">
          <Icon name="note" size={16} stroke={2.6} />
          {short(mode.nextCost)}
        </span>
        {#if !mode.canBuy && mode.wait !== null && mode.wait < 86400}
          <span class="wait num">{mode.auto ? 'Auto-buy in' : 'in'} {timeStr(mode.wait)}</span>
        {/if}
      {/if}
    </button>
  {:else}
    <div class="gc pattern locked">
      <span class="lock-tile"><Icon name="pattern" size={24} /></span>
      <span class="body">
        <span class="t">New pattern</span>
        <span class="s">Unlocks at 25 notes</span>
      </span>
    </div>
  {/if}

  <!-- Start over with a bonus -->
  {#if showBonus}
    <div class="slot" in:fly={{ y: 24, duration: game.ui.reducedMotion ? 0 : 520, easing: backOut }}>
      {#if bonus.sheet}
        <button class="gc bonus ready kind-{bonus.kind}" type="button" onclick={openBonus} use:press={{ scale: 0.97 }}>
          <span class="gem-tile">
            <Icon name={bonus.kind === 'descend' ? 'down' : bonus.kind === 'rest' ? 'star' : bonus.kind === 'ending' ? 'trophy' : 'restart'} size={26} stroke={2.4} />
          </span>
          <span class="body">
            <span class="t">{game.ui.phone ? bonus.short : bonus.title}</span>
            <span class="s num">{bonus.sub}</span>
          </span>
          {#if !game.ui.phone}<span class="go">{bonus.button}</span>{/if}
        </button>
      {:else}
        <div class="gc bonus preview" aria-label="{bonus.title}. {bonus.sub}">
          <span class="gem-tile dim"><Icon name={bonus.kind === 'previewDepth' ? 'down' : 'restart'} size={24} stroke={2.4} /></span>
          <span class="body">
            <span class="t">{game.ui.phone ? bonus.short : bonus.title}</span>
            <span class="s num">{game.ui.phone ? bonus.subShort : bonus.sub}</span>
            <span class="bar"><i style="transform: scaleX({bonus.progress.toFixed(4)})"></i></span>
          </span>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cards {
    flex: none;
    width: 100%;
    max-width: 640px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .cards.solo {
    grid-template-columns: 1fr;
  }
  /* A narrow play column (small laptop windows): one card per row, so titles and prices never collide. */
  @media (min-width: 761px) and (max-width: 940px) {
    :global(html:not(.is-phone)) .cards {
      grid-template-columns: 1fr;
    }
  }
  .slot {
    display: grid;
    min-width: 0;
  }
  .gc {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 80px;
    padding: 12px;
    border-radius: 18px;
    background: var(--card);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    color: var(--label);
    text-align: left;
    box-shadow: var(--glass-edge);
    transition: transform 160ms cubic-bezier(.2,.9,.25,1.12);
    min-width: 0;
  }
  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .t {
    font-weight: 600;
    font-size: 15px;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }
  .s {
    font-size: 12.5px;
    color: var(--label-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .price {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 36px;
    padding: 0 12px;
    border-radius: var(--r-control);
    background: var(--off);
    color: var(--off-label);
    font-weight: 600;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    transition: background-color 160ms linear, color 160ms linear;
  }
  .price.on {
    background: var(--buy);
    color: var(--on-buy);
    box-shadow: none;
  }
  .wait {
    position: absolute;
    right: 14px;
    bottom: 6px;
    font-size: 11px;
    color: var(--label-3);
    font-weight: 650;
  }
  .pattern.ready {
    box-shadow: var(--glass-edge), 0 0 0 1.5px rgb(242 196 109 / 0.7), 0 0 24px rgb(242 196 109 / 0.18);
  }
  .lock-tile,
  .gem-tile {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 12px;
    flex: none;
  }
  .lock-tile {
    background: var(--card-2);
    color: var(--label-3);
  }
  .locked .t {
    color: var(--label-2);
  }
  .gem-tile {
    background: rgb(242 196 109 / 0.14);
    color: var(--accent);
  }
  .gem-tile.dim {
    background: var(--card-2);
    color: var(--label-2);
  }
  .bonus.ready {
    box-shadow: var(--glass-edge), 0 0 0 1.5px rgb(242 196 109 / 0.7), 0 0 24px rgb(242 196 109 / 0.18);
  }
  .bonus.kind-rest,
  .bonus.kind-ending {
    box-shadow: var(--glass-edge), 0 0 0 1.5px rgb(242 196 109 / 0.7), 0 0 24px rgb(242 196 109 / 0.18);
  }
  .bonus.kind-rest .gem-tile,
  .bonus.kind-ending .gem-tile {
    background: rgb(242 196 109 / 0.15);
    color: var(--accent);
  }
  .go {
    flex: none;
    height: 36px;
    display: inline-flex;
    align-items: center;
    padding: 0 14px;
    border-radius: var(--r-control);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
    font-size: 14px;
  }
  .kind-rest .go,
  .kind-ending .go {
    background: var(--accent);
    color: var(--on-accent);
  }
  .bar {
    margin-top: 7px;
    height: 4px;
    border-radius: 2px;
    background: rgb(255 255 255 / 0.08);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent);
    border-radius: 3px;
    transform-origin: 0 0;
  }

  :global(.is-phone) .cards {
    gap: 8px;
  }
  :global(.is-phone) .gc {
    min-height: 60px;
    padding: 8px;
    gap: 8px;
    border-radius: 16px;
  }
  :global(.is-phone) .t {
    font-size: 14px;
  }
  :global(.is-phone) .s {
    font-size: 12px;
  }
  :global(.is-phone) .lock-tile,
  :global(.is-phone) .gem-tile {
    width: 40px;
    height: 40px;
    border-radius: 11px;
  }
  :global(.is-phone) .price {
    align-self: flex-start;
    height: 30px;
    margin-top: 3px;
    padding: 0 10px;
    font-size: 14px;
  }
  :global(.is-phone) .go {
    height: 34px;
    padding: 0 10px;
    font-size: 13px;
  }
</style>
