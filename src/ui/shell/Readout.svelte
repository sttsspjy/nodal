<script lang="ts">
  // Resonance readout (DESIGN 5.4). Written straight to the DOM each frame, only when the text
  // changes; the number's width only changes when a digit is added (tabular figures).
  import { onMount } from 'svelte';
  import { onFrame } from '../loop';
  import { readout } from './readout';
  import { num, rate } from '../format';

  let resEl: HTMLParagraphElement;
  let rateEl: HTMLSpanElement;
  let unitEl: HTMLSpanElement;

  onMount(() => {
    let lastRes = '';
    let lastRate = '';
    let lastMode = ''; // '' = the real readout; otherwise "tone|unit" of game.ui.readoutOverride
    resEl.innerHTML = lastRes = num(readout.shown, 'long');
    rateEl.innerHTML = lastRate = rate(readout.rate, true);
    return onFrame(() => {
      const o = readout.over;
      const mode = o ? `${o.tone}|${o.unit ?? ''}` : '';
      if (mode !== lastMode) {
        lastMode = mode;
        resEl.classList.toggle('is-overtone', o?.tone === 'overtone');
        unitEl.textContent = o?.unit ?? 'resonance';
        rateEl.style.visibility = o ? 'hidden' : '';
      }
      const r = o ? o.html : num(readout.shown, 'long');
      if (r !== lastRes) {
        resEl.innerHTML = r;
        lastRes = r;
      }
      if (o) return;
      const t = rate(readout.rate, true);
      if (t !== lastRate) {
        rateEl.innerHTML = t;
        lastRate = t;
      }
    });
  });
</script>

<div class="readout" data-anchor="readout" aria-live="off">
  <p class="res num" bind:this={resEl}></p>
  <p class="rate"><span class="unit" bind:this={unitEl}>resonance</span><span class="num" bind:this={rateEl}></span></p>
</div>

<style>
  .readout {
    margin-top: 34px;
  }
  .res {
    font-size: var(--t-read-l);
    font-weight: var(--w-light);
    line-height: var(--lh-tight);
    letter-spacing: var(--track-readout);
    margin-left: -4px; /* optical: the 1 has side bearing */
    white-space: nowrap;
  }
  .res:global(.is-overtone) {
    color: var(--c-overtone);
  }
  .rate {
    margin-top: 12px;
    font-size: var(--t-body);
    display: flex;
    gap: 14px;
    align-items: baseline;
    white-space: nowrap;
  }
  .unit {
    font-family: var(--font-serif);
    font-style: italic;
    color: var(--c-text-muted);
  }
  :global(.is-phone) .readout {
    margin-top: 14px;
    display: flex;
    flex-wrap: wrap; /* at 10^15 and up the number keeps its line and the rate drops under it (13.7) */
    align-items: baseline;
    justify-content: space-between;
    column-gap: 12px;
  }
  :global(.is-phone) .res {
    font-size: 2.625rem;
    margin-left: -2px;
  }
  :global(.is-phone) .rate {
    margin-left: auto;
    margin-top: 0;
    flex-direction: column;
    align-items: flex-end;
    gap: 0;
    font-size: 15px;
  }
  :global(.is-phone) .unit {
    font-size: 14px;
  }
</style>
