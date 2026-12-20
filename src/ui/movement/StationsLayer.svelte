<script lang="ts">
  // Listening stations on the Earth plate (DESIGN 13.3): the one thing allowed over the plate.
  //
  // Mounted by the shell inside the plate's float box (same box as the plate square), so the
  // phone dock's transform carries the markers with the plate. Positions are plate coordinates
  // mapped through plate.plateRect() into fractions of this box, so they stay exact at any size.
  //
  // - A marker is a 14 px ring whose arc is the progress toward the next capture; lamp when the
  //   station hears well (quality >= 0.5), ink-3 when it sits near a nodal line.
  // - Press a marker to drag it (pointer capture; 1:1, snapping to an antinode spot within 16 px
  //   with the snap spring). A chip beside it reads the live quality. Release places it.
  // - Keyboard: arrows nudge (Shift for a big step), the nudge is placed after a pause, on Enter
  //   or on blur; Enter alone moves the station to the brightest free spot; Escape cancels.
  // - When the Seismic array moves the stations after a new figure, the markers glide there with
  //   the mode spring 1.2 s after the figure call, once the sand has visibly moved.
  import { onMount, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { SpringValue } from '../motion/spring';
  import { link, arrayNote, rememberCaptures } from './shared.svelte';
  import { SOUNDS, signalWord } from '../copy';
  import Icon from '../Icon.svelte';
  import { plateToGlobe, globeToPlate } from '../../plate';

  rememberCaptures();

  let layer: HTMLDivElement | undefined = $state();

  const view = $derived.by(() => {
    game.v;
    return G.stationsView(game.s);
  });
  const movement2 = $derived.by(() => {
    game.v;
    return game.s.movement === 2;
  });
  const arrayOwned = $derived.by(() => {
    game.v;
    return game.s.upgrades.includes('array');
  });
  const arrayOn = $derived.by(() => {
    game.v;
    return game.s.upgrades.includes('array') && game.s.auto.array !== false;
  });
  const ceremony = $derived(game.ui.ceremony);
  // A Rest is the end of the movement: the markers leave while it plays (and on the sphere).
  const show = $derived(movement2 && ceremony?.kind !== 'rest' && game.ui.dock < 0.6);
  const reduced = $derived(game.ui.reducedMotion);

  // ---- Where the plate's square sits inside this box (fractions). -------------------------------
  let box = $state({ x: 0, y: 0, w: 1, h: 1 });
  function measure() {
    const lr = layer?.getBoundingClientRect();
    const pr = game.plate?.plateRect();
    if (!lr || lr.width < 2 || !pr || !(pr.size > 2)) {
      box = { x: 0, y: 0, w: 1, h: 1 };
      return;
    }
    const next = { x: (pr.left - lr.left) / lr.width, y: (pr.top - lr.top) / lr.height, w: pr.size / lr.width, h: pr.size / lr.height };
    // Before the canvas has its backing store the plate cannot answer; the shell's fit makes the
    // plate fill this box, so fall back to that rather than to a wrong answer.
    const sane = next.w > 0.5 && next.w < 1.6 && Math.abs(next.x) < 0.4 && Math.abs(next.y) < 0.4;
    const b = sane ? next : { x: 0, y: 0, w: 1, h: 1 };
    if (Math.abs(b.x - box.x) + Math.abs(b.y - box.y) + Math.abs(b.w - box.w) + Math.abs(b.h - box.h) > 1e-4) box = b;
  }

  /** Client px per plate unit. */
  function unitPx(): number {
    const lr = layer?.getBoundingClientRect();
    return lr ? (box.w * lr.width) / 2 : 200;
  }

  // On the Earth the plate's pattern is laid on the globe (plate/globe.ts): a mic is shown where
  // its plate point lies on the globe, and a point under the finger is mapped back.
  const gtmp = [0, 0];
  function shownAt(x: number, y: number): [number, number] {
    plateToGlobe(x, y, gtmp);
    return [gtmp[0], gtmp[1]];
  }

  function toPlate(cx: number, cy: number): { x: number; y: number } {
    const lr = layer!.getBoundingClientRect();
    const fx = (cx - lr.left) / lr.width;
    const fy = (cy - lr.top) / lr.height;
    globeToPlate(((fx - box.x) / box.w) * 2 - 1, ((fy - box.y) / box.h) * 2 - 1, gtmp);
    return { x: gtmp[0], y: gtmp[1] };
  }

  function clampDisc(x: number, y: number): { x: number; y: number } {
    const r = Math.hypot(x, y);
    if (r <= 0.98) return { x, y };
    return { x: (x * 0.98) / r, y: (y * 0.98) / r };
  }

  const leftPct = (x: number) => `${((box.x + ((x + 1) / 2) * box.w) * 100).toFixed(3)}%`;
  const topPct = (y: number) => `${((box.y + ((y + 1) / 2) * box.h) * 100).toFixed(3)}%`;

  // ---- One marker per station: two springs carry its displayed position. ------------------------
  interface Mk {
    el: HTMLElement | null;
    sx: SpringValue;
    sy: SpringValue;
    /** The engine position the springs are heading for. */
    x: number;
    y: number;
    timer: number;
  }
  const mks: Mk[] = [];
  const els: (HTMLElement | null)[] = $state([]);

  function place(m: Mk) {
    if (!m.el) return;
    const [gx, gy] = shownAt(m.sx.value, m.sy.value);
    m.el.style.left = leftPct(gx);
    m.el.style.top = topPct(gy);
  }

  function marker(i: number, x: number, y: number): Mk {
    let m = mks[i];
    if (m) return m;
    const mk: Mk = {
      el: null,
      x,
      y,
      timer: 0,
      sx: new SpringValue(x, 'mode', () => place(mk), 1e-4),
      sy: new SpringValue(y, 'mode', () => place(mk), 1e-4),
    };
    mks[i] = mk;
    return mk;
  }

  function placeAll() {
    for (let i = 0; i < mks.length; i++) {
      const m = mks[i];
      if (!m) continue;
      m.el = els[i] ?? null;
      place(m);
    }
  }

  let modeAt = -1e9;

  /** Follow the engine's positions (a placement elsewhere, the array, "Move to …"). */
  function sync(stations: G.StationView[], hold: boolean) {
    for (const s of stations) {
      const m = marker(s.index, s.x, s.y);
      // While a ceremony owns the plate, the markers wait; they glide once it is over.
      if (hold || drag?.i === s.index || kb?.i === s.index) continue;
      if (Math.abs(s.x - m.x) < 1e-7 && Math.abs(s.y - m.y) < 1e-7) continue;
      m.x = s.x;
      m.y = s.y;
      clearTimeout(m.timer);
      m.sx.setParams('mode');
      m.sy.setParams('mode');
      const since = performance.now() - modeAt;
      const wait = arrayOn && since < 1200 ? 1200 - since : 0;
      const go = () => {
        m.sx.to(m.x);
        m.sy.to(m.y);
      };
      if (wait > 0 && !reduced) m.timer = window.setTimeout(go, wait);
      else go();
    }
  }

  $effect(() => {
    const st = view.stations;
    const cer = ceremony;
    untrack(() => sync(st, !!cer));
  });

  $effect(() => {
    // Re-place on box changes and when markers (re)mount.
    void box;
    for (const e of els) void e;
    void show;
    untrack(placeAll);
  });

  // ---- Drag ---------------------------------------------------------------------------------------
  interface Drag {
    i: number;
    id: number;
    ox: number;
    oy: number;
    sx0: number;
    sy0: number;
    x: number;
    y: number;
    q: number;
    snapped: number;
    catching: boolean;
    moved: boolean;
  }
  let drag: Drag | null = $state(null);

  function nearestSpot(x: number, y: number): number {
    const px = unitPx();
    let best = -1;
    let bestD = 16;
    view.spots.forEach((sp, k) => {
      const d = Math.hypot(sp.x - x, sp.y - y) * px;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    return best;
  }

  function onDown(e: PointerEvent, i: number) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag || game.ui.ceremony || !layer) return;
    e.preventDefault();
    e.stopPropagation();
    const m = mks[i];
    if (!m) return;
    commitKb();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety */
    }
    const p = toPlate(e.clientX, e.clientY);
    m.sx.setParams('snap');
    m.sy.setParams('snap');
    clearTimeout(m.timer);
    drag = {
      i,
      id: e.pointerId,
      ox: m.sx.value - p.x,
      oy: m.sy.value - p.y,
      sx0: e.clientX,
      sy0: e.clientY,
      x: m.sx.value,
      y: m.sy.value,
      q: G.stationQualityAt(game.s, m.sx.value, m.sy.value),
      snapped: -1,
      catching: false,
      moved: false,
    };
  }

  function onMove(e: PointerEvent) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    const m = mks[d.i];
    if (!m) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx0, e.clientY - d.sy0) < 3) return;
    d.moved = true;
    const p = toPlate(e.clientX, e.clientY);
    const raw = clampDisc(p.x + d.ox, p.y + d.oy);
    const k = nearestSpot(raw.x, raw.y);
    let tx = raw.x;
    let ty = raw.y;
    if (k >= 0) {
      const sp = view.spots[k];
      tx = sp.x;
      ty = sp.y;
      if (d.snapped !== k) {
        m.sx.to(tx);
        m.sy.to(ty);
      }
    } else if (d.snapped >= 0 || d.catching) {
      // Leaving a spot: spring back under the finger, then follow it 1:1 again.
      m.sx.to(tx);
      m.sy.to(ty);
      const gap = Math.hypot(m.sx.value - tx, m.sy.value - ty) * unitPx();
      d.catching = gap > 1.5;
    } else {
      m.sx.set(tx);
      m.sy.set(ty);
    }
    d.snapped = k;
    d.x = tx;
    d.y = ty;
    d.q = G.stationQualityAt(game.s, tx, ty);
  }

  function onUp(e: PointerEvent) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    const m = mks[d.i];
    if (!m) return;
    if (e.type === 'pointercancel' || !d.moved) {
      // A tap or a cancelled drag: back where the engine has it.
      m.sx.setParams('snap');
      m.sy.setParams('snap');
      m.sx.to(m.x);
      m.sy.to(m.y);
      return;
    }
    commit(d.i, d.x, d.y);
  }

  function commit(i: number, x: number, y: number) {
    const m = mks[i];
    if (!m) return;
    if (arrayOn) {
      // A hand placement wins over the array (DESIGN 13.3): switch it off, then place.
      game.act((s) => G.setAuto(s, 'array', false), { quiet: true });
      arrayNote.stopped = true;
    }
    const r = game.act((s) => G.placeStation(s, i, x, y));
    const st = game.s.stations[i];
    if (r.ok && st) {
      m.x = st.x;
      m.y = st.y;
      m.sx.to(st.x);
      m.sy.to(st.y);
      game.announce(`Mic ${i + 1} placed. ${signalWord(st.quality)}.`);
    } else {
      m.sx.to(m.x);
      m.sy.to(m.y);
    }
  }

  // ---- Keyboard: arrows nudge, Enter places (or finds the brightest free spot), Escape cancels. --
  let kb: { i: number; x: number; y: number; q: number } | null = $state(null);
  let kbTimer = 0;
  let focused = $state(-1);

  function brightestFree(i: number): { x: number; y: number } | null {
    const others = game.s.stations.filter((_, k) => k !== i);
    const spots = view.spots;
    return spots.find((p) => others.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 0.25)) ?? spots[0] ?? null;
  }

  function commitKb() {
    clearTimeout(kbTimer);
    const k = kb;
    if (!k) return;
    kb = null;
    commit(k.i, k.x, k.y);
  }

  function onKey(e: KeyboardEvent, i: number) {
    const m = mks[i];
    if (!m || game.ui.ceremony) return;
    const step = e.shiftKey ? 0.1 : 0.02;
    let dx = 0;
    let dy = 0;
    switch (e.key) {
      case 'ArrowLeft': dx = -step; break;
      case 'ArrowRight': dx = step; break;
      case 'ArrowUp': dy = -step; break;
      case 'ArrowDown': dy = step; break;
      case 'Enter': {
        e.preventDefault();
        if (kb && kb.i === i) {
          commitKb();
          return;
        }
        const sp = brightestFree(i);
        if (sp) commit(i, sp.x, sp.y);
        return;
      }
      case 'Escape':
        if (kb && kb.i === i) {
          e.preventDefault();
          e.stopPropagation();
          clearTimeout(kbTimer);
          kb = null;
          m.sx.to(m.x);
          m.sy.to(m.y);
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    if (kb && kb.i !== i) commitKb();
    const from = kb ?? { x: m.x, y: m.y };
    const p = clampDisc(from.x + dx, from.y + dy);
    kb = { i, x: p.x, y: p.y, q: G.stationQualityAt(game.s, p.x, p.y) };
    m.sx.setParams('snap');
    m.sy.setParams('snap');
    m.sx.to(p.x);
    m.sy.to(p.y);
    clearTimeout(kbTimer);
    kbTimer = window.setTimeout(commitKb, 900);
  }

  function onFocus(e: FocusEvent, i: number) {
    const el = e.currentTarget as HTMLElement;
    focused = el.matches(':focus-visible') ? i : -1;
  }

  function onBlur(i: number) {
    if (focused === i) focused = -1;
    if (kb?.i === i) commitKb();
  }

  // ---- Spots: while dragging, and for 3 s after a figure leaves a station on a still line. ------
  let spotsUntil = $state(0);
  let spotsTimer = 0;
  const showSpots = $derived(!!drag || !!kb || spotsUntil > 0);

  // ---- Capture rings ------------------------------------------------------------------------------
  let pulse: number[] = $state([]);

  onMount(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    if (layer) ro.observe(layer);
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    // The plate may attach after us, and its backing store settles a frame later.
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 600);
    const off = game.on((e) => {
      if (e.type === 'modeReached' && game.s.movement === 2) {
        modeAt = performance.now();
        if (game.catchingUp) return;
        const anyPoor = game.s.stations.some((s) => s.quality < 0.5);
        if (anyPoor && !(game.s.upgrades.includes('array') && game.s.auto.array !== false)) {
          clearTimeout(spotsTimer);
          spotsUntil = performance.now() + 3000;
          spotsTimer = window.setTimeout(() => (spotsUntil = 0), 3000);
        }
      }
      if (e.type === 'stationCapture' && !game.catchingUp && game.s.movement === 2) {
        const next = pulse.slice();
        next[e.station] = (next[e.station] ?? 0) + 1;
        pulse = next;
      }
    });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(spotsTimer);
      clearTimeout(kbTimer);
      off();
      for (const m of mks) {
        if (!m) continue;
        clearTimeout(m.timer);
        m.sx.stop();
        m.sy.stop();
      }
    };
  });

  $effect(() => {
    // The plate arrived (or changed): measure again.
    void game.plate;
    untrack(measure);
  });

  const reading = $derived.by(() => {
    if (drag) return { i: drag.i, q: drag.q };
    if (kb) return { i: kb.i, q: kb.q };
    if (focused >= 0) {
      const s = view.stations[focused];
      if (s) return { i: focused, q: s.quality };
    }
    return null;
  });

  /** The reading flips to the marker's left near the right rim. */
  function flip(i: number): boolean {
    const m = mks[i];
    const x = drag?.i === i ? drag.x : kb?.i === i ? kb.x : (m?.x ?? 0);
    const y = drag?.i === i ? drag.y : kb?.i === i ? kb.y : (m?.y ?? 0);
    return shownAt(x, y)[0] > 0.3;
  }
</script>

<div class="layer" bind:this={layer}>
  {#if show}
    <div class="inner" class:is-reduced={reduced} class:is-array={arrayOn} transition:fade={{ duration: reduced ? 0 : 600 }}>
      {#if showSpots}
        <div class="spots" transition:fade={{ duration: reduced ? 0 : 200 }}>
          {#each view.spots as sp, k (k)}
            {@const g = shownAt(sp.x, sp.y)}
            <i class="spot" style:left={leftPct(g[0])} style:top={topPct(g[1])}></i>
          {/each}
        </div>
      {/if}
      {#each view.stations as st (st.index)}
        {@const i = st.index}
        {@const q = drag?.i === i ? drag.q : kb?.i === i ? kb.q : st.quality}
        {@const poor = q < 0.5}
        {@const big = drag?.i === i || link.hot === i}
        <button
          type="button"
          class="mk"
          data-avoid
          class:is-poor={poor}
          class:is-big={big}
          class:is-lifted={drag?.i === i}
          bind:this={els[i]}
          aria-label="Mic {i + 1}, {signalWord(q).toLowerCase()}, recording {SOUNDS[st.target].name.toLowerCase()}"
          aria-describedby="nd-station-help"
          onpointerdown={(e) => onDown(e, i)}
          onpointermove={onMove}
          onpointerup={onUp}
          onpointercancel={onUp}
          onlostpointercapture={onUp}
          onpointerenter={() => (link.hot = i)}
          onpointerleave={() => {
            if (link.hot === i) link.hot = -1;
          }}
          onkeydown={(e) => onKey(e, i)}
          onfocus={(e) => onFocus(e, i)}
          onblur={() => onBlur(i)}
          oncontextmenu={(e) => e.preventDefault()}
        >
          {#key pulse[i] ?? 0}
            {#if (pulse[i] ?? 0) > 0 && !reduced}<span class="pulse" aria-hidden="true"></span>{/if}
          {/key}
          <svg class="ring" viewBox="0 0 52 52" aria-hidden="true">
            <circle class="trk" cx="26" cy="26" r="23" />
            {#if st.progress > 0.004}
              <circle class="arc" cx="26" cy="26" r="23" pathLength="100" stroke-dasharray="{(st.progress * 100).toFixed(2)} 100" transform="rotate(-90 26 26)" />
            {/if}
          </svg>
          <span class="face" aria-hidden="true"><Icon name="mic" size={22} stroke={2.4} /></span>
          <span class="n num" aria-hidden="true">{i + 1}</span>
          {#if reading?.i === i}
            <span class="read" class:is-flip={flip(i)} class:is-poor={poor} aria-hidden="true">{signalWord(q)}</span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
  <p id="nd-station-help" class="sr">
    Drag the mic, or use the arrow keys, onto a bright part of the pattern. Enter moves it to the best free spot.
  </p>
</div>

<style>
  .layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .inner {
    position: absolute;
    inset: 0;
  }
  .spots {
    position: absolute;
    inset: 0;
  }
  .spot {
    position: absolute;
    width: 46px;
    height: 46px;
    margin: -23px 0 0 -23px;
    border-radius: 50%;
    border: 1.5px dashed rgb(155 231 217 / 0.9);
    background: radial-gradient(closest-side, rgb(95 201 185 / 0.35), rgb(95 201 185 / 0));
  }

  .mk {
    position: absolute;
    width: 56px;
    height: 56px;
    margin: -28px 0 0 -28px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    pointer-events: auto;
    cursor: grab;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    transition: transform 220ms cubic-bezier(0.3, 1.5, 0.5, 1);
  }
  .mk.is-big {
    transform: scale(1.12);
  }
  .is-array .mk {
    cursor: default;
  }
  .mk.is-lifted {
    cursor: grabbing;
    z-index: 2;
    transform: scale(1.2);
  }
  .is-reduced .mk {
    transition: none;
  }
  /* On a phone the globe is small: the mics look smaller, the touch area stays 56 px. */
  :global(.is-phone) .ring,
  :global(.is-phone) .face {
    transform: scale(0.72);
  }
  :global(.is-phone) .n {
    right: 3px;
    top: 3px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    font-size: 11px;
  }
  .mk:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
    z-index: 1;
  }
  .ring {
    position: absolute;
    inset: 0;
    width: 56px;
    height: 56px;
  }
  .trk {
    fill: rgb(10 18 26 / 0.86);
    stroke: rgb(255 255 255 / 0.16);
    stroke-width: 3;
  }
  .arc {
    fill: none;
    stroke: #7fd8ca;
    stroke-width: 4;
    stroke-linecap: round;
  }
  .face {
    position: absolute;
    inset: 9px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: rgb(10 18 26 / 0.9);
    color: #9be7d9;
    box-shadow: inset 0 0 0 1.5px #5fc9b9, 0 0 14px rgb(95 201 185 / 0.35);
  }
  .is-poor .face {
    background: rgb(40 48 60 / 0.9);
  }
  .mk.is-lifted .ring {
    filter: drop-shadow(0 6px 8px rgb(0 0 0 / 0.35));
  }
  .n {
    position: absolute;
    right: -4px;
    top: -4px;
    display: grid;
    place-items: center;
    min-width: 22px;
    height: 22px;
    padding: 0 5px;
    border-radius: 11px;
    background: rgb(12 17 28 / 0.86);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    pointer-events: none;
  }
  .read {
    position: absolute;
    left: calc(100% + 6px);
    top: 50%;
    transform: translateY(-50%);
    padding: 6px 10px;
    border-radius: var(--r-pill);
    background: #5fc9b9;
    color: #04161a;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 600;
    pointer-events: none;
    box-shadow: 0 4px 10px rgb(0 0 0 / 0.2);
  }
  .read.is-flip {
    left: auto;
    right: calc(100% + 6px);
  }
  .read.is-poor {
    background: rgb(40 48 60 / 0.9);
  }

  /* A recording: a ring goes out from the mic and is gone. */
  .pulse {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 56px;
    height: 56px;
    margin: -28px 0 0 -28px;
    border-radius: 50%;
    border: 2px solid #5fc9b9;
    pointer-events: none;
    opacity: 0;
    animation: nd-pulse 700ms cubic-bezier(0.15, 0.7, 0.3, 1) forwards;
  }
  @keyframes nd-pulse {
    from { transform: scale(0.8); opacity: 1; }
    to { transform: scale(2); opacity: 0; }
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    margin: 0;
  }
</style>
