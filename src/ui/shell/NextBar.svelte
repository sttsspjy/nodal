<script lang="ts">
  // One line under the plate: what unlocks next, and a bar toward it.
  import { game } from '../game.svelte';
  import Icon from '../Icon.svelte';
  import { nextGoal } from './goals';

  const goal = $derived.by(() => {
    game.v;
    return nextGoal(game.s);
  });
</script>

{#if goal}
  <div class="next" aria-label="{goal.title}. {goal.sub}">
    <span class="tile" style="background:{goal.color};color:{goal.ink}"><Icon name={goal.icon} size={20} stroke={2.2} /></span>
    <div class="body">
      <div class="row">
        <span class="t">{goal.title}</span>
        <span class="s num">{goal.sub}</span>
      </div>
      <div class="bar"><i style="transform: scaleX({goal.progress.toFixed(4)})"></i></div>
    </div>
  </div>
{/if}

<style>
  .next {
    flex: none;
    width: 100%;
    max-width: 640px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 16px;
    background: var(--card);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    box-shadow: var(--glass-edge);
    color: var(--on-bg);
  }
  .tile {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    flex: none;
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .t {
    font-weight: 600;
    font-size: 14px;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  .s {
    font-size: 12.5px;
    color: var(--on-bg-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar {
    margin-top: 8px;
    height: 4px;
    border-radius: 2px;
    background: rgb(255 255 255 / 0.10);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent);
    border-radius: 2px;
    transform-origin: 0 0;
    transition: transform 200ms linear;
  }
</style>
