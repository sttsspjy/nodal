<script lang="ts">
  // The Rest confirm (DESIGN 13.5): end this movement, begin the next.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, mult } from '../format';
  import { press } from '../motion/actions';
  import { settleCeremony } from './settle';

  const s = game.s;
  const from = s.movement;
  const to = (from + 1) as 2 | 3;
  const gain = $derived.by(() => {
    game.v;
    return G.prestigeView(game.s).ringOutGain;
  });
  // Movement multipliers are ×1, ×3, ×10 (engine MOVEMENT_MULT): the step is what "for good" adds.
  const step = to === 2 ? 3 : 10 / 3;
  const title = from === 1 ? 'End the workshop?' : 'End the Earth?';
  const body =
    to === 2
      ? 'A Rest is the silence between movements. Every voice falls silent, the plate becomes a disc, and the Earth begins.'
      : 'A Rest is the silence between movements. Every voice falls silent, the disc becomes a sphere, and the sky begins.';

  function confirm() {
    const before = game.s.overtones;
    game.closeSheet();
    game.startCeremony('rest', { overtones: G.prestigeView(game.s).ringOutGain, from, to });
    const r = game.act(G.rest);
    if (!r.ok) game.endCeremony();
    else settleCeremony({ overtones: game.s.overtones - before });
  }
</script>

<h2 class="sheet-title">{title}</h2>
<p class="sheet-body">{body}</p>
<dl class="ledger">
  <div>
    <dt>You gain</dt>
    {#if gain > 0}
      <dd class="gain num">
        +<span class="big">{@html count(gain)}</span> overtone{gain === 1 ? '' : 's'}<span class="more"
          >, everything {@html mult(step)} for good, a new plate</span
        >
      </dd>
    {:else}
      <dd class="num">everything {@html mult(step)} for good, and a new plate</dd>
    {/if}
  </div>
  <div>
    <dt>You keep</dt>
    <dd>every harmonic, figure, chord, ratio and recording</dd>
  </div>
  <div>
    <dt>You lose</dt>
    <dd>this run</dd>
  </div>
</dl>
<p class="sheet-fact">Ernst Chladni showed his plates to Napoleon in 1809; the emperor paid for a French translation of his book.</p>
<div class="sheet-actions">
  <button class="btn-quiet" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn-lamp" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Rest</button>
</div>
