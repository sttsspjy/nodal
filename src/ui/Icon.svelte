<script lang="ts">
  import { ICONS, type Icon } from './icons';

  interface Props {
    name: Icon;
    size?: number;
    stroke?: number;
    label?: string;
  }
  let { name, size = 24, stroke = 2, label }: Props = $props();
</script>

<svg
  class="icon"
  viewBox="0 0 24 24"
  width={size}
  height={size}
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}>{@html ICONS[name]}</svg
>

<style>
  .icon {
    display: block;
    flex: none;
  }
</style>
