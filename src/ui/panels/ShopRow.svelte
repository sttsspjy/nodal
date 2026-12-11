<script lang="ts">
  // One instrument in the shop: icon, name, what it makes, how many you own, and the price.
  // The whole row is the buy button; the price lights up green when you can afford it.
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { game, type BuyAmountUI } from '../game.svelte';
  import { press } from '../motion/actions';
  import { INSTRUMENTS, NOTES, countStr, short, timeStr, unlockText } from '../copy';
  import Icon from '../Icon.svelte';

  interface Props {
    id: G.VoiceId;
    rates: G.Rates;
    amount: BuyAmountUI;
  }
  let { id, rates, amount }: Props = $props();

  const ic = $derived(INSTRUMENTS[id]);
  const view = $derived.by(() => {
    game.v;
    return G.voiceView(game.s, id, rates);
  });

  const isNew = $derived(view.revealed && view.isNew && view.owned === 0);
  const staleNew = $derived(view.isNew && view.owned > 0);
  $effect(() => {
    if (staleNew) untrack(() => game.act((s) => (G.markSeen(s, `voice:${id}`), { ok: true as const }), { quiet: true }));
  });

  const cost = $derived(amount === 1 ? view.cost1 : amount === 10 ? view.cost10 : view.maxCount > 0 ? view.costMax : view.cost1);
  const buyCount = $derived(amount === 'max' ? Math.max(1, view.maxCount) : amount);
  const affordable = $derived(amount === 1 ? view.canBuy1 : amount === 10 ? view.canBuy10 : view.maxCount >= 1);
  const wait = $derived.by(() => {
    if (affordable || !(rates.total > 0)) return null;
    const t = (cost - game.s.resonance) / rates.total;
    return t < 86400 ? `in ${timeStr(t)}` : null;
  });
  const sub = $derived.by(() => {
    if (view.owned <= 0) return `Makes ${short(view.unitRate)} / sec each`;
    return `${short(view.rate)} / sec`;
  });
  const milestone = $derived.by(() => {
    if (view.nextMilestone === null || view.owned <= 0) return null;
    const left = view.nextMilestone - view.owned;
    if (left > 10) return null;
    return { at: view.nextMilestone, step: view.milestoneStep };
  });

  // Teaser progress (locked rows): how close the unlock is.
  const teaser = $derived.by(() => {
    if (view.revealed) return null;
    const u = G.VOICE_BY_ID[id].unlock;
    let p = 0;
    if (u.kind === 'earned') p = Math.min(1, game.s.runEarned / u.amount);
    else if (u.kind === 'depth' || u.kind === 'final') p = Math.min(1, game.s.depth / u.depth);
    else if (u.kind === 'capture') p = game.s.stations.filter((x) => x.target === u.phenomenon).reduce((m, x) => Math.max(m, x.progress), 0);
    return { text: unlockText(id), p };
  });

  // ---- Feedback: the icon tile pops on a buy, the row glows on a milestone.
  let tile: HTMLElement | undefined = $state();
  let row: HTMLElement | undefined = $state();
  onMount(() =>
    game.on((e) => {
      if (game.catchingUp || game.ui.reducedMotion) return;
      if (e.type === 'voiceBought' && e.id === id && !e.auto) {
        tile?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22) rotate(-6deg)' }, { transform: 'scale(1)' }], {
          duration: 380,
          easing: 'cubic-bezier(.3,1.6,.5,1)',
        });
      }
      if (e.type === 'milestone' && e.id === id) {
        row?.animate([{ backgroundColor: 'rgb(255 214 10 / 0.45)' }, { backgroundColor: 'rgb(255 214 10 / 0)' }], { duration: 1200, easing: 'ease-out' });
      }
    }),
  );

  function buy(e: MouseEvent) {
    const amt: G.BuyAmount = e.shiftKey ? 'max' : amount;
    const r = game.act((s) => G.buyVoice(s, id, amt));
    if (r.ok) {
      const n = Number(r.detail ?? 1);
      game.announce(`Bought ${n} ${ic.name}. You own ${countStr(game.s.voices[id].owned)}.`);
    } else if (r.reason === 'cannot-afford') {
      game.announce(`Not enough ${NOTES}${wait ? `, ${wait}` : ''}.`);
    }
  }
</script>

{#if view.revealed}
  <button
    class="row"
    class:can={affordable}
    type="button"
    bind:this={row}
    onclick={buy}
    use:press={{ scale: 0.98 }}
    aria-label="{ic.name}. You own {countStr(view.owned)}. Buy {buyCount} for {short(cost)} {NOTES}{affordable ? '' : ', not enough yet'}."
  >
    <span class="tile" bind:this={tile} style="background:{ic.color}"><Icon name={ic.icon} size={28} stroke={2.2} /></span>
    <span class="body">
      <span class="name">
        {ic.name}
        {#if isNew}<span class="new">New</span>{/if}
      </span>
      <span class="sub num">
        {sub}
        {#if milestone}<span class="ms">{countStr(milestone.at)} owned: ×{milestone.step}</span>{/if}
      </span>
    </span>
    <span class="owned num" aria-hidden="true">{countStr(view.owned)}</span>
    <span class="buy">
      <span class="price num" class:on={affordable}>
        {#if amount !== 1}<span class="x">×{countStr(buyCount)}</span>{/if}
        <Icon name="note" size={14} stroke={2.8} />
        {short(cost)}
      </span>
      {#if wait}<span class="wait num">{wait}</span>{/if}
    </span>
  </button>
{:else if teaser}
  <div class="row locked" aria-label="{ic.name}, locked. {teaser.text}.">
    <span class="tile lockt"><Icon name="lock" size={22} stroke={2.2} /></span>
    <span class="body">
      <span class="name">{ic.name}</span>
      <span class="sub">{teaser.text}</span>
      <span class="bar"><i style="transform: scaleX({teaser.p.toFixed(4)})"></i></span>
    </span>
  </div>
{/if}

<style>
  .row {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr) auto auto;
    align-items: center;
    column-gap: 12px;
    width: 100%;
    min-height: 72px;
    padding: 10px 10px;
    border-radius: 16px;
    text-align: left;
    transition: background-color 160ms linear;
  }
  button.row:hover {
    background: var(--card-2);
  }
  .tile {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 14px;
    color: #fff;
    box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.12);
  }
  .lockt {
    background: var(--card-2);
    color: var(--label-3);
    box-shadow: none;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 17px;
    font-weight: 900;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .new {
    padding: 1px 7px;
    border-radius: var(--r-pill);
    background: var(--warn);
    color: #fff;
    font-size: 11px;
    font-weight: 900;
    text-transform: none;
  }
  .sub {
    font-size: 13px;
    color: var(--label-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ms {
    margin-left: 6px;
    padding: 1px 6px;
    border-radius: 6px;
    background: rgb(255 214 10 / 0.3);
    color: #8a6d00;
    font-weight: 800;
  }
  .owned {
    min-width: 2.2ch;
    text-align: right;
    font-size: 24px;
    font-weight: 900;
    color: var(--label);
  }
  .buy {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 3px;
    min-width: 92px;
  }
  .price {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 92px;
    height: 40px;
    padding: 0 12px;
    border-radius: var(--r-control);
    background: var(--off);
    color: var(--off-label);
    font-size: 16px;
    font-weight: 900;
    transition: background-color 160ms linear, color 160ms linear;
  }
  .price.on {
    background: var(--buy);
    color: #fff;
    box-shadow: 0 3px 0 var(--buy-deep);
  }
  .x {
    font-size: 12px;
    opacity: 0.85;
    margin-right: 2px;
  }
  .wait {
    font-size: 11px;
    font-weight: 800;
    color: var(--label-3);
  }
  .locked .name {
    color: var(--label-2);
  }
  .locked {
    grid-template-columns: 52px minmax(0, 1fr);
  }
  .bar {
    margin-top: 5px;
    height: 6px;
    max-width: 260px;
    border-radius: 3px;
    background: var(--card-2);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--note);
    transform-origin: 0 0;
  }
  @media (hover: none) {
    button.row:hover {
      background: none;
    }
  }
  :global(.is-phone) .row {
    grid-template-columns: 44px minmax(0, 1fr) auto auto;
    column-gap: 10px;
    min-height: 64px;
    padding: 8px 6px;
  }
  :global(.is-phone) .locked {
    grid-template-columns: 44px minmax(0, 1fr);
  }
  :global(.is-phone) .tile {
    width: 44px;
    height: 44px;
    border-radius: 12px;
  }
  :global(.is-phone) .name {
    font-size: 16px;
  }
  :global(.is-phone) .owned {
    font-size: 20px;
  }
  :global(.is-phone) .buy,
  :global(.is-phone) .price {
    min-width: 80px;
  }
  :global(.is-phone) .price {
    height: 38px;
    font-size: 15px;
    padding: 0 10px;
  }
</style>
