<script lang="ts">
  // Play the final chord. If sound is off or quiet, it offers to turn it on first.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { savePrefs } from '../settings/prefs';
  import Icon from '../Icon.svelte';

  const quiet = $derived(!game.ui.soundOn || game.ui.volume < 0.2);

  function soundOn() {
    game.ui.soundOn = true;
    if (game.ui.volume < 0.2) game.ui.volume = 0.6;
    savePrefs();
  }

  function confirm() {
    game.closeSheet();
    game.startCeremony('finale', {});
    const r = game.act(G.playFirstSound);
    if (!r.ok) game.endCeremony();
  }
</script>

<div class="sh-badge final"><Icon name="trophy" size={36} stroke={2.4} /></div>
<h2 class="sh-title">Play the final chord?</h2>
<p class="sh-text">Every instrument plays together. This finishes the game. You can keep playing afterwards.</p>
{#if quiet}
  <p class="sh-note">Sound is off. The ending is best with sound.</p>
{/if}
<div class="sh-actions">
  {#if quiet}
    <button class="btn btn-grey" type="button" onclick={soundOn} use:press={{ scale: 0.97 }}><Icon name="soundOn" size={20} /> Sound on</button>
  {:else}
    <button class="btn btn-grey" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  {/if}
  <button class="btn btn-green wide" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Play it</button>
</div>
