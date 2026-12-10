<script lang="ts">
  // Slider (DESIGN 5.12): 2 px track with a lamp fill, 22 px thumb. Pointer drag anywhere on
  // the track; arrows step 5 %, Page keys 20 %, Home/End to the ends.
  interface Props {
    value: number;
    onchange: (v: number) => void;
    label: string;
  }

  let { value, onchange, label }: Props = $props();
  let track: HTMLElement;
  let dragging = $state(false);

  const clamp = (v: number) => Math.max(0, Math.min(1, v));

  function fromPointer(e: PointerEvent) {
    const r = track.getBoundingClientRect();
    onchange(clamp((e.clientX - r.left) / Math.max(1, r.width)));
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    dragging = true;
    track.setPointerCapture(e.pointerId);
    fromPointer(e);
  }
  function move(e: PointerEvent) {
    if (dragging) fromPointer(e);
  }
  function up() {
    dragging = false;
  }
  function key(e: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05, PageUp: 0.2, PageDown: -0.2 };
    if (e.key in steps) onchange(clamp(Math.round((value + steps[e.key]) * 100) / 100));
    else if (e.key === 'Home') onchange(0);
    else if (e.key === 'End') onchange(1);
    else return;
    e.preventDefault();
  }
</script>

<span
  class="slider"
  class:is-dragging={dragging}
  bind:this={track}
  style="--v: {value.toFixed(3)}"
  role="slider"
  tabindex="0"
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(value * 100)}
  aria-valuetext="{Math.round(value * 100)} percent"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onkeydown={key}
><i></i></span>

<style>
  .slider {
    width: 210px;
    height: 30px;
    position: relative;
    display: block;
    cursor: pointer;
    touch-action: none;
    border-radius: 15px;
  }
  .slider::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 14px;
    height: 2px;
    border-radius: 1px;
    background: linear-gradient(to right, var(--lamp) calc(var(--v) * 100%), var(--c-rule) 0);
  }
  .slider i {
    position: absolute;
    top: 4px;
    left: calc(var(--v) * 100% - 11px);
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--ink);
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.5);
    transition: transform 160ms var(--ease-press);
  }
  .slider.is-dragging i {
    transform: scale(1.08);
  }
  :global(.is-phone) .slider {
    width: 170px;
  }
</style>
