<script lang="ts">
  // A voice row (DESIGN 5.7): tuning fraction | name + dynamic / sub-line | owned | cost / wait.
  // The whole row is one button. Every state: affordable (lit), unaffordable (in shade, with the
  // wait), newly revealed (lamp dot, lamp name, its one true sentence), silhouette (the next
  // voice: only its frequency and what reveals it).
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { game, type BuyAmountUI } from '../game.svelte';
  import { count, countText, dynamic, hz, num, numText, waitText } from '../format';
  import { press, roll } from '../motion/actions';
  import { SpringValue } from '../motion/spring';
  import { isReduced } from '../motion/reduced';
  import { FLAVOR, TEASER, lowerName } from './copy';

  interface Props {
    id: G.VoiceId;
    rates: G.Rates;
    amount: BuyAmountUI;
    /** Open with the reveal spring (the row appeared during play, not on load). */
    reveal: boolean;
  }

  let { id, rates, amount, reveal }: Props = $props();

  const view = $derived.by(() => {
    game.v;
    return G.voiceView(game.s, id, rates);
  });

  // New until the first unit is owned (by hand or by the hands); then the key is acknowledged.
  const isNew = $derived(view.revealed && view.isNew && view.owned === 0);
  const staleNew = $derived(view.isNew && view.owned > 0);
  $effect(() => {
    if (staleNew) untrack(() => game.act((s) => (G.markSeen(s, `voice:${id}`), { ok: true as const }), { quiet: true }));
  });
  const cost = $derived(amount === 1 ? view.cost1 : amount === 10 ? view.cost10 : view.maxCount > 0 ? view.costMax : view.cost1);
  const buyCount = $derived(amount === 'max' ? Math.max(1, view.maxCount) : amount);
  const affordable = $derived(amount === 1 ? view.canBuy1 : amount === 10 ? view.canBuy10 : view.maxCount >= 1);
  const waitSeconds = $derived(affordable ? 0 : rates.total > 0 ? (cost - game.s.resonance) / rates.total : Infinity);
  const wait = $derived(affordable ? null : waitText(waitSeconds));

  // Tuned frequency = the fork's A (440 Hz, lowered an octave per octave of descent) × the ratio.
  const tunedHz = $derived.by(() => {
    const [n, d] = view.ratio.split('/').map(Number);
    const r = n > 0 && d > 0 ? n / d : 1;
    return (440 / Math.pow(2, game.s.depth)) * r;
  });

  const sub = $derived.by(() => {
    if (view.owned <= 0) return hz(tunedHz);
    let t = `${hz(tunedHz)}, ${num(view.rate)} per second`;
    // The next doubling, once it is 10 units away or fewer (13.7), so the flourish is anticipated.
    if (view.nextMilestone !== null && view.nextMilestone - view.owned <= 10 && !flourish) {
      t += `. <span class="ms-next">${msFactor} at ${count(view.nextMilestone)}</span>`;
    } else if (flourish) {
      t += ` <span class="ms-badge">${msFactor}</span>`;
    }
    return t;
  });
  // The per-milestone factor (2, or 2.5 with the right harmonic): milestoneMult = factor ^ count.
  const msFactor = $derived.by(() => {
    let c = 0;
    for (const m of G.MILESTONES) if (view.owned >= m) c++;
    const f = c > 0 ? Math.pow(view.milestoneMult, 1 / c) : 2;
    return `×${String(Math.round(f * 100) / 100)}`;
  });

  const unlock = $derived.by(() => {
    const def = G.VOICE_BY_ID[id];
    const u = (def as unknown as { unlock: { kind: string; amount?: number; phenomenon?: string; depth?: number } }).unlock;
    switch (u.kind) {
      case 'earned':
        return { html: `Heard at ${num(u.amount ?? 0)} resonance`, text: `Heard at ${numText(u.amount ?? 0)} resonance` };
      case 'capture': {
        const ph = G.PHENOMENA.find((p) => p.id === u.phenomenon);
        const t = `Heard when a station records ${ph ? ph.name.toLowerCase() : 'it'}`;
        return { html: t, text: t };
      }
      case 'depth': {
        const t = `Heard ${u.depth} octaves below middle C`;
        return { html: t, text: t };
      }
      case 'final': {
        const t = `Heard ${u.depth} octaves down, beside Perseus`;
        return { html: t, text: t };
      }
      default:
        return { html: '', text: '' };
    }
  });

  // The teaser's goal (13.7): a 1 px lamp line under the hint, and "in about 4m".
  const teaserGoal = $derived.by(() => {
    if (view.revealed) return null;
    const u = (G.VOICE_BY_ID[id] as unknown as { unlock: { kind: string; amount?: number } }).unlock;
    if (u.kind !== 'earned' || !u.amount) return null;
    const progress = G.logProgress(game.s.runEarned, u.amount);
    const left = u.amount - game.s.runEarned;
    const eta = left > 0 && rates.total > 0 ? left / rates.total : null;
    return { progress, eta: eta !== null && eta < 86400 * 30 ? `in about ${Math.max(1, Math.ceil(eta / 60))}m` : null };
  });

  const ariaLabel = $derived.by(() => {
    const name = lowerName(view.name);
    const c = numText(cost);
    if (affordable) return `Buy ${buyCount} ${name} for ${c}. ${countText(view.owned)} owned.`;
    return `${view.name}, ${c}${wait ? `, affordable ${wait}` : ''}. ${countText(view.owned)} owned.`;
  });

  // ---- Milestone flourish (13.7): the owned count flashes lamp and fades back over 1.2 s, a lamp
  // line runs along the row's foot, and "×2" sits after the rate for 2.4 s.
  let milestone = $state(false);
  let flourish = $state(false);
  let sweep: HTMLElement | undefined = $state();
  let msTimer = 0;
  let flTimer = 0;
  onMount(() => {
    const off = game.on((e) => {
      if (e.type === 'milestone' && e.id === id && !game.catchingUp) {
        milestone = true;
        flourish = true;
        clearTimeout(msTimer);
        clearTimeout(flTimer);
        msTimer = window.setTimeout(() => (milestone = false), 120);
        flTimer = window.setTimeout(() => (flourish = false), 2400);
        if (sweep && !isReduced()) {
          sweep.style.opacity = '1';
          const s = new SpringValue(0, 'reveal', (x) => sweep && (sweep.style.transform = `scaleX(${Math.max(0, x).toFixed(4)})`), 1e-3);
          s.to(1, {
            onRest: () => sweep?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards', easing: 'ease-out' }),
          });
        }
        game.announce(`${view.name}: ${countText(e.owned)} owned. Twice as strong.`);
      }
    });
    return () => {
      off();
      clearTimeout(msTimer);
      clearTimeout(flTimer);
    };
  });

  function buy(e: MouseEvent) {
    const amt: G.BuyAmount = e.shiftKey ? 'max' : amount;
    const name = lowerName(view.name);
    const r = game.act((s) => G.buyVoice(s, id, amt));
    if (r.ok) {
      const n = Number(r.detail ?? 1);
      game.announce(`Bought ${n} ${name}. ${countText(game.s.voices[id].owned)} owned.`);
    } else if (r.reason === 'cannot-afford') {
      game.announce(`Not enough resonance.${wait ? ` ${wait.charAt(0).toUpperCase()}${wait.slice(1)}.` : ''}`);
    }
  }

  // ---- Reveal: the row opens from 0 to its height with the reveal spring, pushing rows below.
  let opened = false;
  function opener(node: HTMLElement, wanted: boolean) {
    const on = wanted && !opened;
    opened = true;
    if (!on || isReduced()) {
      if (on) {
        node.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      }
      return;
    }
    const h = node.scrollHeight;
    node.style.height = '0px';
    node.style.overflow = 'hidden';
    const s = new SpringValue(0, 'reveal', (x) => {
      node.style.height = `${Math.max(0, x).toFixed(2)}px`;
      node.style.opacity = String(Math.min(1, Math.max(0, x / h)));
    }, 0.05);
    s.to(h, {
      onRest: () => {
        node.style.height = '';
        node.style.overflow = '';
        node.style.opacity = '';
      },
    });
    return { destroy: () => s.stop() };
  }
</script>

{#if view.revealed}
  <div
    class="voice"
    class:is-affordable={affordable}
    class:is-new={isNew}
    class:is-milestone={milestone}
    role="listitem"
    use:opener={reveal}
  >
    <button class="voice-btn" type="button" aria-label={ariaLabel} onclick={buy} use:press={{ scale: 0.985 }}>
      <span class="v-ratio frac" aria-hidden={view.owned <= 0}>{view.owned > 0 ? view.ratio : '–'}</span>
      <span class="v-name"
        >{view.name}{#if view.owned > 0}<span class="dyn" title="{Math.round(view.share * 100)}% of the hum"
            >{dynamic(view.share)}</span
          >{/if}</span
      >
      {#if isNew}
        <span class="v-sub v-flavor">{FLAVOR[id]}</span>
      {:else}
        <span class="v-sub num">{@html sub}</span>
      {/if}
      <span class="v-owned num" use:roll={{ value: view.owned, as: 'count' }}></span>
      <i class="ms-sweep" bind:this={sweep} aria-hidden="true"></i>
      <span class="v-cost num" use:roll={{ value: cost, as: 'short' }}></span>
      {#if amount === 'max' && affordable}
        <span class="v-wait num">Buy {count(view.maxCount)}</span>
      {:else if wait}
        <span class="v-wait num">{wait}</span>
      {/if}
    </button>
  </div>
{:else}
  <div class="voice is-silhouette" role="listitem" use:opener={reveal}>
    <div class="voice-btn" aria-label="{TEASER[id]}. {unlock.text}.">
      <span class="v-ratio frac" aria-hidden="true"></span>
      <span class="v-name">{TEASER[id]}</span>
      <span class="v-sub num">{@html unlock.html}</span>
      {#if teaserGoal}
        {#if teaserGoal.eta}<span class="v-wait num">{teaserGoal.eta}</span>{/if}
        <span class="t-line" aria-hidden="true"><i style="transform: scaleX({teaserGoal.progress.toFixed(4)})"></i></span>
      {/if}
    </div>
  </div>
{/if}

<style>
  .voice {
    position: relative;
  }
  .voice-btn {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) 54px 96px;
    grid-template-rows: auto auto;
    column-gap: 10px;
    align-items: baseline;
    width: calc(100% + 24px);
    margin: 0 -12px; /* the lit fill bleeds past the column; the text stays on the column edges */
    min-height: var(--row-h);
    padding: 9px 12px;
    border-radius: var(--r-row);
    transition: background-color 160ms linear;
    text-align: left;
  }
  button.voice-btn:hover {
    background: var(--c-surface);
  }
  .voice.is-affordable button.voice-btn:hover {
    background: var(--lamp-glow);
  }
  .v-ratio {
    grid-row: 1 / span 2;
    align-self: center;
    font-size: 22px;
    color: var(--c-text-muted);
    text-align: center;
  }
  .v-name {
    grid-column: 2;
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-name);
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 200ms linear;
  }
  .v-name .dyn {
    font-size: 15px;
    color: var(--c-text-muted);
    margin-left: 8px;
  }
  .v-sub {
    grid-column: 2;
    grid-row: 2;
    font-size: 13px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    margin-top: 3px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .v-owned {
    grid-column: 3;
    grid-row: 1 / span 2;
    align-self: center;
    text-align: right;
    font-size: var(--t-title);
    font-weight: var(--w-light);
    transition: color 900ms linear;
  }
  .v-cost {
    grid-column: 4;
    grid-row: 1;
    text-align: right;
    font-weight: var(--w-medium);
    font-size: 16px;
    color: var(--c-unaffordable);
    white-space: nowrap;
    transition: color 160ms linear;
  }
  .v-wait {
    grid-column: 4;
    grid-row: 2;
    text-align: right;
    font-size: 12px;
    color: var(--c-text-muted);
    margin-top: 3px;
    white-space: nowrap;
  }
  .voice.is-affordable .v-cost {
    color: var(--c-affordable);
  }
  .voice.is-new .v-name {
    color: var(--c-new);
  }
  .voice.is-new .v-name::before {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--c-new);
    margin-right: 8px;
    vertical-align: 3px;
  }
  .v-flavor {
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 14px;
    letter-spacing: 0;
    white-space: normal;
  }
  .voice.is-new .v-owned {
    color: var(--c-locked);
  }
  .voice.is-milestone .v-owned {
    color: var(--c-new);
    transition: color 60ms linear;
  }
  .v-owned {
    transition: color 1200ms linear;
  }
  .ms-sweep {
    position: absolute;
    left: 48px;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--lamp);
    transform-origin: 0 0;
    transform: scaleX(0);
    opacity: 0;
    pointer-events: none;
  }
  .v-sub :global(.ms-next) {
    color: var(--c-text-muted);
  }
  .v-sub :global(.ms-badge) {
    color: var(--c-new);
    margin-left: 4px;
  }
  .t-line {
    grid-column: 2;
    grid-row: 3;
    position: relative;
    display: block;
    height: 1px;
    margin-top: 7px;
    background: var(--c-rule);
    overflow: hidden;
    max-width: 280px;
  }
  .t-line i {
    position: absolute;
    inset: 0;
    background: var(--lamp);
    opacity: 0.8;
    transform-origin: 0 0;
  }
  .is-silhouette .v-name {
    color: var(--c-locked);
  }
  .is-silhouette .v-sub {
    color: var(--c-locked);
  }
  @media (hover: none) {
    button.voice-btn:hover,
    .voice.is-affordable button.voice-btn:hover {
      background: none;
    }
  }
  :global(.is-phone) .voice-btn {
    grid-template-columns: 30px minmax(0, 1fr) 40px 76px;
    column-gap: 8px;
    width: calc(100% + 16px);
    margin: 0 -8px;
    padding: 9px 8px;
    min-height: var(--row-h-phone);
  }
  :global(.is-phone) .v-ratio {
    font-size: 17px;
  }
  :global(.is-phone) .v-name {
    font-size: 17px;
  }
  :global(.is-phone) .v-name .dyn {
    font-size: 14px;
    margin-left: 6px;
  }
  :global(.is-phone) .v-sub {
    font-size: 12.5px;
  }
  :global(.is-phone) .v-owned {
    font-size: var(--t-name);
  }
  :global(.is-phone) .v-cost {
    font-size: 15px;
  }
</style>
