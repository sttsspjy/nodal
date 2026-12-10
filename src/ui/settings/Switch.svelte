<script lang="ts">
  // Switch (DESIGN 5.12): 50 × 30, on = lamp thumb on a lamp-tinted track; the thumb moves with
  // the pill spring. `mini` is the 28 × 16 form used beside automation (DESIGN 13.1).
  import { onMount } from 'svelte';
  import { SpringValue } from '../motion/spring';

  interface Props {
    checked: boolean;
    onchange: (on: boolean) => void;
    label: string;
    mini?: boolean;
    /** Show the label as text beside the switch (otherwise it is only the accessible name). */
    showLabel?: boolean;
    disabled?: boolean;
  }

  let { checked, onchange, label, mini = false, showLabel = false, disabled = false }: Props = $props();

  let thumb: HTMLElement;
  let x: SpringValue | null = null;
  const travel = $derived(mini ? 12 : 20);

  onMount(() => {
    x = new SpringValue(checked ? travel : 0, 'pill', (v) => (thumb.style.transform = `translateX(${v.toFixed(2)}px)`), 0.02);
    x.snap(checked ? travel : 0);
    return () => x?.stop();
  });

  $effect(() => {
    const target = checked ? travel : 0;
    x?.to(target);
  });
</script>

<button
  type="button"
  class="switch"
  class:mini
  class:with-label={showLabel}
  role="switch"
  aria-checked={checked}
  aria-label={showLabel ? undefined : label}
  {disabled}
  onclick={() => onchange(!checked)}
>
  {#if showLabel}<span class="lbl">{label}</span>{/if}
  <span class="track"><i bind:this={thumb}></i></span>
</button>

<style>
  .switch {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border-radius: var(--r-pill);
    min-height: 30px;
  }
  .switch.mini {
    min-height: 24px;
    border-radius: 6px;
  }
  .lbl {
    font-size: 13px;
    font-weight: var(--w-medium);
    letter-spacing: var(--track-small);
    color: var(--c-text-muted);
    white-space: nowrap;
  }
  .switch[aria-checked='true'] .lbl {
    color: var(--c-text);
  }
  .track {
    position: relative;
    display: block;
    width: 50px;
    height: 30px;
    border-radius: var(--r-pill);
    background: var(--c-well);
    box-shadow: inset 0 0 0 1px var(--c-rule);
    transition: background-color 200ms linear, box-shadow 200ms linear;
    flex: none;
  }
  .track i {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--ink-2);
    transition: background-color 200ms linear;
    will-change: transform;
  }
  .switch[aria-checked='true'] .track {
    background: rgb(from var(--lamp) r g b / 0.22);
    box-shadow: inset 0 0 0 1px rgb(from var(--lamp) r g b / 0.5);
  }
  .switch[aria-checked='true'] .track i {
    background: var(--lamp);
  }
  .mini .track {
    width: 28px;
    height: 16px;
  }
  .mini .track i {
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
  }
  .switch:disabled {
    opacity: 0.5;
  }
</style>
