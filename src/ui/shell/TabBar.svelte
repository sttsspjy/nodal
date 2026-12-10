<script lang="ts">
  // Phone tab bar (DESIGN 4.4, 5.5, 9): drawn icons with labels, room at 92 % with an 18 px blur
  // (the iOS bar material; the one blur in the product). Selected: ink label, lamp stroke.
  import { game, type Tab } from '../game.svelte';
  import { ICONS } from './icons';
  import { tabHasNew, type TabDef } from './tabs';

  interface Props {
    tabs: TabDef[];
    onselect: (t: Tab) => void;
  }
  let { tabs, onselect }: Props = $props();

  let buttons: HTMLButtonElement[] = $state([]);
  let focusIndex = $state(-1);
  const index = $derived(Math.max(0, tabs.findIndex((t) => t.id === game.ui.tab)));
  const tabStop = $derived(focusIndex >= 0 && focusIndex < tabs.length ? focusIndex : index);

  const dots = $derived.by(() => {
    game.v;
    const out: Partial<Record<Tab, boolean>> = {};
    for (const t of tabs) out[t.id] = t.id !== game.ui.tab && tabHasNew(game.s, t.id);
    return out;
  });

  function keydown(e: KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    focusIndex = next;
    buttons[next]?.focus();
  }
</script>

<div class="tabbar" data-anchor="tabbar" class:is-five={tabs.length >= 5} role="tablist" aria-label="Sections" style="--n: {tabs.length}">
  {#each tabs as t, i (t.id)}
    <button
      bind:this={buttons[i]}
      type="button"
      role="tab"
      id="tab-{t.id}-phone"
      aria-selected={t.id === game.ui.tab}
      aria-controls="panel"
      tabindex={i === tabStop ? 0 : -1}
      onclick={() => {
        focusIndex = i;
        onselect(t.id);
      }}
      onkeydown={(e) => keydown(e, i)}
      onblur={() => (focusIndex = -1)}
    >
      <span class="icon">
        <svg viewBox="0 0 24 24" aria-hidden="true">{@html ICONS[t.id]}</svg>
        {#if dots[t.id]}<span class="dot" aria-label="new"></span>{/if}
      </span>
      <span class="lbl">{t.label}</span>
    </button>
  {/each}
</div>

<style>
  .tabbar {
    display: grid;
    grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr));
    position: fixed;
    z-index: var(--z-tabbar);
    left: 0;
    right: 0;
    bottom: 0;
    height: calc(64px + env(safe-area-inset-bottom));
    padding: 0 6px env(safe-area-inset-bottom);
    background: rgb(from var(--room) r g b / 0.92);
    -webkit-backdrop-filter: blur(18px) saturate(1.2);
    backdrop-filter: blur(18px) saturate(1.2);
    box-shadow: 0 -1px 0 var(--c-rule);
    transition: opacity 600ms linear;
  }
  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    font-size: 13px;
    font-weight: var(--w-medium);
    letter-spacing: var(--track-small);
    color: var(--c-text-muted);
    min-width: 0;
    -webkit-tap-highlight-color: transparent;
    transition: color 160ms linear;
  }
  .icon {
    position: relative;
    display: block;
    width: 22px;
    height: 22px;
  }
  svg {
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: stroke 160ms linear;
  }
  .lbl {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button[aria-selected='true'] {
    color: var(--c-text);
  }
  button[aria-selected='true'] svg {
    stroke: var(--lamp);
  }
  .dot {
    position: absolute;
    top: -1px;
    right: -6px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--c-new);
  }
  button:focus-visible {
    outline: 2px solid var(--c-focus);
    outline-offset: -4px;
    border-radius: 12px;
  }
  .is-five .lbl {
    font-size: 12px;
  }
</style>
