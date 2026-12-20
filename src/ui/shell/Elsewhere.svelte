<script lang="ts">
  // Shown when another tab took over the save (the loop's single-writer guard): this tab has
  // stopped and writes nothing, so the two cannot overwrite each other. "Play here" loads the
  // newest save and takes it back (the other tab stops in turn).
  import { onMount } from 'svelte';
  import { playHere } from '../loop';
  import { press } from '../motion/actions';

  let btn: HTMLButtonElement | undefined = $state();
  onMount(() => {
    requestAnimationFrame(() => btn?.focus({ preventScroll: true }));
  });
</script>

<div class="elsewhere" role="dialog" aria-modal="true" aria-labelledby="nd-elsewhere-title" aria-describedby="nd-elsewhere-body">
  <div class="box">
    <h2 class="title" id="nd-elsewhere-title">Nodal is open in another tab</h2>
    <p class="body" id="nd-elsewhere-body">This tab has paused so the two don't overwrite your save.</p>
    <button class="btn btn-green play" type="button" bind:this={btn} onclick={playHere} use:press={{ scale: 0.97 }}>Play here</button>
  </div>
</div>

<style>
  .elsewhere {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-ceremony) + 10);
    display: grid;
    place-items: center;
    padding: 24px 16px;
    background: rgb(10 14 40 / 0.5);
  }
  .box {
    width: min(400px, 100%);
    padding: 28px 24px 22px;
    border-radius: 28px;
    background: var(--card-3);
    color: var(--label);
    text-align: center;
    box-shadow: 0 24px 60px rgb(0 0 0 / 0.3);
  }
  .title {
    font-size: 22px;
    font-weight: 600;
    line-height: 1.2;
  }
  .body {
    margin-top: 8px;
    font-weight: 600;
    color: var(--label-2);
  }
  .play {
    width: 100%;
    margin-top: 20px;
  }
</style>
