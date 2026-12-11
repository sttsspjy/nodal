<script lang="ts" generics="T extends string | number">
  // A small segmented control (iOS style): a grey trough with a white pill on the choice.
  import { press } from './motion/actions';

  interface Props {
    items: { value: T; label: string }[];
    value: T;
    onselect: (v: T) => void;
    label: string;
  }
  let { items, value, onselect, label }: Props = $props();
</script>

<div class="seg" role="radiogroup" aria-label={label}>
  {#each items as it (it.value)}
    <button
      type="button"
      role="radio"
      aria-checked={it.value === value}
      class:on={it.value === value}
      onclick={() => onselect(it.value)}
      use:press={{ scale: 0.94 }}>{it.label}</button
    >
  {/each}
</div>

<style>
  .seg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 12px;
    background: var(--card-2);
  }
  button {
    min-width: 50px;
    min-height: 38px;
    padding: 0 10px;
    border-radius: 9px;
    font-weight: 800;
    font-size: 14px;
    color: var(--label-2);
    text-align: center;
    transition: background-color 160ms linear, color 160ms linear;
  }
  button.on {
    background: var(--card);
    color: var(--label);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.14);
  }
</style>
