<script lang="ts">
  // Nodal: the shell (stage and score) and, above everything, the ceremonies.
  import Shell from './ui/shell/Shell.svelte';
  import Ceremonies from './ui/movement/Ceremonies.svelte';
  import Elsewhere from './ui/shell/Elsewhere.svelte';
  import { game } from './ui/game.svelte';
</script>

<Shell />
<Ceremonies />
{#if game.ui.elsewhere}
  <!-- Another tab took over the save: this one has stopped (src/ui/loop.ts, single writer). -->
  <Elsewhere />
{/if}
