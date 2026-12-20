<script lang="ts">
  // Small celebrations: a card drops from the top when something good happens (a new
  // instrument, a milestone, a chord, a new pattern, a recording), then slides away.
  import { onMount } from 'svelte';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { INSTRUMENTS, NOTES, SOUNDS, chordName, instrumentName, times, upgradeName } from '../copy';
  import Icon from '../Icon.svelte';
  import type { Icon as IconName } from '../icons';
  import { holdSpotlight, spotlight } from '../fx';

  interface Toast {
    id: number;
    icon: IconName;
    color: string;
    ink?: string;
    title: string;
    sub: string;
  }

  let shown = $state<Toast | null>(null);
  let leaving = $state(false);
  const queue: Toast[] = [];
  let serial = 0;
  let timer = 0;

  function push(t: Omit<Toast, 'id'>) {
    // The same title twice in a row (a burst of auto purchases): keep one.
    if (queue.some((q) => q.title === t.title) || shown?.title === t.title) return;
    queue.push({ ...t, id: ++serial });
    if (queue.length > 4) queue.splice(0, queue.length - 4);
    if (!shown) next();
  }
  function next() {
    clearTimeout(timer);
    // A new pattern is drawing itself on the plate: wait until it has settled.
    const wait = spotlight.until - performance.now();
    if (wait > 0 && queue.length) {
      shown = null;
      timer = window.setTimeout(next, wait + 60);
      return;
    }
    const t = queue.shift() ?? null;
    leaving = false;
    shown = t;
    if (t) {
      game.announce(`${t.title}. ${t.sub}`);
      timer = window.setTimeout(hide, 2600);
    }
  }
  function hide() {
    if (!shown) return;
    leaving = true;
    timer = window.setTimeout(next, game.ui.reducedMotion ? 120 : 320);
  }

  let pendingMilestone: string | null = null;

  onMount(() =>
    game.on((e) => {
      // A big moment (start over, a new stage, going deeper): what was waiting is out of date.
      if (e.type === 'prestige') {
        queue.length = 0;
        if (shown) hide();
        return;
      }
      if (game.catchingUp || game.ui.ceremony) return;
      switch (e.type) {
        case 'voiceRevealed': {
          const ic = INSTRUMENTS[e.id];
          push({ icon: ic.icon, color: ic.color, ink: ic.ink, title: `New instrument: ${ic.name}`, sub: 'Find it in the shop' });
          break;
        }
        case 'milestone':
          // Wait for the purchase that caused it: auto-buy crosses milestones all the time late in
          // the game, and a banner for each would keep covering the score.
          pendingMilestone = e.id;
          break;
        case 'voiceBought': {
          if (pendingMilestone !== e.id) break;
          pendingMilestone = null;
          if (e.auto) break;
          const ic = INSTRUMENTS[e.id];
          const step = G.milestoneMultiplier(game.s);
          push({ icon: ic.icon, color: ic.color, ink: ic.ink, title: `${ic.name} ×${step}`, sub: `Each one now makes ${step === 2 ? 'twice' : `${step}×`} as much` });
          break;
        }
        case 'modeReached':
          if (!e.auto) {
            // The plate redrawing is the reward: give it the stage for a moment.
            if (!game.ui.reducedMotion) holdSpotlight(2600);
            push({ icon: 'pattern', color: 'rgb(242 196 109 / 0.15)', ink: '#f2c46d', title: 'New pattern', sub: `All ${NOTES} ${times(G.modeView(game.s).perMode)}` });
          }
          break;
        case 'chordDiscovered': {
          const c = G.CHORDS.find((x) => x.id === e.id);
          push({ icon: 'note', color: 'rgb(242 196 109 / 0.15)', ink: '#f2c46d', title: `Chord found: ${chordName(e.id)}`, sub: `${times(c?.found ?? 1)} ${NOTES} forever` });
          break;
        }
        case 'featureUnlocked':
          if (e.feature === 'tuning') push({ icon: 'note', color: 'rgb(242 196 109 / 0.15)', ink: '#f2c46d', title: 'Chords unlocked', sub: 'Tune your instruments in the Chords tab' });
          break;
        case 'ringOutReady':
          if (game.s.overtonesEarned === 0) push({ icon: 'gem', color: 'rgb(169 199 245 / 0.16)', ink: '#a9c7f5', title: 'You can start over with a bonus', sub: `Trade your ${NOTES} for gems` });
          break;
        case 'restReady':
          push({ icon: 'star', color: 'rgb(242 196 109 / 0.15)', ink: '#f2c46d', title: 'Next stage is open', sub: game.ui.phone ? 'Tap “Go” on the gold card below' : 'Use “Go” on the gold card at the bottom' });
          break;
        case 'stationCapture':
          if (e.firstTime) {
            const sd = SOUNDS[e.phenomenon];
            push({ icon: sd.icon, color: 'rgb(95 201 185 / 0.16)', ink: '#7fd8ca', title: `Recorded: ${sd.name}`, sub: `+${e.recordings} recordings` });
          }
          break;
        case 'upgradeBought':
          push({ icon: 'upgrades', color: 'rgb(169 199 245 / 0.16)', ink: '#a9c7f5', title: upgradeName(e.id), sub: 'Upgrade bought' });
          break;
        case 'endingReady':
          push({ icon: 'trophy', color: 'rgb(242 196 109 / 0.15)', ink: '#f2c46d', title: 'The final chord is ready', sub: `Play it with your ${instrumentName('first')}` });
          break;
      }
    }),
  );
</script>

<div class="toasts" aria-hidden="true">
  {#if shown}
    {#key shown.id}
      <button class="toast" class:leaving type="button" onclick={hide} tabindex="-1">
        <span class="tile" style="background:{shown.color};color:{shown.ink ?? '#fff'}"><Icon name={shown.icon} size={24} stroke={2.2} /></span>
        <span class="body">
          <span class="t">{shown.title}</span>
          <span class="s">{shown.sub}</span>
        </span>
      </button>
    {/key}
  {/if}
</div>

<style>
  .toasts {
    position: fixed;
    z-index: var(--z-toast);
    top: max(12px, env(safe-area-inset-top));
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 280px;
    max-width: min(440px, calc(100vw - 24px));
    padding: 10px 18px 10px 10px;
    border-radius: 22px;
    background: rgb(17 24 38 / 0.94);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10), 0 16px 40px rgb(0 0 0 / 0.45);
    backdrop-filter: blur(16px);
    color: #fff;
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.3);
    text-align: left;
    animation: drop 520ms cubic-bezier(0.2, 1.4, 0.4, 1);
  }
  .toast.leaving {
    animation: lift 300ms ease-in forwards;
  }
  @keyframes drop {
    from {
      transform: translateY(-120%) scale(0.9);
      opacity: 0;
    }
  }
  @keyframes lift {
    to {
      transform: translateY(-120%) scale(0.95);
      opacity: 0;
    }
  }
  .tile {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 13px;
    flex: none;
  }
  .body {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .t {
    font-weight: 600;
    font-size: 16px;
  }
  .s {
    font-size: 13px;
    color: rgb(255 255 255 / 0.72);
  }
  @media (prefers-reduced-motion: reduce) {
    .toast,
    .toast.leaving {
      animation-duration: 1ms;
    }
  }
</style>
