<script lang="ts">
  // Delete the save. After it: a fresh game.
  import { game } from '../game.svelte';
  import { eraseSave } from '../loop';
  import { press } from '../motion/actions';
  import Icon from '../Icon.svelte';

  function confirm() {
    game.closeSheet();
    game.ui.settingsOpen = false;
    eraseSave();
  }
</script>

<div class="sh-badge red"><Icon name="close" size={36} stroke={2.6} /></div>
<h2 class="sh-title">Delete your save?</h2>
<p class="sh-text">Notes, instruments, gems, upgrades and everything you found will be gone. You cannot undo this.</p>
<div class="sh-actions">
  <button class="btn btn-grey" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Keep it</button>
  <button class="btn btn-red wide" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Delete</button>
</div>
