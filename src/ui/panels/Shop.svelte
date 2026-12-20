<script lang="ts">
  // The shop: this stage's instruments (and the next one, locked), earlier stages folded into
  // one row each, the buy amount and the auto-buy switch.
  import { onMount } from 'svelte';
  import * as G from '../../game';
  import { game, type BuyAmountUI } from '../game.svelte';
  import { frameRates } from '../loop';
  import { press } from '../motion/actions';
  import { STAGES, countStr, shortWords } from '../copy';
  import Icon from '../Icon.svelte';
  import Seg from '../Seg.svelte';
  import Toggle from '../Toggle.svelte';
  import ShopRow from './ShopRow.svelte';
  import { HANDS, autoOn, ownsAuto } from '../voices/auto';

  type M = 1 | 2 | 3;
  const movement = $derived.by(() => {
    game.v;
    return game.s.movement as M;
  });
  const rates = $derived.by(() => {
    game.v;
    return frameRates();
  });

  // Row ids only (rows are not rebuilt each frame).
  const ids = $derived.by(() => {
    game.v;
    const s = game.s;
    const out: Record<M, G.VoiceId[]> = { 1: [], 2: [], 3: [] };
    let teaser = false;
    for (const def of G.VOICES) {
      const m = def.movement as M;
      if (m > s.movement) break;
      if (s.voices[def.id].revealed) out[m].push(def.id);
      else if (!teaser && m === s.movement) {
        out[m].push(def.id);
        teaser = true;
      }
    }
    return out;
  });
  const idsKey = $derived(JSON.stringify(ids));
  const rowIds = $derived.by(() => {
    idsKey;
    return ids;
  });

  const AMOUNTS: { value: BuyAmountUI; label: string }[] = [
    { value: 1, label: '×1' },
    { value: 10, label: '×10' },
    { value: 'max', label: 'Max' },
  ];
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'b' && e.key !== 'B') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (game.ui.sheet || game.ui.settingsOpen || game.ui.ceremony) return;
      const i = AMOUNTS.findIndex((a) => a.value === game.ui.buyAmount);
      game.ui.buyAmount = AMOUNTS[(i + 1) % AMOUNTS.length].value;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hands = $derived.by(() => {
    game.v;
    const h = HANDS[movement];
    return ownsAuto(game.s, h.key) ? { key: h.key, on: autoOn(game.s, h.key) } : null;
  });

  // The first minutes: four lines on how the game works, until the second instrument is bought.
  const howTo = $derived.by(() => {
    game.v;
    const s = game.s;
    return s.movement === 1 && s.overtonesEarned === 0 && s.voices.glass.owned === 0 && s.stats.ringOuts === 0;
  });

  // Earlier stages fold into one row each.
  let open = $state<Record<number, boolean>>({});
  const folds = $derived.by(() => {
    game.v;
    const out: { m: M; owned: number; rate: number; n: number }[] = [];
    for (let m = 1 as M; m < movement; m = (m + 1) as M) {
      let owned = 0;
      let rate = 0;
      for (const id of rowIds[m]) {
        owned += game.s.voices[id].owned;
        rate += rates.voices[id] ?? 0;
      }
      out.push({ m, owned, rate, n: rowIds[m].length });
    }
    return out;
  });
</script>

<div class="shop">
  <div class="head">
    <h2>Instruments</h2>
    <div class="tools">
      {#if hands}
        <Toggle
          checked={hands.on}
          label="Auto-buy"
          showLabel
          onchange={(on) => game.act((s) => G.setAuto(s, hands!.key, on))}
        />
      {/if}
      <Seg items={AMOUNTS} value={game.ui.buyAmount} onselect={(v) => (game.ui.buyAmount = v)} label="How many to buy" />
    </div>
  </div>

  {#each folds as f (f.m)}
    <button class="fold" type="button" aria-expanded={!!open[f.m]} onclick={() => (open[f.m] = !open[f.m])} use:press={{ scale: 0.98 }}>
      <span class="fold-t">{STAGES[f.m].name} instruments</span>
      <span class="fold-s num">{countStr(f.owned)} owned · {shortWords(f.rate)} / sec</span>
      <span class="chev" class:open={open[f.m]}><Icon name="chevron" size={18} stroke={2.6} /></span>
    </button>
    {#if open[f.m]}
      <div class="rows">
        {#each rowIds[f.m] as id (id)}
          <ShopRow {id} {rates} amount={game.ui.buyAmount} />
        {/each}
      </div>
    {/if}
  {/each}

  {#if folds.length}
    <h3 class="sub-h">{STAGES[movement].name} instruments</h3>
  {/if}
  <div class="rows">
    {#each rowIds[movement] as id (id)}
      <ShopRow {id} {rates} amount={game.ui.buyAmount} />
    {/each}
  </div>

  {#if howTo}
    <div class="howto">
      <h3>How to play</h3>
      <ol>
        <li><span class="hi" style="background:rgb(242 196 109 / 0.15);color:var(--accent)"><Icon name="hand" size={20} stroke={2.4} /></span>Hold the plate to make notes.</li>
        <li><span class="hi" style="background:rgb(242 196 109 / 0.15);color:var(--accent)"><Icon name="bag" size={20} stroke={2.4} /></span>Buy instruments. They make notes for you.</li>
        <li><span class="hi" style="background:rgb(242 196 109 / 0.15);color:var(--accent)"><Icon name="pattern" size={20} stroke={2.4} /></span>Buy new patterns. Each one multiplies everything.</li>
        <li><span class="hi" style="background:rgb(169 199 245 / 0.15);color:var(--gem)"><Icon name="gem" size={20} stroke={2.2} /></span>Later, start over with a bonus to earn gems.</li>
      </ol>
    </div>
  {/if}
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 6px 8px;
    flex-wrap: wrap;
  }
  h2 {
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .fold {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto auto;
    align-items: center;
    width: 100%;
    min-height: 56px;
    margin: 4px 0;
    padding: 10px 14px;
    border-radius: 14px;
    background: var(--card-2);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.06);
    text-align: left;
  }
  .fold-t {
    font-weight: 600;
    font-size: 14.5px;
    letter-spacing: -0.01em;
  }
  .fold-s {
    grid-row: 2;
    font-size: 12.5px;
    color: var(--label-2);
    font-variant-numeric: tabular-nums;
  }
  .chev {
    grid-row: 1 / span 2;
    grid-column: 2;
    color: var(--label-3);
    transition: transform 200ms ease-out;
  }
  .chev.open {
    transform: rotate(90deg);
  }
  .sub-h {
    margin: 14px 8px 4px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--label-3);
  }
  .howto {
    margin: 18px 4px 0;
    padding: 16px;
    border-radius: 18px;
    background: var(--card-2);
  }
  .howto h3 {
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 10px;
  }
  .howto ol {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .howto li {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 15px;
    font-weight: 600;
  }
  .hi {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    flex: none;
  }
  :global(.is-phone) h2 {
    font-size: 19px;
  }
  :global(.is-phone) .head {
    padding: 4px 4px 6px;
  }
</style>
