<script lang="ts">
  // The top bar: the game and the stage on the left; gems, sound and settings on the right.
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { savePrefs } from '../settings/prefs';
  import { STAGES, countStr } from '../copy';
  import Icon from '../Icon.svelte';

  const stage = $derived.by(() => {
    game.v;
    return STAGES[game.s.movement];
  });
  const gems = $derived.by(() => {
    game.v;
    return { n: game.s.overtones, show: game.s.overtonesEarned > 0 || game.s.overtones > 0 };
  });

  // The gem count pops when it changes.
  let gemEl: HTMLElement | undefined = $state();
  let lastGems = -1;
  $effect(() => {
    const n = gems.n;
    if (lastGems >= 0 && n > lastGems && gemEl && !game.ui.reducedMotion) {
      gemEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    }
    lastGems = n;
  });

  function toggleSound() {
    game.ui.soundOn = !game.ui.soundOn;
    savePrefs();
  }
</script>

<header class="bar">
  <div class="title">
    <span class="logo" aria-hidden="true">
      <!-- The game's first pattern: one line corner to corner, two arcs in the other corners. -->
      <svg viewBox="0 0 32 32"
        ><rect x="1" y="1" width="30" height="30" rx="8" fill="#182030" /><rect x="1.25" y="1.25" width="29.5" height="29.5" rx="7.75" fill="none" stroke="rgb(255 255 255 / 0.12)" stroke-width="0.5" /><g
          fill="none"
          stroke="#ede3cf"
          stroke-width="1.7"
          stroke-linecap="round"
          ><path d="M8.6 23.4L23.4 8.6" /><path d="M7.4 13.6Q13.4 13.6 13.6 7.4" /><path d="M24.6 18.4Q18.6 18.4 18.4 24.6" /></g
        ><circle cx="16" cy="16" r="2.2" fill="#f2c46d" /></svg
      >
    </span>
    <span class="name">Nodal</span>
    <span class="stage">{game.ui.phone ? stage.name : `Stage ${stage.n} · ${stage.name}`}</span>
  </div>
  <div class="tools">
    {#if gems.show}
      <span class="gems" bind:this={gemEl} title="Gems: spend them on upgrades">
        <span class="gem-ic"><Icon name="gem" size={18} stroke={2.2} /></span>
        <span class="num">{countStr(gems.n)}</span>
        <span class="sr">gems</span>
      </span>
    {/if}
    <button
      class="round"
      type="button"
      aria-label={game.ui.soundOn ? 'Sound on. Turn off' : 'Sound off. Turn on'}
      aria-pressed={game.ui.soundOn}
      onclick={toggleSound}
      use:press={{ scale: 0.92 }}
    >
      <Icon name={game.ui.soundOn ? 'soundOn' : 'soundOff'} size={18} />
    </button>
    <button
      class="round"
      type="button"
      aria-label="Settings"
      aria-expanded={game.ui.settingsOpen}
      onclick={() => (game.ui.settingsOpen = !game.ui.settingsOpen)}
      use:press={{ scale: 0.92 }}
    >
      <Icon name="settings" size={18} />
    </button>
  </div>
</header>

<style>
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 24px 6px;
    width: 100%;
    color: var(--on-bg);
  }
  .title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .logo {
    width: 30px;
    height: 30px;
    flex: none;
  }
  .logo svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .name {
    font-size: 19px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }
  .stage {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    margin-left: 6px;
    height: 28px;
    padding: 0 12px 0 10px;
    border-radius: var(--r-pill);
    background: rgb(255 255 255 / 0.07);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10);
    font-size: 13px;
    font-weight: 550;
    color: var(--text);
    white-space: nowrap;
  }
  .stage::before {
    content: '';
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--stage);
    box-shadow: 0 0 10px var(--stage);
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .gems {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 13px 0 9px;
    border-radius: var(--r-pill);
    background: rgb(255 255 255 / 0.07);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10);
    font-size: 15px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .gem-ic {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    color: var(--gem);
  }
  .round {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.07);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10);
    color: var(--text-2);
    transition: background-color 160ms linear, color 160ms linear;
  }
  .round:hover {
    background: rgb(255 255 255 / 0.13);
    color: var(--text);
  }
  :global(.is-phone) .bar {
    padding: max(10px, env(safe-area-inset-top)) 12px 2px;
  }
  :global(.is-phone) .name {
    display: none;
  }
  :global(.is-phone) .stage {
    margin-left: 0;
  }
  :global(.is-phone) .logo {
    width: 28px;
    height: 28px;
  }
</style>
