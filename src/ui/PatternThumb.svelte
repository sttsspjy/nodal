<script lang="ts">
  // A small drawing of a sand pattern on a plate-coloured tile.
  import type { Figure } from '../game';
  import * as G from '../game';
  import { thumbnail, blit } from './panels/figures/thumbs';

  interface Props {
    figure: Figure;
    size: number;
    color?: string;
    round?: boolean;
  }
  let { figure, size, color = '#ffdf4d', round = false }: Props = $props();

  let canvas: HTMLCanvasElement;
  $effect(() => {
    const key = G.figureKey(figure);
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const src = thumbnail(figure, key, size, color, dpr);
    blit(canvas, src);
  });
</script>

<span class="thumb" class:round style="width:{size}px;height:{size}px">
  <canvas bind:this={canvas} style="width:{size - 8}px;height:{size - 8}px" aria-hidden="true"></canvas>
</span>

<style>
  .thumb {
    display: grid;
    place-items: center;
    flex: none;
    border-radius: 12px;
    background: var(--plate-base);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
  }
  canvas {
    display: block;
  }
</style>
