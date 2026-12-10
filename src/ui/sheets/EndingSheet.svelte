<script lang="ts">
  // "Sound the first note?" (DESIGN 13.6). If sound is off or quiet, it says so first.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { savePrefs } from '../settings/prefs';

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

<h2 class="sheet-title">Sound the first note?</h2>
<p class="sheet-body">Everything you have tuned plays together, over the first sound. Nothing is lost: afterwards, the music goes on.</p>
{#if quiet}
  <p class="sheet-note">Sound is off. The ending is mostly sound.</p>
{/if}
<div class="sheet-actions">
  {#if quiet}
    <button class="btn-quiet is-lead" type="button" onclick={soundOn} use:press={{ scale: 0.97 }}>Turn sound on</button>
  {/if}
  <button class="btn-quiet" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Not yet</button>
  <button class="btn-lamp" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Sound it</button>
</div>
