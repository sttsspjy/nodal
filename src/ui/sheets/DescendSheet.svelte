<script lang="ts">
  // Descend confirm (DESIGN 13.4).
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, hz, mult, num, waitText } from '../format';
  import { frameRates } from '../loop';
  import { press } from '../motion/actions';
  import { settleCeremony } from './settle';

  // The run keeps earning while the sheet is open: the depth reached and the gain follow it.
  const live = $derived.by(() => {
    game.v;
    const s = game.s;
    const d = G.depthView(s);
    let voices = 0;
    for (const id of Object.keys(s.voices) as G.VoiceId[]) voices += s.voices[id].owned;
    return { d, gain: G.prestigeView(s).ringOutGain, voices, resonance: s.resonance, runEarned: s.runEarned };
  });
  const d = $derived(live.d);
  const from = $derived(d.depth);
  const to = $derived(d.reachable);
  const oct = $derived(to - from);
  const gain = $derived(live.gain);
  const voices = $derived(live.voices);
  const hzFrom = $derived(d.fundamentalHz);
  const hzTo = $derived(G.MIDDLE_C_HZ / Math.pow(2, to));
  const octaves = (n: number) => `${count(n)} octave${n === 1 ? '' : 's'}`;

  // One line of patience, only when the next octave is under 5 minutes away at this rate.
  const patience = $derived.by(() => {
    const rate = frameRates().total;
    const left = d.nextThreshold - live.runEarned;
    return rate > 0 && left > 0 && left / rate < 300 ? `Waiting for ${num(d.nextThreshold)} would reach ${to + 1}, ${waitText(left / rate)}.` : '';
  });

  function confirm() {
    // Read at the click: the depth reachable and the gain are what the action is about to grant.
    const s = game.s;
    const dv = G.depthView(s);
    const before = s.overtones;
    game.closeSheet();
    game.startCeremony('descend', { overtones: G.prestigeView(s).ringOutGain, from: dv.depth, to: dv.reachable });
    const r = game.act(G.descend);
    if (!r.ok) game.endCeremony();
    else settleCeremony({ overtones: game.s.overtones - before, from: dv.depth, to: game.s.depth });
  }
</script>

<h2 class="sheet-title">Descend {octaves(oct)}?</h2>
<p class="sheet-body num">Every voice falls silent and the fundamental drops from {@html hz(hzFrom)} to {@html hz(hzTo)}.</p>
<dl class="ledger">
  <div>
    <dt>You gain</dt>
    <dd class="gain num">
      +{octaves(oct)} <span class="more">({from} to {to})</span>, +<span class="big">{@html count(gain)}</span>
      overtone{gain === 1 ? '' : 's'}<span class="more">, everything {@html mult(d.perOctave)} per octave</span>
    </dd>
  </div>
  <div>
    <dt>You keep</dt>
    <dd>every harmonic, figure, chord and recording</dd>
  </div>
  <div>
    <dt>You lose</dt>
    <dd class="num">this run: {@html num(live.resonance)} resonance, {@html count(voices)} voice{voices === 1 ? '' : 's'}</dd>
  </div>
</dl>
{#if patience}<p class="sheet-note num">{@html patience}</p>{/if}
<p class="sheet-fact">
  In 2003 the Chandra telescope saw pressure waves rippling out from the black hole in the Perseus cluster: a B-flat 57
  octaves below middle C.
</p>
<div class="sheet-actions">
  <button class="btn-quiet" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn-bronze-fill" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Descend</button>
</div>
