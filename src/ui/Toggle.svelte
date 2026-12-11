<script lang="ts">
  // An iOS switch: green when on. The thumb moves with a spring curve.
  interface Props {
    checked: boolean;
    onchange: (on: boolean) => void;
    label: string;
    showLabel?: boolean;
  }
  let { checked, onchange, label, showLabel = false }: Props = $props();
</script>

<button
  type="button"
  class="tg"
  role="switch"
  aria-checked={checked}
  aria-label={showLabel ? undefined : label}
  onclick={() => onchange(!checked)}
>
  {#if showLabel}<span class="lb">{label}</span>{/if}
  <span class="track" class:on={checked}><span class="thumb"></span></span>
</button>

<style>
  .tg {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    font-weight: 800;
    font-size: 15px;
    color: var(--label);
  }
  .track {
    position: relative;
    width: 51px;
    height: 31px;
    border-radius: 16px;
    background: var(--sep);
    transition: background-color 200ms linear;
    flex: none;
  }
  .track.on {
    background: var(--buy);
  }
  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 27px;
    height: 27px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 2px 4px rgb(0 0 0 / 0.2);
    transition: transform var(--dur-spring) var(--ease-spring);
  }
  .track.on .thumb {
    transform: translateX(20px);
  }
</style>
