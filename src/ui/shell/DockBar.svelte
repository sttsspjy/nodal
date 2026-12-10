<script lang="ts">
  // Phone, plate docked (DESIGN 4.4, 13.7): a compact readout beside the 64 px plate, and the
  // next goal in muted 13 px (its real home has scrolled away). Fades in with the dock.
  import { onMount } from 'svelte';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { onFrame } from '../loop';
  import { num } from '../format';
  import { readout } from './readout';

  let resEl: HTMLSpanElement;
  let unitEl: HTMLSpanElement;
  const shown = $derived(game.ui.dock > 0.02);
  const goal = $derived.by(() => {
    game.v;
    if (!shown) return '';
    return G.nextGoal(game.s)?.label ?? '';
  });

  onMount(() => {
    let last = '';
    let lastMode = '';
    return onFrame(() => {
      if (game.ui.dock <= 0.02) return;
      const o = readout.over; // a ceremony's "+14 overtones" (game.ui.readoutOverride)
      const mode = o ? `${o.tone}|${o.unit ?? ''}` : '';
      if (mode !== lastMode) {
        lastMode = mode;
        resEl.classList.toggle('is-overtone', o?.tone === 'overtone');
        unitEl.textContent = o?.unit ?? 'resonance';
      }
      const t = o ? o.html : num(readout.shown, 'long');
      if (t !== last) {
        resEl.innerHTML = t;
        last = t;
      }
    });
  });
</script>

<div class="dockbar" data-anchor="dockbar" style="opacity: {Math.max(0, (game.ui.dock - 0.55) / 0.45).toFixed(3)}" aria-hidden={!shown}>
  <p class="d-res num" bind:this={resEl}></p>
  <p class="d-sub"><span class="unit" bind:this={unitEl}>resonance</span>{#if goal}<span class="goal">{goal}</span>{/if}</p>
</div>

<style>
  .dockbar {
    position: fixed;
    z-index: calc(var(--z-tabbar) - 3);
    left: 0;
    right: 0;
    top: 0;
    height: calc(env(safe-area-inset-top, 0px) + 98px);
    padding: calc(env(safe-area-inset-top, 0px) + 16px) calc(var(--gutter-phone) + 64px + 14px) 0 var(--gutter-phone);
    background: linear-gradient(to bottom, var(--room) calc(100% - 16px), rgb(from var(--room) r g b / 0));
    pointer-events: none;
  }
  .d-res {
    font-size: 24px;
    font-weight: var(--w-light);
    line-height: 1.15;
    letter-spacing: var(--track-readout);
    white-space: nowrap;
  }
  .d-sub {
    margin-top: 4px;
    display: flex;
    gap: 10px;
    font-size: 13px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    white-space: nowrap;
    overflow: hidden;
  }
  .d-res:global(.is-overtone) {
    color: var(--c-overtone);
  }
  .unit {
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 14px;
    letter-spacing: 0;
  }
  .goal {
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
