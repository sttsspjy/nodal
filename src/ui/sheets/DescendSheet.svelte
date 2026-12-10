<script lang="ts">
  // Descend confirm (DESIGN 13.4).
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, hz, mult, num, waitText } from '../format';
  import { frameRates } from '../loop';
  import { press } from '../motion/actions';

  const s = game.s;
  const d = G.depthView(s);
  const pv = G.prestigeView(s);
  const from = d.depth;
  const to = d.reachable;
  const oct = to - from;
  const gain = pv.ringOutGain;
  let voices = 0;
  for (const id of Object.keys(s.voices) as G.VoiceId[]) voices += s.voices[id].owned;
  const hzFrom = d.fundamentalHz;
  const hzTo = G.MIDDLE_C_HZ / Math.pow(2, to);
  const octaves = (n: number) => `${count(n)} octave${n === 1 ? '' : 's'}`;

  // One line of patience, only when the next octave is under 5 minutes away at this rate.
  const rate = frameRates().total;
  const left = d.nextThreshold - s.runEarned;
  const patience = rate > 0 && left > 0 && left / rate < 300 ? `Waiting for ${num(d.nextThreshold)} would reach ${to + 1}, ${waitText(left / rate)}.` : '';

  function confirm() {
    game.closeSheet();
    game.startCeremony('descend', { overtones: gain, from, to });
    const r = game.act(G.descend);
    if (!r.ok) game.endCeremony();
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
    <dd class="num">this run: {@html num(s.resonance)} resonance, {@html count(voices)} voice{voices === 1 ? '' : 's'}</dd>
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
