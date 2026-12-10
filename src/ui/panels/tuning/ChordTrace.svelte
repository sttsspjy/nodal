<script lang="ts">
  // The chord trace (DESIGN.md 5.9): the tuned notes summed into one line, with a hairline where
  // the whole pattern repeats. Real maths: partial k contributes sin(2π k t), t in chord periods.
  // When the chord changes, the line morphs from the old shape to the new one (mode spring).
  import { onDestroy } from 'svelte';
  import { SpringValue, tokenSpring } from '../shared/spring';

  let { ints, reduced = false }: { ints: number[]; reduced?: boolean } = $props();

  const W = 1000;
  const H = 56;
  const N = 900;
  /** At most this many cycles of the highest partial in the window, so it never turns to hatching. */
  const MAX_CYCLES = 54;

  let path: SVGPathElement | undefined = $state();
  let from: Float32Array = new Float32Array(N + 1);
  let to: Float32Array = new Float32Array(N + 1);
  let shown: Float32Array = new Float32Array(N + 1);
  let periods = $state(3);

  function samples(k: number[]): { ys: Float32Array; periods: number } {
    const top = Math.max(1, ...k);
    const p = Math.min(3, MAX_CYCLES / top);
    const ys = new Float32Array(N + 1);
    let peak = 1e-9;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * p;
      let y = 0;
      for (const n of k) y += Math.sin(2 * Math.PI * n * t);
      ys[i] = y;
      peak = Math.max(peak, Math.abs(y));
    }
    for (let i = 0; i <= N; i++) ys[i] /= peak;
    return { ys, periods: p };
  }

  function draw(mix: number): void {
    if (!path) return;
    const a = H / 2 - 2.5;
    let d = '';
    for (let i = 0; i <= N; i++) {
      const y = from[i] + (to[i] - from[i]) * mix;
      shown[i] = y;
      d += (i ? 'L' : 'M') + ((i / N) * W).toFixed(1) + ' ' + (H / 2 - y * a).toFixed(2);
    }
    path.setAttribute('d', d);
  }

  const morph = new SpringValue(1, tokenSpring('mode'), (x) => draw(Math.max(0, Math.min(1, x))), 0.002);
  onDestroy(() => morph.destroy());

  let first = true;
  const key = $derived(ints.join(':'));
  $effect(() => {
    void key;
    if (!path) return;
    const next = samples(ints);
    from = shown.slice();
    to = next.ys;
    periods = next.periods;
    if (first || reduced) {
      first = false;
      from = to;
      morph.set(1);
      return;
    }
    morph.set(0);
    morph.to(1);
  });

  const repeats = $derived(Array.from({ length: Math.max(0, Math.ceil(periods - 1e-6) - 1) }, (_, i) => ((i + 1) / periods) * W));
</script>

<svg class="trace" viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
  {#each repeats as x (x)}
    <line class="repeat" x1={x} x2={x} y1="2" y2={H - 2} />
  {/each}
  <path class="wave" bind:this={path} />
</svg>

<style>
  .trace { display: block; width: 100%; height: 56px; overflow: visible; }
  .wave { fill: none; stroke: var(--c-drawing); stroke-width: 1.2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
  .repeat { stroke: var(--lamp); stroke-width: 1; vector-effect: non-scaling-stroke; opacity: 0.55; }
</style>
