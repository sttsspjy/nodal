<script lang="ts">
  // Go deeper (Stage 3): the depth you reach, what you get, what starts again.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { frameRates } from '../loop';
  import { press } from '../motion/actions';
  import { GEMS, NOTES, countStr, short, timeStr, times } from '../copy';
  import Icon from '../Icon.svelte';
  import { settleCeremony } from './settle';

  // The run keeps earning while the sheet is open: the depth reached and the gain follow it.
  const live = $derived.by(() => {
    game.v;
    const s = game.s;
    return { d: G.depthView(s), gain: G.prestigeView(s).ringOutGain, runEarned: s.runEarned };
  });
  const d = $derived(live.d);
  const gain = $derived(live.gain);
  const steps = $derived(d.reachable - d.depth);

  // One line of patience, only when one more level is under 5 minutes away at this rate.
  const patience = $derived.by(() => {
    const rate = frameRates().total;
    const left = d.nextThreshold - live.runEarned;
    return rate > 0 && left > 0 && left / rate < 300 ? `Wait ${timeStr(left / rate)} to reach depth ${d.reachable + 1} instead.` : '';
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

<div class="sh-badge deep"><Icon name="down" size={36} stroke={2.4} /></div>
<h2 class="sh-title">Go deeper?</h2>
<p class="sh-text num">Depth {d.depth} → {d.reachable}{steps > 1 ? ` (${steps} levels at once)` : ''}</p>
<div class="sh-list">
  <div class="sh-item get">
    <span class="ic"><Icon name="gem" size={20} stroke={2.4} /></span>
    <span><span class="k">You get</span><br /><span class="v num">+{countStr(gain)} {gain === 1 ? 'gem' : GEMS}, all {NOTES} {times(d.perOctave)} per level</span></span>
  </div>
  <div class="sh-item keep">
    <span class="ic"><Icon name="check" size={20} stroke={2.8} /></span>
    <span><span class="k">You keep</span><br /><span class="v">Gems, upgrades, chords, patterns you found, recordings</span></span>
  </div>
  <div class="sh-item lose">
    <span class="ic"><Icon name="restart" size={20} stroke={2.4} /></span>
    <span><span class="k">Starts again</span><br /><span class="v num">{short(game.s.resonance)} notes, instruments, pattern level</span></span>
  </div>
</div>
{#if patience}<p class="sh-note num">{patience}</p>{/if}
<div class="sh-actions">
  <button class="btn btn-grey" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn btn-green wide" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Go deeper</button>
</div>
