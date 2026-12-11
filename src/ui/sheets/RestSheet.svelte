<script lang="ts">
  // Go to the next stage: what you get, what you keep, what starts again.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { GEMS, STAGES, countStr } from '../copy';
  import Icon from '../Icon.svelte';
  import { settleCeremony } from './settle';

  const from = game.s.movement;
  const to = (from + 1) as 2 | 3;
  const next = STAGES[to];
  const gain = $derived.by(() => {
    game.v;
    return G.prestigeView(game.s).ringOutGain;
  });
  const mult = $derived.by(() => {
    game.v;
    return G.prestigeView(game.s).rest?.nextMovementMult ?? (to === 2 ? 3 : 10);
  });

  function confirm() {
    const before = game.s.overtones;
    game.closeSheet();
    game.startCeremony('rest', { overtones: G.prestigeView(game.s).ringOutGain, from, to });
    const r = game.act(G.rest);
    if (!r.ok) game.endCeremony();
    else settleCeremony({ overtones: game.s.overtones - before });
  }
</script>

<div class="sh-badge go"><Icon name="star" size={36} stroke={2.4} /></div>
<h2 class="sh-title">Go to Stage {next.n}: {next.name}?</h2>
<p class="sh-text">{next.goal}</p>
<div class="sh-list">
  <div class="sh-item boost">
    <span class="ic"><Icon name="boost" size={20} stroke={2.4} /></span>
    <span><span class="k">You get</span><br /><span class="v num">All notes ×{mult}, new instruments{gain > 0 ? `, +${countStr(gain)} ${gain === 1 ? 'gem' : GEMS}` : ''}</span></span>
  </div>
  <div class="sh-item keep">
    <span class="ic"><Icon name="check" size={20} stroke={2.8} /></span>
    <span><span class="k">You keep</span><br /><span class="v">Gems, upgrades, chords, patterns you found{from === 2 ? ', recordings' : ''}</span></span>
  </div>
  <div class="sh-item lose">
    <span class="ic"><Icon name="restart" size={20} stroke={2.4} /></span>
    <span><span class="k">Starts again</span><br /><span class="v">Notes, instruments, pattern level</span></span>
  </div>
</div>
<div class="sh-actions">
  <button class="btn btn-grey" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn btn-green wide" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Go to {next.name}</button>
</div>
