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
    <p class="body" id="nd-elsewhere-body">This tab has stopped, so the two cannot overwrite each other's save.</p>
    <button class="btn-lamp play" type="button" bind:this={btn} onclick={playHere} use:press={{ scale: 0.97 }}>Play here</button>
  </div>
</div>

<style>
  .elsewhere {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-ceremony) + 10);
    display: grid;
    place-items: center;
    padding: 24px var(--gutter-phone, 16px);
    background: rgb(from var(--room) r g b / 0.9);
  }
  .box {
    max-width: 30rem;
  }
  .title {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 1.625rem;
    line-height: 1.2;
    margin: 0;
  }
  .body {
    margin-top: 10px;
    color: var(--c-text-muted);
    line-height: 1.5;
  }
  .play {
    margin-top: 24px;
  }
</style>
