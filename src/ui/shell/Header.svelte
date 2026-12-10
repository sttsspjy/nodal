<script lang="ts">
  // Movement header: "I. The workshop" moderato, and Settings (DESIGN 4.2, 8.1).
  import { game } from '../game.svelte';

  const TITLES: Record<string, [string, string]> = {
    '1': ['I. The workshop', 'moderato'],
    '2': ['II. The Earth', 'adagio'],
    '3': ['III. The sky', 'grave'],
    finale: ['The first sound', 'senza misura'],
  };

  const key = $derived.by(() => {
    game.v;
    return game.s.ended ? 'finale' : String(game.s.movement);
  });
  const title = $derived(TITLES[key] ?? TITLES['1']);
</script>

<header class="movement">
  <h1>{title[0]}</h1>
  <span class="tempo">{title[1]}</span>
  <button
    class="text-btn settings-btn"
    type="button"
    aria-expanded={game.ui.settingsOpen}
    onclick={() => (game.ui.settingsOpen = !game.ui.settingsOpen)}
  >Settings</button>
</header>

<style>
  .movement {
    display: flex;
    align-items: baseline;
    gap: 14px;
    min-width: 0;
  }
  h1 {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-title);
    line-height: 1.2;
    margin: 0;
    white-space: nowrap;
  }
  .tempo {
    font-family: var(--font-serif);
    font-style: italic;
    color: var(--c-text-muted);
    font-size: var(--t-body);
    white-space: nowrap;
  }
  .settings-btn {
    margin-left: auto;
    margin-top: -10px;
    margin-bottom: -10px;
  }
  :global(.is-phone) h1 {
    font-size: var(--t-name);
  }
  :global(.is-phone) .tempo {
    font-size: 15px;
  }
</style>
