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
      <svg viewBox="0 0 32 32"
        ><rect x="1" y="1" width="30" height="30" rx="8" fill="currentColor" /><path
          d="M7 7l18 18M25 7L7 25"
          fill="none"
          stroke="var(--plate-grain)"
          stroke-width="2.6"
          stroke-linecap="round"
        /><circle cx="16" cy="16" r="3" fill="var(--plate-clamp)" /></svg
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
      <Icon name={game.ui.soundOn ? 'soundOn' : 'soundOff'} size={22} />
    </button>
    <button
      class="round"
      type="button"
      aria-label="Settings"
      aria-expanded={game.ui.settingsOpen}
      onclick={() => (game.ui.settingsOpen = !game.ui.settingsOpen)}
      use:press={{ scale: 0.92 }}
    >
      <Icon name="settings" size={22} />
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
    padding: 14px 28px 8px;
    max-width: 1480px;
    width: 100%;
    margin: 0 auto;
    color: var(--on-bg);
  }
  .title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .logo {
    width: 34px;
    height: 34px;
    color: var(--plate-base);
    flex: none;
  }
  .logo svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .name {
    font-size: 22px;
    font-weight: 900;
    letter-spacing: -0.01em;
  }
  .stage {
    margin-left: 6px;
    padding: 6px 12px;
    border-radius: var(--r-pill);
    background: rgb(255 255 255 / 0.18);
    font-size: 14px;
    font-weight: 800;
    white-space: nowrap;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .gems {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 40px;
    padding: 0 14px 0 6px;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 0.18);
    font-size: 18px;
    font-weight: 900;
  }
  .gem-ic {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: var(--gem);
    color: #fff;
  }
  .round {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.18);
    color: var(--on-bg);
    transition: background-color 160ms linear;
  }
  .round:hover {
    background: rgb(255 255 255 / 0.28);
  }
  :global(.is-phone) .bar {
    padding: max(10px, env(safe-area-inset-top)) 16px 4px;
  }
  :global(.is-phone) .name {
    display: none;
  }
  :global(.is-phone) .stage {
    margin-left: 0;
  }
  :global(.is-phone) .logo {
    width: 30px;
    height: 30px;
  }
</style>
