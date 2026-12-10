<script lang="ts">
  // Erase confirm (DESIGN 5.12). After: "Save erased." and the intro.
  import { game } from '../game.svelte';
  import { eraseSave } from '../loop';
  import { press } from '../motion/actions';

  function confirm() {
    game.closeSheet();
    game.ui.settingsOpen = false;
    eraseSave();
  }
</script>

<h2 class="sheet-title">Erase this save?</h2>
<p class="sheet-body">Every voice, figure, chord and overtone will be gone. This cannot be undone.</p>
<div class="sheet-actions">
  <button class="btn-quiet" type="button" onclick={() => game.closeSheet()} use:press={{ scale: 0.97 }}>Keep it</button>
  <button class="btn-danger-fill" type="button" onclick={confirm} use:press={{ scale: 0.97 }}>Erase</button>
</div>
