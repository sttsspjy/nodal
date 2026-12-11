<script lang="ts">
  // Nodal: the game screen and, above it, the big-moment cards.
  import Shell from './ui/shell/Shell.svelte';
  import Celebrate from './ui/shell/Celebrate.svelte';
  import Elsewhere from './ui/shell/Elsewhere.svelte';
  import { game } from './ui/game.svelte';
</script>

<Shell />
<Celebrate />
{#if game.ui.elsewhere}
  <!-- Another tab took over the save: this one has stopped (src/ui/loop.ts, single writer). -->
  <Elsewhere />
{/if}
