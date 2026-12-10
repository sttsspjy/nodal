<script lang="ts">
  // The station marker drawn exactly as on the plate (DESIGN 13.3), for the Stations panel's rows:
  // there it is the legend. Ring 14 px, 1.25 px stroke; the arc is the progress toward the next
  // capture, clockwise from 12 o'clock; a 2 px centre dot. Lamp when the station hears well.
  let { progress, poor = false, box = 22 }: { progress: number; poor?: boolean; box?: number } = $props();
  const p = $derived(Math.max(0, Math.min(1, progress)));
</script>

<svg class="ring" class:is-poor={poor} width={box} height={box} viewBox="-11 -11 22 22" aria-hidden="true">
  <circle class="trk" r="7" />
  {#if p > 0.004}
    <circle class="arc" r="7" pathLength="100" stroke-dasharray="{(p * 100).toFixed(2)} 100" transform="rotate(-90)" />
  {/if}
  <circle class="ctr" r="1" />
</svg>

<style>
  .ring {
    display: block;
    overflow: visible;
    flex: none;
  }
  .trk {
    fill: rgb(from var(--room) r g b / 0.42);
    stroke: rgb(from var(--ink) r g b / 0.3);
    stroke-width: 1.25;
  }
  .arc {
    fill: none;
    stroke: var(--lamp);
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  .ctr {
    fill: var(--lamp);
  }
  .is-poor .arc {
    stroke: var(--ink-3);
  }
  .is-poor .ctr {
    fill: var(--ink-3);
  }
</style>
