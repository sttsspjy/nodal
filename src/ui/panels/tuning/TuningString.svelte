<script lang="ts">
  // One monochord string (DESIGN.md 5.9, 13.2): frets at true pitch, a lamp dot for the chosen
  // ratio. Drag the dot (or press anywhere on the string): it follows the finger and plucks each
  // fret it crosses (a preview only: nothing is tuned, so scrubbing finds no chords), and on
  // release commits the nearest fret and snaps there with the snap spring. Moving the finger
  // away from the string gears the drag down (half speed at 24 px, a quarter at 48 px), with a
  // lamp thread from dot to finger. Keyboard: Left/Right fret by fret, Home 1/1, End 2/1.
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { VoiceId } from '../../../game';
  import { nearestFret, type Fret } from './ratios';
  import { SpringValue, tokenSpring, REDUCED } from '../shared/spring';

  let {
    id,
    name,
    ratio,
    frets,
    sounding,
    hover = '',
    reduced = false,
    onTune,
    onPreview,
    onHover,
  }: {
    id: VoiceId;
    name: string;
    ratio: string;
    frets: Fret[];
    sounding: Set<string>;
    hover?: string;
    reduced?: boolean;
    /** Commit a tuning. `heard` is true when the drag already plucked this fret. */
    onTune: (id: VoiceId, ratio: string, heard?: boolean) => void;
    /** Pluck a fret while dragging, without tuning anything. */
    onPreview: (ratio: string) => void;
    onHover: (fret: string | null) => void;
  } = $props();

  let stringEl: HTMLDivElement | undefined = $state();
  let dotEl: HTMLSpanElement | undefined = $state();
  let threadEl: SVGLineElement | undefined = $state();
  let dragging = $state(false);
  let keyFocus = $state(false);
  const active = $derived(dragging || keyFocus);

  const index = $derived.by(() => {
    const i = frets.findIndex((f) => f.id === ratio);
    return i >= 0 ? i : 0;
  });
  /** The fret under the finger while dragging, shown in the reading before it is committed. */
  let near = $state(-1);
  const shownIndex = $derived(dragging && near >= 0 && near < frets.length ? near : index);
  const cur = $derived(frets[index]);
  const shown = $derived(frets[shownIndex]);
  const prev = $derived(shownIndex > 0 ? frets[shownIndex - 1] : null);
  const next = $derived(shownIndex < frets.length - 1 ? frets[shownIndex + 1] : null);

  const FOLLOW = tokenSpring('press');
  const SNAP = tokenSpring('snap');

  // drag state (plain, not reactive: it changes on every pointer event)
  let target = 0;
  let lastClientX = 0;
  let width = 1;
  let rectTop = 0;
  let rectLeft = 0;
  let rowH = 36;
  let px = 0;
  let py = 0;
  let snapped = -1;
  let heard = '';

  function place(x: number): void {
    if (dotEl) dotEl.style.left = `${x * 100}%`;
    drawThread();
  }

  function drawThread(): void {
    if (!threadEl) return;
    const away = dragging && Math.abs(py - rowH / 2) > 6;
    threadEl.style.opacity = away ? '1' : '0';
    if (!away) return;
    threadEl.setAttribute('x1', String(dot.x * width));
    threadEl.setAttribute('y1', String(rowH / 2));
    threadEl.setAttribute('x2', String(px));
    threadEl.setAttribute('y2', String(py));
  }

  const dot = new SpringValue(0, SNAP, place, 0.0004);
  onDestroy(() => dot.destroy());
  onMount(() => dot.set(untrack(() => cur?.x ?? 0)));

  // Outside changes (the Tuning hand, a key press, a release) glide the dot to its fret.
  $effect(() => {
    const x = cur?.x;
    const busy = dragging;
    if (x === undefined || busy) return;
    untrack(() => {
      if (Math.abs(dot.x - x) < 1e-6 && !dot.moving) return;
      dot.to(x, { params: reduced ? REDUCED : SNAP });
    });
  });

  function clamp01(x: number): number {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function measure(): void {
    if (!stringEl) return;
    const r = stringEl.getBoundingClientRect();
    width = Math.max(1, r.width);
    rectLeft = r.left;
    rectTop = r.top;
    rowH = r.height;
  }

  function onDown(e: PointerEvent): void {
    if (e.button !== 0 || !stringEl || !frets.length) return;
    measure();
    const fx = (e.clientX - rectLeft) / width;
    const onDot = Math.abs(fx - dot.x) * width < 14;
    target = onDot ? dot.x : clamp01(fx);
    lastClientX = e.clientX;
    px = e.clientX - rectLeft;
    py = e.clientY - rectTop;
    snapped = index;
    near = index;
    heard = '';
    dragging = true;
    try { stringEl.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    stringEl.focus({ preventScroll: true });
    dot.to(target, { params: reduced ? REDUCED : FOLLOW });
    preview();
    e.preventDefault();
  }

  function onMove(e: PointerEvent): void {
    if (!dragging) {
      if (e.pointerType !== 'mouse' || !stringEl) return;
      measure();
      const fx = (e.clientX - rectLeft) / width;
      const i = nearestFret(frets, fx);
      onHover(Math.abs(frets[i].x - fx) * width < 8 ? frets[i].id : null);
      return;
    }
    const dx = e.clientX - lastClientX;
    lastClientX = e.clientX;
    px = e.clientX - rectLeft;
    py = e.clientY - rectTop;
    const away = Math.abs(py - rowH / 2);
    const gear = Math.pow(2, -Math.max(0, away - 4) / 22);
    target = clamp01(target + (dx / width) * gear);
    dot.to(target, { params: reduced ? REDUCED : FOLLOW });
    preview();
    drawThread();
  }

  /** Pluck the fret under the finger when it changes (audio only; the engine coalesces). */
  function preview(): void {
    const i = nearestFret(frets, target);
    if (i === snapped) return;
    snapped = i;
    near = i;
    heard = frets[i].id;
    onPreview(frets[i].id);
  }

  function onUp(): void {
    if (!dragging) return;
    dragging = false;
    const i = nearestFret(frets, target);
    if (frets[i].id !== ratio) onTune(id, frets[i].id, frets[i].id === heard);
    // keep the spring's velocity: the dot is thrown onto its fret and settles like a string
    dot.to(frets[i].x, { params: reduced ? REDUCED : SNAP });
    drawThread();
  }

  /** The browser took the gesture (a scroll, say): nothing is tuned, the dot goes back. */
  function onCancel(): void {
    if (!dragging) return;
    dragging = false;
    dot.to(cur?.x ?? 0, { params: reduced ? REDUCED : SNAP });
    drawThread();
  }

  function onKey(e: KeyboardEvent): void {
    let i = index;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i -= 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i += 1;
    else if (e.key === 'Home') i = Math.max(0, frets.findIndex((f) => f.id === '1/1'));
    else if (e.key === 'End') i = frets.length - 1;
    else if (e.key === 'PageDown') i -= 3;
    else if (e.key === 'PageUp') i += 3;
    else return;
    e.preventDefault();
    i = Math.max(0, Math.min(frets.length - 1, i));
    if (frets[i] && frets[i].id !== ratio) onTune(id, frets[i].id);
  }

  function onFocus(e: FocusEvent): void {
    keyFocus = (e.currentTarget as HTMLElement).matches(':focus-visible');
  }
</script>

<span class="name" class:active>{name}</span>
<div
  class="string"
  class:active
  class:dragging
  bind:this={stringEl}
  role="slider"
  tabindex="0"
  aria-label="{name}, tuning"
  aria-valuemin={0}
  aria-valuemax={Math.max(0, frets.length - 1)}
  aria-valuenow={index}
  aria-valuetext="{ratio}, {cur?.name ?? ''}"
  onpointerdown={onDown}
  onpointermove={onMove}
  onpointerup={onUp}
  onpointercancel={onCancel}
  onpointerleave={() => { if (!dragging) onHover(null); }}
  onkeydown={onKey}
  onfocus={onFocus}
  onblur={() => (keyFocus = false)}
>
  <span class="line" aria-hidden="true"></span>
  {#each frets as f, i (f.id)}
    <i
      class="tick"
      class:on={sounding.has(f.id)}
      class:hover={hover === f.id}
      class:end={i === 0 || i === frets.length - 1}
      style="left: {f.x * 100}%; height: {f.len}px; margin-top: {-f.len / 2}px"
      aria-hidden="true"
    ></i>
  {/each}
  <span class="dot" bind:this={dotEl} aria-hidden="true"></span>
  <svg class="thread" aria-hidden="true"><line bind:this={threadEl} /></svg>
</div>
<span class="reading" class:active aria-hidden="true">
  <span class="nb nd-frac">{prev?.id ?? ''}</span>
  <span class="now nd-frac">{shown?.id ?? ratio}</span>
  <span class="nb nd-frac">{next?.id ?? ''}</span>
</span>
<span class="rname" class:active aria-hidden="true"><span>{shown?.name ?? ''}</span></span>

<style>
  .name {
    grid-column: 1;
    display: flex;
    align-items: center;
    height: var(--row);
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 16px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 160ms linear;
  }
  .string {
    grid-column: 2;
    position: relative;
    height: var(--row);
    cursor: pointer;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    outline: none;
    -webkit-tap-highlight-color: transparent;
  }
  .string.dragging { cursor: grabbing; }
  .string:focus-visible::after {
    content: '';
    position: absolute;
    inset: 2px -10px;
    border-radius: var(--r-row);
    outline: 2px solid var(--c-focus);
    outline-offset: 0;
    pointer-events: none;
  }
  .line {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 1px;
    background: var(--c-locked);
  }
  .tick {
    position: absolute;
    top: 50%;
    width: 1px;
    margin-left: -0.5px;
    background: var(--c-locked);
    transition: background-color 160ms linear;
  }
  .tick.on { width: 1.5px; margin-left: -0.75px; background: var(--c-text); }
  .tick.hover { background: var(--c-text); }
  .dot {
    position: absolute;
    top: 50%;
    left: 0;
    width: 12px;
    height: 12px;
    margin: -6px 0 0 -6px;
    border-radius: var(--r-pill);
    background: var(--lamp);
    box-shadow: 0 0 0 4px rgb(from var(--lamp) r g b / 0.16), 0 0 14px rgb(from var(--lamp) r g b / 0.5);
    transition: box-shadow 160ms linear;
    pointer-events: none;
    will-change: left;
  }
  .dragging .dot { box-shadow: 0 0 0 6px rgb(from var(--lamp) r g b / 0.2), 0 0 18px rgb(from var(--lamp) r g b / 0.6); }
  .thread {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .thread line { stroke: var(--lamp); stroke-width: 1; opacity: 0; }

  .reading {
    grid-column: 3;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    column-gap: 4px;
    height: var(--row);
    color: var(--lamp);
  }
  .now { font-size: 20px; line-height: 1; text-align: center; }
  .nb {
    font-size: 15px;
    line-height: 1;
    color: var(--c-locked);
    opacity: 0;
    transition: opacity 120ms linear;
  }
  .nb:first-child { text-align: right; }
  .nb:last-child { text-align: left; }
  .reading.active .nb { opacity: 1; }

  .rname {
    grid-column: 2 / 4;
    display: block;
    height: 0;
    overflow: hidden;
    text-align: right;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 13px;
    line-height: 18px;
    color: var(--c-text-muted);
    transition: height var(--dur-reveal) var(--ease-reveal);
  }
  .rname.active { height: 18px; }
  @media (max-width: 640px) {
    .name { font-size: 14.5px; }
    /* no room for the neighbours on a phone; the shared scale above names them */
    .reading { grid-template-columns: 1fr; justify-items: end; }
    .nb { display: none; }
  }
  .rname span { display: block; margin-top: -3px; }
</style>
