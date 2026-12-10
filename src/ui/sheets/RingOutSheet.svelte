<script lang="ts">
  // Ring-out confirm (DESIGN 5.13, 8.1). The ledger is read once, when the sheet opens, so it
  // does not change under the player's finger while the run keeps earning.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, figureLabelHtml, num } from '../format';
  import { press } from '../motion/actions';

  const s = game.s;
  const gain = G.prestigeView(s).ringOutGain;
  const figures = s.figures.length;
  const chords = s.chords.length;
  const harmonics = s.upgrades.length;
  let voices = 0;
  for (const id of Object.keys(s.voices) as G.VoiceId[]) voices += s.voices[id].owned;
  const place = s.movement === 1 ? 'The workshop starts again from one tuning fork.' : s.movement === 2 ? 'The Earth starts again from the first voice.' : 'The sky starts again from the first voice.';

  const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
  const keep = [
    plural(figures, 'figure', 'figures'),
    chords > 0 ? plural(chords, 'chord', 'chords') : '',
    harmonics > 0 ? plural(harmonics, 'harmonic', 'harmonics') : '',
  ].filter(Boolean);
  const lose = [
    `${num(s.resonance)} resonance`,
    plural(voices, 'voice', 'voices'),
    s.mode > 0 ? `<span style="white-space: nowrap">mode ${figureLabelHtml(G.currentFigure(s))}</span>` : '',
  ].filter(Boolean);

  function confirm() {
    game.closeSheet();
    game.startCeremony('ringOut', { overtones: gain });
    const r = game.act(G.ringOut);
    if (r.ok) game.announce(`Rang out. ${r.detail} overtone${r.detail === '1' ? '' : 's'}.`);
    else game.endCeremony();
  }
</script>

<h2 class="sheet-title">Let it ring out?</h2>
<p class="sheet-body">Every voice falls silent and the sand comes to rest. {place}</p>
<dl class="ledger">
  <div>
    <dt>You gain</dt>
    <dd class="gain num">+<span class="big">{@html count(gain)}</span> overtone{gain === 1 ? '' : 's'}</dd>
  </div>
  <div>
    <dt>You keep</dt>
    <dd class="num">{@html keep.join(', ')}</dd>
  </div>
  <div>
    <dt>You lose</dt>
    <dd class="num">{@html lose.join(', ')}</dd>
  </div>
</dl>
<p class="sheet-fact">A large bell can hum for minutes after the strike. The hum is the last partial to fade.</p>
<div class="sheet-actions">
  <button class="btn-quiet" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn-bronze-fill" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Let it ring out</button>
</div>
