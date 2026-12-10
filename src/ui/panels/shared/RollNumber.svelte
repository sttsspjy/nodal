<script lang="ts">
  // A count that rolls to its new value with the number spring (critically damped: it never
  // overshoots a real number). Reduced motion: the value jumps.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { SpringValue, tokenSpring } from './spring';
  import { countText } from './format';

  let { value, reduced = false }: { value: number; reduced?: boolean } = $props();

  let el: HTMLSpanElement | undefined = $state();
  const write = (x: number) => { if (el) el.textContent = countText(Math.round(x)); };
  const spring = new SpringValue(untrack(() => value), tokenSpring('number'), write, 0.3);
  onMount(() => write(spring.x));
  onDestroy(() => spring.destroy());

  $effect(() => {
    const v = value;
    untrack(() => {
      if (v === spring.target) return;
      if (reduced) spring.set(v);
      else spring.to(v);
    });
  });
</script>

<span class="nd-num" bind:this={el}></span>
