<script lang="ts">
  // Mounts the open sheet. Lives inside the score column, so on desktop its scrim covers only
  // the score; on the phone the sheet is fixed to the screen's foot and the plate docks above it.
  import { untrack } from 'svelte';
  import { game, type SheetKind } from '../game.svelte';
  import Sheet from './Sheet.svelte';
  import OfflineSheet from './OfflineSheet.svelte';
  import RingOutSheet from './RingOutSheet.svelte';
  import RestSheet from './RestSheet.svelte';
  import DescendSheet from './DescendSheet.svelte';
  import EraseSheet from './EraseSheet.svelte';
  import EndingSheet from './EndingSheet.svelte';
  import './sheets.css';

  const LABELS: Record<SheetKind, string> = {
    offline: 'While you were away',
    ringOut: 'Start over with a bonus?',
    rest: 'Go to the next stage?',
    descend: 'Go deeper?',
    erase: 'Delete your save?',
    ending: 'Play the final chord?',
  };

  let shown: SheetKind | null = $state(null);
  let serial = $state(0);
  let closing = $state(false);

  $effect(() => {
    const k = game.ui.sheet;
    untrack(() => {
      if (k && k !== shown) {
        shown = k;
        serial++;
        closing = false;
      } else if (k && closing) {
        closing = false;
      } else if (!k && shown) {
        closing = true;
      }
    });
  });

  function closed() {
    if (game.ui.sheet) {
      // Opened again (the same kind) while this one was leaving: mount it afresh, never leave
      // the score inert behind a sheet that is not there.
      if (game.ui.sheet === shown) {
        serial++;
        closing = false;
      }
      return;
    }
    shown = null;
    closing = false;
  }
</script>

{#if shown}
  {#key serial}
    <Sheet label={LABELS[shown]} {closing} onclosed={closed}>
      {#if shown === 'offline'}
        <OfflineSheet />
      {:else if shown === 'ringOut'}
        <RingOutSheet />
      {:else if shown === 'rest'}
        <RestSheet />
      {:else if shown === 'descend'}
        <DescendSheet />
      {:else if shown === 'erase'}
        <EraseSheet />
      {:else if shown === 'ending'}
        <EndingSheet />
      {/if}
    </Sheet>
  {/key}
{/if}
