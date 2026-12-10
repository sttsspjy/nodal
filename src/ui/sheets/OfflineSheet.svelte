<script lang="ts">
  // Offline report (DESIGN 5.13, 8.1): how long you were away, what the plate gathered.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, duration, durationWords, num } from '../format';
  import { press } from '../motion/actions';

  // Reactive on sheetData: a second absence while this sheet is open is merged into the same
  // report by the loop, and the numbers here follow.
  const r = $derived((game.ui.sheetData ?? null) as G.OfflineReport | null);
  const away = $derived(r ? duration(r.awaySeconds) : '');
  const strength = $derived.by(() => {
    const eff = r ? r.efficiency : 0.5;
    return eff >= 1 ? 'at full strength' : eff === 0.5 ? 'at half strength' : `at ${Math.round(eff * 100)} % strength`;
  });
  const capH = $derived(r ? Math.round(r.capSeconds / 3600) : 8);
  const place = game.s.movement === 1 ? 'Your workshop' : game.s.movement === 2 ? 'The Earth' : 'The sky';

  // Notable things that happened while away (first captures, new voices, chords), in words.
  const extras = $derived.by(() => {
    const out: string[] = [];
    if (!r) return out;
    const firsts = r.events.filter((e) => e.type === 'stationCapture' && e.firstTime) as Extract<G.GameEvent, { type: 'stationCapture' }>[];
    for (const e of firsts) out.push(`Recorded ${e.detail}.`);
    const voices = r.events.filter((e) => e.type === 'voiceRevealed') as Extract<G.GameEvent, { type: 'voiceRevealed' }>[];
    if (voices.length) out.push(`New voice${voices.length > 1 ? 's' : ''}: ${voices.map((v) => G.VOICE_BY_ID[v.id].name.toLowerCase()).join(', ')}.`);
    const chords = r.events.filter((e) => e.type === 'chordDiscovered') as Extract<G.GameEvent, { type: 'chordDiscovered' }>[];
    if (chords.length) out.push(`Found ${chords.map((c) => c.name.toLowerCase()).join(', ')}.`);
    if (r.modesGained > 0) out.push(`Found ${count(r.modesGained)} mode${r.modesGained > 1 ? 's' : ''}.`);
    if (r.recordingsGained > 0 && !firsts.length) out.push(`${count(r.recordingsGained)} new recordings.`);
    return out;
  });
</script>

{#if r}
  <p class="sheet-kicker num">{away} away</p>
  <h2 class="sheet-title">The plate kept ringing</h2>
  <p class="sheet-big num">+{@html num(r.resonanceGained)}</p>
  {#if r.capped}
    <p class="sheet-body">resonance, gathered {strength} over the first {capH} hours you were gone. The plate stops counting there.</p>
  {:else}
    <p class="sheet-body">resonance, gathered {strength} while you were gone. The plate stops counting after {capH} hours.</p>
  {/if}
  {#if extras.length}
    <p class="sheet-note num">{@html extras.join(' ')}</p>
  {/if}
  <p class="sheet-fact">A struck tuning fork can ring for over a minute. {place} managed {durationWords(Math.min(r.awaySeconds, r.capSeconds))}.</p>
  <div class="sheet-actions">
    <button class="btn-lamp" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Back to the plate</button>
  </div>
{/if}
