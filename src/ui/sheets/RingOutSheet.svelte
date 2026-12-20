<script lang="ts">
  // Start over with a bonus: what you get, what you keep, what starts again. The gain follows the
  // run while the sheet is open (it keeps earning); the celebration is handed what was granted.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { GEMS, countStr, short } from '../copy';
  import Icon from '../Icon.svelte';
  import { settleCeremony } from './settle';

  const gain = $derived.by(() => {
    game.v;
    return G.prestigeView(game.s).ringOutGain;
  });
  const first = game.s.overtonesEarned === 0;
  const keep = ['Gems', game.s.upgrades.length ? 'upgrades' : '', game.s.chords.length ? 'chords' : '', 'patterns you found'].filter(Boolean);

  function confirm() {
    // Read at the click, not when the sheet opened: the run kept earning in between.
    const before = game.s.overtones;
    game.closeSheet();
    game.startCeremony('ringOut', { overtones: G.prestigeView(game.s).ringOutGain });
    const r = game.act(G.ringOut);
    if (!r.ok) game.endCeremony();
    else settleCeremony({ overtones: game.s.overtones - before });
  }
</script>

<div class="sh-badge gem"><Icon name="restart" size={36} stroke={2.4} /></div>
<h2 class="sh-title">Start over with a bonus?</h2>
<p class="sh-text">
  {#if first}Trade your {short(game.s.runEarned)} notes for gems. Spend gems on upgrades that make every round faster.{:else}Trade this round for gems.{/if}
</p>
<div class="sh-list">
  <div class="sh-item get">
    <span class="ic"><Icon name="gem" size={20} stroke={2.4} /></span>
    <span><span class="k">You get</span><br /><span class="v num">+{countStr(gain)} {gain === 1 ? 'gem' : GEMS}</span></span>
  </div>
  <div class="sh-item keep">
    <span class="ic"><Icon name="check" size={20} stroke={2.8} /></span>
    <span><span class="k">You keep</span><br /><span class="v">{keep.join(', ')}</span></span>
  </div>
  <div class="sh-item lose">
    <span class="ic"><Icon name="restart" size={20} stroke={2.4} /></span>
    <span><span class="k">Starts again</span><br /><span class="v">Notes, instruments, pattern level</span></span>
  </div>
</div>
<div class="sh-actions">
  <button class="btn btn-grey" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn btn-green wide" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Start over</button>
</div>
