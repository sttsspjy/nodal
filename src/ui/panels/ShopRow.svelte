<script lang="ts">
  // One instrument in the shop: icon, name, what it makes, how many you own, and the price.
  // The whole row is the buy button; the price lights up green when you can afford it.
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { game, type BuyAmountUI } from '../game.svelte';
  import { press } from '../motion/actions';
  import { INSTRUMENTS, NOTES, countStr, short, timeStr, unlockText } from '../copy';
  import Icon from '../Icon.svelte';
  import { spent } from '../fx';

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

  // ---- Feedback: the icon tile pops and the count bounces on a buy; the first one of an
  // instrument gets a bigger pop with a burst; the row glows on a milestone; a press you cannot
  // afford shakes the price.
  let tile: HTMLElement | undefined = $state();
  let row: HTMLElement | undefined = $state();
  let ownedEl: HTMLElement | undefined = $state();
  let priceEl: HTMLElement | undefined = $state();
  let burst: HTMLElement | undefined = $state();
  const SPRING = 'cubic-bezier(.3,1.6,.5,1)';
  onMount(() =>
    game.on((e) => {
      if (game.catchingUp || game.ui.reducedMotion) return;
      if (e.type === 'voiceBought' && e.id === id && !e.auto) {
        const first = e.owned === e.count;
        tile?.animate(
          first
            ? [{ transform: 'scale(1)' }, { transform: 'scale(1.45) rotate(-10deg)' }, { transform: 'scale(0.92) rotate(4deg)' }, { transform: 'scale(1)' }]
            : [{ transform: 'scale(1)' }, { transform: 'scale(1.22) rotate(-6deg)' }, { transform: 'scale(1)' }],
          { duration: first ? 700 : 380, easing: SPRING },
        );
        ownedEl?.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-8px) scale(1.35)', color: ic.color }, { transform: 'translateY(0) scale(1)' }], {
          duration: 420,
          easing: SPRING,
        });
        if (first && burst) {
          for (let i = 0; i < 10; i++) {
            const dot = document.createElement('i');
            dot.style.background = i % 2 ? ic.color : 'var(--note)';
            burst.appendChild(dot);
            const a = (i / 10) * Math.PI * 2;
            const d = 38 + Math.random() * 14;
            const an = dot.animate(
              [
                { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
                { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(0.3)`, opacity: 0 },
              ],
              { duration: 620, easing: 'cubic-bezier(.15,.7,.3,1)' },
            );
            an.onfinish = () => dot.remove();
          }
        }
      }
      if (e.type === 'milestone' && e.id === id) {
        row?.animate([{ backgroundColor: 'rgb(255 214 10 / 0.45)' }, { backgroundColor: 'rgb(255 214 10 / 0)' }], { duration: 1200, easing: 'ease-out' });
      }
    }),
  );

  function buy(e: MouseEvent) {
    const amt: G.BuyAmount = e.shiftKey ? 'max' : amount;
    const before = game.s.resonance;
    const r = game.act((s) => G.buyVoice(s, id, amt));
    if (r.ok) {
      spent(before - game.s.resonance);
      const n = Number(r.detail ?? 1);
      game.announce(`Bought ${n} ${ic.name}. You own ${countStr(game.s.voices[id].owned)}.`);
    } else if (r.reason === 'cannot-afford') {
      if (!game.ui.reducedMotion)
        priceEl?.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
          { duration: 300, easing: 'ease-out' },
        );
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
    <span class="tile-wrap">
      <span class="tile" bind:this={tile} style="background:{ic.color}"><Icon name={ic.icon} size={28} stroke={2.2} /></span>
      <span class="burst" bind:this={burst} aria-hidden="true"></span>
    </span>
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
    <span class="owned num" aria-hidden="true" bind:this={ownedEl}>{countStr(view.owned)}</span>
    <span class="buy">
      <span class="price num" class:on={affordable} bind:this={priceEl}>
        {#if amount !== 1}<span class="x">×{countStr(buyCount)}</span>{/if}
        <Icon name="note" size={14} stroke={2.8} />
        {short(cost)}
      </span>
      {#if wait}<span class="wait num">{wait}</span>{/if}
    </span>
  </button>
{:else if teaser}
  <div class="row locked" aria-label="{ic.name}, locked. {teaser.text}.">
    <span class="lockt"><Icon name="lock" size={16} stroke={2.4} /></span>
    <span class="quiet"><b>{ic.name}</b> · {teaser.text}</span>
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
  .tile-wrap {
    position: relative;
    display: grid;
  }
  .burst {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 0;
    height: 0;
    pointer-events: none;
  }
  .burst :global(i) {
    position: absolute;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
  }
  .lockt {
    display: grid;
    place-items: center;
    width: 52px;
    color: var(--label-3);
  }
  .quiet {
    font-size: 14px;
    color: var(--label-3);
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .quiet b {
    color: var(--label-2);
    font-weight: 900;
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
  .locked {
    grid-template-columns: 52px minmax(0, 1fr);
    min-height: 44px;
    padding-top: 4px;
    padding-bottom: 4px;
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
    min-height: 44px;
  }
  :global(.is-phone) .lockt {
    width: 44px;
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
