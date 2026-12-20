<script lang="ts">
  // The big moments: starting over with a bonus, a new stage, going deeper, and the final chord.
  // A card pops up over the game with what you got and one button to carry on. It always ends
  // with game.endCeremony(), so the plate and sound go back to the game.
  import { onMount, tick, untrack } from 'svelte';
  import * as G from '../../game';
  import { game, type Ceremony } from '../game.svelte';
  import { press } from '../motion/actions';
  import { setLook, type Look } from '../motion/look';
  import { setPlateLook } from '../bridge/plate';
  import { GEMS, NOTES, STAGES, countStr } from '../copy';
  import Icon from '../Icon.svelte';
  import type { Icon as IconName } from '../icons';

  interface Card {
    kind: Ceremony['kind'];
    icon: IconName;
    color: string;
    kicker: string;
    title: string;
    lines: string[];
    button: string;
    second?: { label: string; go: () => void };
  }

  let card = $state<Card | null>(null);
  let leaving = $state(false);
  let current: number | null = null;
  let btn: HTMLButtonElement | undefined = $state();
  let confetti: HTMLDivElement | undefined = $state();
  let timers: number[] = [];
  /**
   * A see-through copy of the card for a moment at start-up (while the page's own start-up
   * stalls anyway): the first time the browser paints a card like this it prepares its GPU
   * programs, which would otherwise stall the frame the real card pops up on (50-100 ms).
   */
  let warm = $state(false);
  onMount(() => {
    let off = 0;
    const on = window.setTimeout(() => {
      warm = true;
      off = window.setTimeout(() => (warm = false), 700);
    }, 60);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  });
  /** Offset (px) from the viewport centre to the world's centre: the card sits over the world, not the shop. */
  let off = $state({ x: 0, y: 0 });

  function placeOnWorld() {
    const slot = document.querySelector<HTMLElement>('[data-world-slot]');
    if (!slot || game.ui.phone) {
      off = { x: 0, y: 0 };
      return;
    }
    const r = slot.getBoundingClientRect();
    const vw = innerWidth;
    const vh = innerHeight;
    const maxX = Math.max(0, (vw - 400) / 2 - 16);
    const maxY = Math.max(0, (vh - 360) / 2 - 16);
    const x = r.left + r.width / 2 - vw / 2;
    const y = r.top + r.height / 2 - vh / 2;
    off = { x: Math.round(Math.max(-maxX, Math.min(maxX, x))), y: Math.round(Math.max(-maxY, Math.min(maxY, y))) };
  }

  $effect(() => {
    const c = game.ui.ceremony;
    // Re-read the data when a sheet settles the real gain into it.
    const data = c?.data;
    untrack(() => {
      if (c && c.startedAt !== current) begin(c);
      else if (c && card) card = build(c);
      else if (!c && card && !leaving) close(false);
    });
    void data;
  });

  function n(x: unknown): number {
    return typeof x === 'number' && Number.isFinite(x) ? x : 0;
  }

  function build(c: Ceremony): Card {
    const d = (c.data ?? {}) as Record<string, unknown>;
    const gems = n(d.overtones);
    const gemLine = gems > 0 ? `+${countStr(gems)} ${gems === 1 ? 'gem' : GEMS}` : '';
    switch (c.kind) {
      case 'ringOut':
        return {
          kind: c.kind,
          icon: 'gem',
          color: 'rgb(169 199 245 / 0.16)',
          kicker: 'Fresh start',
          title: gemLine || 'Fresh start',
          lines: ['Spend gems on upgrades to go faster this time.'],
          button: 'Keep playing',
          second: { label: 'See upgrades', go: () => (game.ui.tab = 'overtones') },
        };
      case 'rest': {
        const to = (n(d.to) || game.s.movement) as 1 | 2 | 3;
        const st = STAGES[to] ?? STAGES[2];
        return {
          kind: c.kind,
          icon: 'star',
          color: 'rgb(242 196 109 / 0.16)',
          kicker: `Stage ${st.n}`,
          title: st.name,
          lines: [st.goal, gemLine ? `${gemLine}, all ${NOTES} ×${to === 2 ? 3 : 10}` : `All ${NOTES} ×${to === 2 ? 3 : 10}`],
          button: "Let's go",
        };
      }
      case 'descend': {
        const to = n(d.to) || game.s.depth;
        return {
          kind: c.kind,
          icon: 'down',
          color: 'rgb(157 192 242 / 0.16)',
          kicker: 'Deeper',
          title: `Depth ${to}`,
          lines: [gemLine ? `${gemLine}. Every ${NOTES.slice(0, -1)} counts for more.` : `Every ${NOTES.slice(0, -1)} counts for more.`],
          button: 'Keep going',
        };
      }
      case 'finale':
      default:
        return {
          kind: 'finale',
          icon: 'trophy',
          color: 'rgb(255 212 142 / 0.18)',
          kicker: 'You did it',
          title: 'The final chord',
          lines: ['You finished Nodal. Thanks for playing.', 'You can keep playing as long as you like.'],
          button: 'Keep playing',
        };
    }
  }

  function begin(c: Ceremony) {
    for (const t of timers) clearTimeout(t);
    timers = [];
    current = c.startedAt;
    leaving = false;
    const reduced = game.ui.reducedMotion;
    // A new stage: let the camera pull back to the new place first, then show the card.
    const wait = c.kind === 'rest' && !reduced ? 2300 : 0;
    card = wait ? null : build(c);
    // The sand jumps; for a new stage or the end, the colours change under the card.
    if (c.kind !== 'finale') game.plate?.kick(1.1);
    // A new stage: the sand moves to the new plate (the globe, the Sun) while the camera pulls
    // back, not after the card. The bridge sees the figure is already there when the card closes.
    if (c.kind === 'rest' && game.plate) game.plate.setFigure(G.currentFigure(game.s), { ms: reduced ? 0 : 2400 });
    if (c.kind === 'rest' || c.kind === 'finale') {
      const look: Look = c.kind === 'finale' ? 'finale' : (String(game.s.movement) as Look);
      timers.push(
        window.setTimeout(() => {
          setLook(look, reduced ? 0 : 1600);
          setPlateLook(look, reduced ? 0 : 1600);
        }, reduced ? 0 : 350),
      );
    }
    const show = () => {
      if (game.ui.ceremony?.startedAt !== c.startedAt) return;
      placeOnWorld();
      card = build(game.ui.ceremony);
      void tick().then(() => {
        btn?.focus({ preventScroll: true });
        if (!reduced) burst();
      });
    };
    if (wait) timers.push(window.setTimeout(show, wait));
    else show();
  }

  function burst() {
    if (!confetti) return;
    const colors = ['#f2c46d', '#f7e6c4', '#5fc9b9', '#9dc0f2', '#ede3cf', '#ffd48e'];
    for (let i = 0; i < 36; i++) {
      const el = document.createElement('i');
      el.style.background = colors[i % colors.length];
      el.style.left = `${50 + (Math.random() - 0.5) * 10}%`;
      confetti.appendChild(el);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = 260 + Math.random() * 260;
      const dx = Math.cos(a) * v;
      const dy = Math.sin(a) * v;
      const rot = (Math.random() - 0.5) * 720;
      const an = el.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
          { transform: `translate(${dx * 0.8}px, ${dy * 0.8}px) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx}px, ${dy + 320}px) rotate(${rot}deg)`, opacity: 0 },
        ],
        { duration: 1500 + Math.random() * 600, easing: 'cubic-bezier(.2,.6,.4,1)' },
      );
      an.onfinish = () => el.remove();
    }
  }

  function close(byPlayer: boolean, then?: () => void) {
    if (leaving) return;
    leaving = true;
    then?.();
    if (byPlayer && game.ui.ceremony) game.endCeremony();
    timers.push(
      window.setTimeout(
        () => {
          card = null;
          leaving = false;
          current = null;
        },
        game.ui.reducedMotion ? 60 : 260,
      ),
    );
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    }
  }
</script>

{#if warm && !card}
  <div class="cel warm" aria-hidden="true" inert>
    <div class="card">
      <div class="badge" style:background="rgb(242 196 109 / 0.16)"><Icon name="star" size={44} stroke={2.4} /></div>
      <p class="kicker">Stage 2</p>
      <h2 class="title num">Earth</h2>
      <p class="line num">+1 gem</p>
      <div class="actions">
        <button class="btn btn-grey" type="button" tabindex="-1">See upgrades</button>
        <button class="btn btn-green wide" type="button" tabindex="-1">Let's go</button>
      </div>
    </div>
  </div>
{/if}
{#if card}
  <div class="cel" class:leaving style:--dx="{off.x}px" style:--dy="{off.y}px" role="dialog" aria-modal="true" aria-labelledby="nd-cel-title" tabindex="-1" onkeydown={onKey}>
    <div class="confetti" bind:this={confetti} aria-hidden="true"></div>
    <div class="card">
      <div class="badge" style:background={card.color}><Icon name={card.icon} size={44} stroke={2.4} /></div>
      <p class="kicker">{card.kicker}</p>
      <h2 class="title num" id="nd-cel-title">{card.title}</h2>
      {#each card.lines as l (l)}<p class="line num">{l}</p>{/each}
      <div class="actions">
        {#if card.second}
          {@const s = card.second}
          <button class="btn btn-grey" type="button" onclick={() => close(true, s.go)} use:press={{ scale: 0.97 }}>{s.label}</button>
        {/if}
        <button class="btn btn-green wide" type="button" bind:this={btn} onclick={() => close(true)} use:press={{ scale: 0.97 }}>{card.button}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .cel {
    position: fixed;
    inset: 0;
    z-index: var(--z-ceremony);
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgb(3 5 10 / 0.45);
    animation: fade-in 240ms ease-out;
    outline: none;
  }
  .cel.warm {
    opacity: 0.004;
    pointer-events: none;
    animation: none;
  }
  .warm .card,
  .warm .badge {
    animation: none;
  }
  .cel.leaving {
    animation: fade-out 240ms ease-in forwards;
  }
  .card {
    position: relative;
    translate: var(--dx, 0) var(--dy, 0);
    width: min(400px, 100%);
    padding: 30px 24px 22px;
    border-radius: 30px;
    background: #111826;
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10), 0 30px 80px rgb(0 0 0 / 0.6);
    color: var(--label);
    text-align: center;
    box-shadow: 0 30px 80px rgb(0 0 0 / 0.35);
    animation: pop-in 560ms cubic-bezier(0.3, 1.5, 0.5, 1);
  }
  .leaving .card {
    animation: pop-out 240ms ease-in forwards;
  }
  .badge {
    display: grid;
    place-items: center;
    width: 92px;
    height: 92px;
    margin: -76px auto 12px;
    border-radius: 28px;
    color: var(--accent);
    border: 6px solid var(--card);
    box-shadow: 0 10px 24px rgb(0 0 0 / 0.2);
    animation: badge-in 700ms cubic-bezier(0.3, 1.7, 0.5, 1) 120ms both;
  }
  .kicker {
    font-size: 14px;
    font-weight: 600;
    color: var(--label-2);
  }
  .title {
    margin-top: 2px;
    font-size: 38px;
    font-weight: 600;
    line-height: 1.1;
  }
  .line {
    margin-top: 8px;
    font-size: 16px;
    font-weight: 600;
    color: var(--label-2);
  }
  .actions {
    display: flex;
    gap: 10px;
    margin-top: 22px;
  }
  .actions .btn {
    flex: 1;
  }
  .actions .btn.wide {
    flex: 1.4;
  }
  .confetti {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    translate: var(--dx, 0) var(--dy, 0);
    height: 0;
    pointer-events: none;
  }
  .confetti :global(i) {
    position: absolute;
    top: 0;
    width: 10px;
    height: 14px;
    border-radius: 3px;
  }
  @keyframes fade-in {
    from {
      background: rgb(10 14 40 / 0);
    }
  }
  @keyframes fade-out {
    to {
      background: rgb(10 14 40 / 0);
    }
  }
  @keyframes pop-in {
    from {
      transform: scale(0.6) translateY(40px);
      opacity: 0;
    }
  }
  @keyframes pop-out {
    to {
      transform: scale(0.9);
      opacity: 0;
    }
  }
  @keyframes badge-in {
    from {
      transform: scale(0) rotate(-30deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cel,
    .card,
    .badge,
    .leaving .card {
      animation-duration: 1ms;
    }
  }
</style>
