<script lang="ts">
  // The intro (DESIGN 8.1): first load, over a silent plate. The title and Chladni's line wait
  // for the fonts (document.fonts.ready), so nothing re-lays out under the eye; then they fade
  // in. The prompt to bow lives under the plate (the caption's first-session line).
  import { onMount } from 'svelte';

  let ready = $state(false);
  onMount(() => {
    let done = false;
    const show = () => {
      if (!done) {
        done = true;
        ready = true;
      }
    };
    document.fonts?.ready.then(show, show);
    const t = setTimeout(show, 1500); // never wait forever on a font
    return () => clearTimeout(t);
  });
</script>

<div class="intro" class:is-ready={ready}>
  <h1 class="title">Nodal</h1>
  <p class="line">
    In 1787 Ernst Chladni drew a violin bow across a metal plate dusted with sand. The sand ran to the places that stayed still.
  </p>
</div>

<style>
  .intro {
    opacity: 0;
    transform: translateY(6px);
    transition:
      opacity 900ms var(--ease-reveal),
      transform 900ms var(--ease-reveal);
  }
  .intro.is-ready {
    opacity: 1;
    transform: none;
  }
  .title {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 2.25rem;
    line-height: 1.1;
    margin: 0;
  }
  .line {
    margin-top: 18px;
    font-family: var(--font-serif);
    font-size: 19px;
    line-height: var(--lh-serif);
    color: var(--c-text-muted);
    max-width: 34ch;
    text-wrap: pretty;
  }
  :global(.is-phone) .intro {
    order: 1;
    padding-top: 6px;
    margin-bottom: 4px;
  }
  :global(.is-phone) .line {
    font-size: 17px;
  }
</style>
