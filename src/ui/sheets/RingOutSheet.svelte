<script lang="ts">
  // Ring-out confirm (DESIGN 5.13, 8.1). What is kept is read once; the gain and what is lost
  // follow the run while the sheet is open (it keeps earning), and the ceremony is handed what
  // the action actually granted.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, figureLabelHtml, num } from '../format';
  import { press } from '../motion/actions';
  import { settleCeremony } from './settle';

  const s = game.s;
  const live = $derived.by(() => {
    game.v;
    const st = game.s;
    let voices = 0;
    for (const id of Object.keys(st.voices) as G.VoiceId[]) voices += st.voices[id].owned;
    return { gain: G.prestigeView(st).ringOutGain, resonance: st.resonance, voices };
  });
  const gain = $derived(live.gain);
  const figures = s.figures.length;
  const chords = s.chords.length;
  const harmonics = s.upgrades.length;
  const place = s.movement === 1 ? 'The workshop starts again from one tuning fork.' : s.movement === 2 ? 'The Earth starts again from the first voice.' : 'The sky starts again from the first voice.';

  const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
  const keep = [
    plural(figures, 'figure', 'figures'),
    chords > 0 ? plural(chords, 'chord', 'chords') : '',
    harmonics > 0 ? plural(harmonics, 'harmonic', 'harmonics') : '',
  ].filter(Boolean);
  const modeLabel = s.mode > 0 ? `<span style="white-space: nowrap">mode ${figureLabelHtml(G.currentFigure(s))}</span>` : '';
  const lose = $derived(
    [`${num(live.resonance)} resonance`, plural(live.voices, 'voice', 'voices'), modeLabel].filter(Boolean),
  );

  function confirm() {
    // Read at the click, not when the sheet opened: the run kept earning in between.
    const before = game.s.overtones;
    game.closeSheet();
    game.startCeremony('ringOut', { overtones: G.prestigeView(game.s).ringOutGain });
    // The ceremony announces "Rang out. N overtones." at 7.2 s, when the gain appears.
    const r = game.act(G.ringOut);
    if (!r.ok) game.endCeremony();
    else settleCeremony({ overtones: game.s.overtones - before });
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
