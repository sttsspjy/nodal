<script lang="ts">
  // The string's nth mode as n loops (both extremes of the standing wave). When `grow` changes
  // the loops swell from flat to full amplitude with the reveal spring (a rung just bought).
  import { onDestroy, onMount, untrack } from 'svelte';
  import { SpringValue, tokenSpring } from '../shared/spring';

  let { n, w = 44, h = 16, grow = 0, reduced = false }: { n: number; w?: number; h?: number; grow?: number; reduced?: boolean } = $props();

  let pathEl: SVGPathElement | undefined = $state();

  function d(a: number): string {
    const steps = Math.max(64, n * 10);
    const amp = (h / 2 - 1) * a;
    let up = '';
    let down = '';
    for (let k = 0; k <= steps; k++) {
      const x = ((k / steps) * w).toFixed(2);
      const y = Math.sin((n * Math.PI * k) / steps) * amp;
      up += (k ? 'L' : 'M') + x + ' ' + (h / 2 - y).toFixed(2);
      down += (k ? 'L' : 'M') + x + ' ' + (h / 2 + y).toFixed(2);
    }
    return up + down;
  }

  const spring = new SpringValue(1, tokenSpring('reveal'), (a) => pathEl?.setAttribute('d', d(a)), 0.001);
  onMount(() => pathEl?.setAttribute('d', d(1)));
  onDestroy(() => spring.destroy());

  let seen = untrack(() => grow);
  $effect(() => {
    const g = grow;
    if (g === seen) return;
    seen = g;
    untrack(() => {
      if (reduced) { spring.set(1); return; }
      spring.set(0);
      spring.to(1);
    });
  });
</script>

<svg class="loops" viewBox="0 0 {w} {h}" width={w} height={h} aria-hidden="true"><path bind:this={pathEl} /></svg>

<style>
  .loops { display: block; overflow: visible; flex: none; }
  path { fill: none; stroke: currentColor; stroke-width: 1; vector-effect: non-scaling-stroke; stroke-linejoin: round; transition: stroke 300ms linear; }
</style>
