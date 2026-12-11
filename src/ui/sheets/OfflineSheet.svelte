<script lang="ts">
  // While you were away: what your instruments made, and one button to collect it.
  // (The notes are already added; "Collect" closes the card with a little celebration.)
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { INSTRUMENTS, NOTES, SOUNDS, chordName, countStr, shortWords, timeStr } from '../copy';
  import Icon from '../Icon.svelte';

  // Reactive on sheetData: a second absence while this card is open is merged into the same
  // report by the loop, and the numbers here follow.
  const r = $derived((game.ui.sheetData ?? null) as G.OfflineReport | null);
  const hours = $derived(r ? Math.round(r.capSeconds / 3600) : 8);

  // Good things that happened while away, as short lines.
  const extras = $derived.by(() => {
    const out: string[] = [];
    if (!r) return out;
    for (const e of r.events) {
      if (e.type === 'voiceRevealed') out.push(`New instrument: ${INSTRUMENTS[e.id].name}`);
      else if (e.type === 'stationCapture' && e.firstTime) out.push(`Recorded: ${SOUNDS[e.phenomenon].name}`);
      else if (e.type === 'chordDiscovered') out.push(`Chord found: ${chordName(e.id)}`);
    }
    if (r.modesGained > 0) out.push(`${countStr(r.modesGained)} new pattern${r.modesGained > 1 ? 's' : ''}`);
    return out.slice(0, 4);
  });
</script>

{#if r}
  <div class="sh-badge note"><Icon name="clock" size={36} stroke={2.4} /></div>
  <h2 class="sh-title">While you were away</h2>
  <p class="sh-text num">
    {timeStr(Math.min(r.awaySeconds, r.capSeconds))}{r.capped ? ` (the most is ${hours}h)` : ''}{r.efficiency < 1 ? `, at ${Math.round(r.efficiency * 100)}% speed` : ''}
  </p>
  <p class="sh-big num"><span class="ic"><Icon name="note" size={24} stroke={2.6} /></span>+{shortWords(r.resonanceGained)}</p>
  <p class="sh-note">{NOTES}</p>
  {#if extras.length}
    <div class="sh-list">
      {#each extras as x (x)}
        <div class="sh-item boost">
          <span class="ic"><Icon name="sparkle" size={20} stroke={2.4} /></span>
          <span class="v">{x}</span>
        </div>
      {/each}
    </div>
  {/if}
  <div class="sh-actions">
    <button class="btn btn-green" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Collect</button>
  </div>
  {#if r.efficiency < 1}
    <p class="sh-note">Get the Away bonus upgrade to earn at full speed.</p>
  {/if}
{/if}
