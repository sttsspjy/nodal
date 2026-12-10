<script lang="ts" generics="T extends string | number">
  // Segmented control (DESIGN 5.5 / 5.6): a sunk track, a raised pill that slides with the pill
  // spring (retargets mid-flight), roving tabindex. role="tablist" for the score's tabs,
  // role="group" with aria-pressed for option sets (buy amount, reduce motion).
  import { onMount } from 'svelte';
  import { SpringValue } from '../motion/spring';

  interface Item {
    value: T;
    label: string;
    /** A lamp dot after the label: something new inside. */
    dot?: boolean;
    /** Text for screen readers when the label is terse (×1, ×10). */
    aria?: string;
    id?: string;
    controls?: string;
  }

  interface Props {
    items: Item[];
    value: T;
    onselect: (v: T) => void;
    role?: 'tablist' | 'group';
    label: string;
    size?: 'tabs' | 'small';
    class?: string;
  }

  let { items, value, onselect, role = 'group', label, size = 'tabs', class: cls = '' }: Props = $props();

  let track: HTMLDivElement;
  let pill: HTMLSpanElement;
  let buttons: HTMLButtonElement[] = $state([]);
  let focusIndex = $state(-1);

  const index = $derived(Math.max(0, items.findIndex((i) => i.value === value)));

  let x: SpringValue | null = null;
  let w = 0;

  function geometry(i: number): { left: number; width: number } | null {
    const b = buttons[i];
    if (!b) return null;
    return { left: b.offsetLeft, width: b.offsetWidth };
  }

  function place(animate: boolean) {
    const g = geometry(index);
    if (!g || !pill) return;
    if (g.width !== w) {
      w = g.width;
      pill.style.width = `${w}px`;
    }
    if (!x) {
      x = new SpringValue(g.left, 'pill', (v) => (pill.style.transform = `translateX(${v.toFixed(2)}px)`), 0.05);
      x.snap(g.left);
      return;
    }
    if (animate) x.to(g.left);
    else x.snap(g.left);
  }

  $effect(() => {
    void index;
    void items.length;
    place(true);
  });

  onMount(() => {
    place(false);
    const ro = new ResizeObserver(() => place(false));
    ro.observe(track);
    return () => {
      ro.disconnect();
      x?.stop();
    };
  });

  function keydown(e: KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % items.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    focusIndex = next;
    buttons[next]?.focus();
  }

  const tabStop = $derived(focusIndex >= 0 && focusIndex < items.length ? focusIndex : index);
</script>

<div
  class="seg seg-{size} {cls}"
  {role}
  aria-label={label}
  bind:this={track}
  style="--n: {items.length}"
>
  <span class="seg-pill" aria-hidden="true" bind:this={pill}></span>
  {#each items as item, i (item.value)}
    <button
      bind:this={buttons[i]}
      type="button"
      id={item.id}
      role={role === 'tablist' ? 'tab' : undefined}
      aria-selected={role === 'tablist' ? item.value === value : undefined}
      aria-pressed={role === 'group' ? item.value === value : undefined}
      aria-controls={item.controls}
      aria-label={item.aria}
      tabindex={i === tabStop ? 0 : -1}
      class:is-on={item.value === value}
      onclick={() => {
        focusIndex = i;
        onselect(item.value);
      }}
      onkeydown={(e) => keydown(e, i)}
      onblur={() => (focusIndex = -1)}
    >
      <span class="seg-label num">{item.label}</span>{#if item.dot}<span class="dot" aria-label="new"></span>{/if}
    </button>
  {/each}
</div>

<style>
  .seg {
    position: relative;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    background: var(--c-well);
    border-radius: var(--r-control);
    padding: 3px;
  }
  .seg-pill {
    position: absolute;
    z-index: 0;
    top: 3px;
    bottom: 3px;
    left: 0;
    width: calc((100% - 6px) / var(--n));
    transform: translateX(3px);
    background: var(--c-surface);
    border-radius: calc(var(--r-control) - 3px);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.05), 0 1px 2px rgb(0 0 0 / 0.4);
    will-change: transform;
  }
  button {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    text-align: center;
    font-size: var(--t-small);
    font-weight: var(--w-medium);
    letter-spacing: var(--track-small);
    color: var(--c-text-muted);
    height: 34px;
    min-width: 0;
    border-radius: calc(var(--r-control) - 3px);
    transition: color 160ms linear;
    white-space: nowrap;
  }
  button.is-on,
  button:hover {
    color: var(--c-text);
  }
  .seg-small button {
    height: 26px;
    font-size: 13px;
  }
  .dot {
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--c-new);
    flex: none;
  }
  @media (hover: none) {
    button:hover {
      color: var(--c-text-muted);
    }
    button.is-on {
      color: var(--c-text);
    }
  }
</style>
