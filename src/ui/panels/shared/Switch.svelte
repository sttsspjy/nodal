<script lang="ts">
  // On/off switch (DESIGN.md 5.12): lamp thumb on a lamp-tinted track when on. Two sizes:
  // 'mini' (28 x 16, inline with a label) and 'full' (50 x 30). The thumb moves with the pill
  // curve. The visible label is part of the button, so the whole label toggles it.
  let {
    checked,
    label = '',
    ariaLabel = '',
    size = 'mini',
    onchange,
    tabindex,
  }: {
    checked: boolean;
    label?: string;
    ariaLabel?: string;
    size?: 'mini' | 'full';
    onchange: (on: boolean) => void;
    tabindex?: number;
  } = $props();
</script>

<button
  type="button"
  role="switch"
  class="sw {size}"
  aria-checked={checked}
  aria-label={ariaLabel || undefined}
  {tabindex}
  onclick={(e) => { e.stopPropagation(); onchange(!checked); }}
>
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
  {#if label}<span class="lab">{label}</span>{/if}
</button>

<style>
  .sw {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-muted);
    font: inherit;
    font-size: 12.5px;
    letter-spacing: var(--track-small);
    cursor: pointer;
    min-height: 28px;
    -webkit-tap-highlight-color: transparent;
    border-radius: var(--r-pill);
  }
  .sw:focus-visible { outline: none; }
  .sw:focus-visible .track { outline: 2px solid var(--c-focus); outline-offset: 3px; }
  .track {
    position: relative;
    flex: none;
    width: 28px;
    height: 16px;
    border-radius: var(--r-pill);
    background: var(--c-well);
    box-shadow: inset 0 0 0 1px var(--c-rule);
    transition: background-color 160ms linear, box-shadow 160ms linear;
  }
  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--ink-2);
    transition: transform var(--dur-pill) var(--ease-pill), background-color 160ms linear;
  }
  .sw[aria-checked='true'] .track {
    background: rgb(from var(--lamp) r g b / 0.22);
    box-shadow: inset 0 0 0 1px rgb(from var(--lamp) r g b / 0.5);
  }
  .sw[aria-checked='true'] .thumb { transform: translateX(12px); background: var(--lamp); }
  .sw[aria-checked='true'] .lab { color: var(--c-text); }
  .sw:hover .lab { color: var(--c-text); }
  .full { font-size: var(--t-small); font-weight: var(--w-medium); gap: 12px; min-height: 44px; }
  .full .track { width: 50px; height: 30px; }
  .full .thumb { top: 3px; left: 3px; width: 24px; height: 24px; }
  .full[aria-checked='true'] .thumb { transform: translateX(20px); }
  .lab { white-space: nowrap; transition: color 160ms linear; }
  @media (max-width: 640px) { .sw { min-height: 44px; } }
</style>
