<script lang="ts">
  // Upgrades, bought with gems. The start-over card sits on top (that is where gems come from);
  // then what you can buy now, what to save up for, what is locked behind another upgrade, and
  // what you own.
  import { onMount } from 'svelte';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { GEMS, STAGES, UPGRADE_COPY, countStr, short, upgradeName } from '../copy';
  import Icon from '../Icon.svelte';
  import { bonusCard } from '../shell/goals';

  const view = $derived.by(() => {
    game.v;
    const s = game.s;
    const all = G.upgradesView(s);
    const buy: G.UpgradeView[] = [];
    const save: G.UpgradeView[] = [];
    const locked: G.UpgradeView[] = [];
    const owned: G.UpgradeView[] = [];
    let hidden = 0;
    for (const u of all) {
      if (u.status === 'owned') owned.push(u);
      else if (u.status === 'hidden') hidden++;
      else if (u.status === 'locked') locked.push(u);
      else if (u.affordable) buy.push(u);
      else save.push(u);
    }
    const byCost = (a: G.UpgradeView, b: G.UpgradeView) => a.cost - b.cost;
    buy.sort(byCost);
    save.sort(byCost);
    locked.sort(byCost);
    return { buy, save, locked, owned, hidden, gems: s.overtones };
  });
  const bonus = $derived.by(() => {
    game.v;
    return bonusCard(game.s);
  });
  const nextStage = $derived.by(() => {
    game.v;
    return game.s.movement < 3 ? STAGES[(game.s.movement + 1) as 2 | 3] : null;
  });

  let showOwned = $state(false);

  function buy(u: G.UpgradeView) {
    const r = game.act((s) => G.buyUpgrade(s, u.id));
    if (!r.ok && r.reason === 'cannot-afford') game.announce(`Not enough ${GEMS}.`);
  }

  // The bought row flashes on its way to "Owned".
  onMount(() =>
    game.on((e) => {
      if (e.type === 'upgradeBought' && !game.ui.reducedMotion) {
        const el = document.querySelector<HTMLElement>('.gems-head');
        el?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.3,1.6,.5,1)' });
      }
    }),
  );
</script>

<div class="up">
  <div class="head">
    <h2>Upgrades</h2>
    <span class="gems-head num"><span class="gi"><Icon name="gem" size={16} stroke={2.4} /></span>{countStr(view.gems)} {GEMS}</span>
  </div>

  <!-- Where gems come from -->
  <div class="start" class:ready={!!bonus.sheet}>
    <div class="st-top">
      <span class="st-ic"><Icon name={bonus.kind === 'descend' || bonus.kind === 'previewDepth' ? 'down' : 'restart'} size={26} stroke={2.4} /></span>
      <div class="st-body">
        <p class="st-t">{bonus.title}</p>
        <p class="st-s num">{bonus.sub}</p>
      </div>
      {#if bonus.sheet}
        <button class="btn st-btn" type="button" onclick={() => game.openSheet(bonus.sheet!)} use:press={{ scale: 0.96 }}>{bonus.button}</button>
      {/if}
    </div>
    {#if !bonus.sheet}
      <div class="bar"><i style="transform: scaleX({bonus.progress.toFixed(4)})"></i></div>
    {/if}
    <p class="st-note">
      {#if bonus.kind === 'descend' || bonus.kind === 'previewDepth'}
        Going deeper starts the run over, gives gems, and makes every note count for more.
      {:else}
        You keep gems, upgrades, chords and the patterns you found. Notes, instruments and the pattern level start again.
      {/if}
    </p>
  </div>

  {#if view.buy.length}
    <h3>Ready to buy</h3>
    {#each view.buy as u (u.id)}
      {@render row(u, 'buy')}
    {/each}
  {/if}
  {#if view.save.length}
    <h3>Save up for</h3>
    {#each view.save as u (u.id)}
      {@render row(u, 'save')}
    {/each}
  {/if}
  {#if view.locked.length}
    <h3>Locked</h3>
    {#each view.locked as u (u.id)}
      {@render row(u, 'locked')}
    {/each}
  {/if}
  {#if view.hidden > 0 && nextStage}
    <p class="later"><Icon name="lock" size={16} stroke={2.4} /> {view.hidden} more upgrades in Stage {nextStage.n}: {nextStage.name}</p>
  {/if}
  {#if view.owned.length}
    <button class="owned-h" type="button" aria-expanded={showOwned} onclick={() => (showOwned = !showOwned)}>
      <span>Owned ({view.owned.length})</span>
      <span class="chev" class:open={showOwned}><Icon name="chevron" size={18} stroke={2.6} /></span>
    </button>
    {#if showOwned}
      {#each view.owned as u (u.id)}
        {@render row(u, 'owned')}
      {/each}
    {/if}
  {/if}
</div>

{#snippet row(u: G.UpgradeView, kind: 'buy' | 'save' | 'locked' | 'owned')}
  {@const c = UPGRADE_COPY[u.id]}
  <div class="row {kind}">
    <span class="tile"><Icon name={kind === 'locked' ? 'lock' : (c?.icon ?? 'boost')} size={24} stroke={2.2} /></span>
    <span class="body">
      <span class="name">{c?.name ?? u.name}</span>
      <span class="text">
        {#if kind === 'locked'}
          Needs {u.requires.filter((r) => !game.s.upgrades.includes(r)).map(upgradeName).join(' and ')}
        {:else}
          {c?.text ?? u.text}
        {/if}
      </span>
    </span>
    {#if kind === 'owned'}
      <span class="have"><Icon name="check" size={20} stroke={3} /></span>
    {:else}
      <button
        class="price num"
        class:on={kind === 'buy'}
        type="button"
        disabled={kind !== 'buy'}
        onclick={() => buy(u)}
        use:press={{ scale: 0.95 }}
        aria-label="Buy {c?.name ?? u.name} for {short(u.cost)} {GEMS}"
      >
        <Icon name="gem" size={15} stroke={2.6} />
        {short(u.cost)}
      </button>
    {/if}
  </div>
{/snippet}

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
  .gems-head {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 12px 0 4px;
    border-radius: var(--r-pill);
    background: rgb(169 199 245 / 0.10);
    color: var(--gem);
    font-weight: 600;
  }
  .gi {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: rgb(169 199 245 / 0.16);
    color: var(--gem);
  }
  .start {
    margin: 0 4px 8px;
    padding: 14px;
    border-radius: 18px;
    background: var(--card-2);
  }
  .start.ready {
    background: rgb(242 196 109 / 0.10);
    box-shadow: inset 0 0 0 1px rgb(242 196 109 / 0.35);
  }
  .st-top {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .st-ic {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: var(--card-3);
    color: var(--label-2);
    flex: none;
  }
  .ready .st-ic {
    background: rgb(242 196 109 / 0.16);
    color: var(--accent);
  }
  .st-body {
    flex: 1;
    min-width: 0;
  }
  .st-t {
    font-weight: 600;
    font-size: 15px;
  }
  .st-s {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    color: var(--label-2);
  }
  .ready .st-s {
    color: var(--label);
    font-weight: 600;
  }
  .st-btn {
    background: var(--accent);
    color: var(--on-accent);
    min-height: 44px;
    padding: 0 18px;
  }
  .st-note {
    margin-top: 10px;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--label-2);
    font-weight: 450;
  }
  .ready .st-note {
    color: var(--label-2);
  }
  .bar {
    margin-top: 12px;
    height: 4px;
    border-radius: 2px;
    background: rgb(255 255 255 / 0.10);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--accent);
    transform-origin: 0 0;
  }
  h3 {
    margin: 16px 8px 4px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--label-3);
  }
  .row {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 12px;
    padding: 8px 6px;
    border-radius: 14px;
  }
  .tile {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 11px;
    background: rgb(169 199 245 / 0.14);
    color: var(--gem);
  }
  .save .tile {
    background: rgb(169 199 245 / 0.24);
  }
  .locked .tile,
  .owned .tile {
    background: var(--card-2);
    color: var(--label-3);
    box-shadow: none;
  }
  .owned .tile {
    color: var(--gem);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .name {
    font-size: 14.5px;
    font-weight: 600;
  }
  .text {
    font-size: 12.5px;
    color: var(--label-2);
    line-height: 1.3;
  }
  .locked .name {
    color: var(--label-2);
  }
  .price {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 72px;
    height: 34px;
    padding: 0 11px;
    border-radius: var(--r-control);
    background: var(--off);
    color: var(--off-label);
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .price.on {
    background: rgb(169 199 245 / 0.16);
    color: var(--gem);
    box-shadow: none;
  }
  .have {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: rgb(242 196 109 / 0.14);
    color: var(--accent);
  }
  .later {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 14px 6px 0;
    font-size: 14px;
    color: var(--label-3);
    font-weight: 650;
  }
  .owned-h {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 48px;
    margin-top: 12px;
    padding: 0 14px;
    border-radius: 14px;
    background: var(--card-2);
    font-weight: 600;
    font-size: 15px;
    color: var(--label-2);
  }
  .chev {
    transition: transform 200ms ease-out;
  }
  .chev.open {
    transform: rotate(90deg);
  }
</style>
