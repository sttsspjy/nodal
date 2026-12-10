<script lang="ts">
  // The overtone ladder (DESIGN.md 5.10, 13.1). The spine is the harmonic series, h2 at the
  // bottom climbing upward; "hands" and "craft" hang off each rung as one horizontal band. A pitch
  // axis on the left places each harmonic at log2(n), so the ticks crowd toward the top exactly as
  // the series does, and a thin curve joins each tick to its band. Buying is two deliberate steps:
  // point at a node (it goes into the inspector), then press the inspector's button.
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import * as G from '../../../game';
  import type { AutoKey, UpgradeView } from '../../../game';
  import { game } from '../../game.svelte';
  import Loops from './Loops.svelte';
  import Switch from '../shared/Switch.svelte';
  import RollNumber from '../shared/RollNumber.svelte';
  import {
    buildLadder, kindOf, lockedLine, requirementLine, costText, pickSelection, AUTO_DOING,
    type Band, type LadderNode,
  } from './ladder';
  import { countText, engineCopy } from '../shared/format';
  import { prefersReducedMotion } from '../shared/spring';

  const reduced = $derived(prefersReducedMotion(game.ui.reducedMotion));

  // Re-derive the tree only when it can have changed (a purchase, an overtone gained, a switch),
  // not on every frame's bump.
  const sig = $derived.by(() => {
    game.v;
    const s = game.s;
    let a = '';
    for (const k of G.AUTO_KEYS) a += s.auto[k] ? '1' : '0';
    return `${s.upgrades.length}|${Math.floor(s.overtones)}|${s.movement}|${s.ended ? 1 : 0}|${a}`;
  });
  const view = $derived.by(() => { void sig; return G.upgradesView(game.s); });
  const byId = $derived(Object.fromEntries(view.map((u) => [u.id, u])) as Record<string, UpgradeView>);
  const ladder = $derived(buildLadder(view));
  const overtones = $derived.by(() => { game.v; return Math.floor(game.s.overtones); });
  const gain = $derived.by(() => { game.v; return G.ringOutGain(game.s); });
  const earned = $derived.by(() => { game.v; return game.s.overtonesEarned > 0 || game.s.stats.ringOuts > 0; });
  const autos = $derived.by(() => { void sig; return { ...game.s.auto }; });
  const place = $derived.by(() => { game.v; return game.s.movement === 1 ? 'the workshop' : game.s.movement === 2 ? 'the Earth' : 'the sky'; });

  // ---- selection -------------------------------------------------------------------------
  let selected = $state('');
  let preview = $state<string | null>(null);
  let focusId = $state('');
  const shownId = $derived(preview && byId[preview] ? preview : selected);
  const shown = $derived<UpgradeView | null>(byId[shownId] ?? null);
  const shownAuto = $derived.by((): AutoKey | null => {
    if (!shown) return null;
    for (const e of shown.effects) if (e.kind === 'auto') return e.key;
    return null;
  });

  $effect(() => {
    const ok = byId[selected] && byId[selected].status !== 'hidden';
    if (!ok) untrack(() => {
      selected = pickSelection(view, ladder);
      if (!focusId) focusId = selected;
    });
  });

  function select(id: string): void {
    selected = id;
    preview = null;
    focusId = id;
  }

  // ---- collapse finished bands (800 ms after the purchase that finished them) -----------
  let collapsed = $state(new Set<number>());
  const pending = new Set<number>();
  $effect(() => {
    const done = ladder.bands.filter((b) => b.done).map((b) => b.n);
    const open = ladder.bands.filter((b) => !b.done).map((b) => b.n);
    untrack(() => {
      let next: Set<number> | null = null;
      for (const n of done) if (!collapsed.has(n) && !pending.has(n)) (next ??= new Set(collapsed)).add(n);
      for (const n of open) if (collapsed.has(n)) (next ??= new Set(collapsed)).delete(n);
      if (next) { collapsed = next; followLayout(); }
    });
  });

  // ---- buying ----------------------------------------------------------------------------
  let grow = $state<Record<string, number>>({});
  let litLeaf = $state(new Set<string>());
  let announce = $state('');
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (fn: () => void, ms: number) => { timers.push(setTimeout(fn, ms)); };
  onDestroy(() => timers.forEach(clearTimeout));

  let inspectorEl: HTMLDivElement | undefined = $state();

  function buy(id: string): void {
    const u = byId[id];
    if (!u) return;
    const band = ladder.bands.find((b) => b.nodes.some((x) => x?.u.id === id));
    const completes = !!band && band.nodes.every((x) => !x || x.u.id === id || x.u.status === 'owned');
    if (band && completes) pending.add(band.n);
    const r = game.act((s) => G.buyUpgrade(s, id));
    if (!r.ok) {
      if (band) pending.delete(band.n);
      announce = r.message;
      return;
    }
    // The cue lives here because this panel owns the moment (5.10): the harmonic itself rings,
    // transposed to its place in the series (branches ring their rung's harmonic, softer).
    game.audio?.note(u.harmonic, { kind: 'bell', velocity: u.branch === 0 ? 0.9 : 0.6 });
    grow[id] = (grow[id] ?? 0) + 1;
    if (u.branch !== 0) {
      litLeaf = new Set(litLeaf).add(id);
      later(() => { const s = new Set(litLeaf); s.delete(id); litLeaf = s; }, 1400);
    }
    announce = `${u.name} is yours. ${costText(Math.floor(game.s.overtones))} left.`;
    if (band && completes) later(() => { pending.delete(band.n); collapsed = new Set(collapsed).add(band.n); followLayout(); }, 800);
    const hadFocus = !!inspectorEl?.contains(document.activeElement);
    later(async () => {
      const v = G.upgradesView(game.s);
      select(pickSelection(v, buildLadder(v)));
      if (hadFocus) {
        await tick();
        const btn = inspectorEl?.querySelector<HTMLElement>('button');
        (btn ?? rungsEl?.querySelector<HTMLElement>(`[data-pick="${selected}"]`))?.focus();
      }
    }, 600);
  }

  function setAuto(key: AutoKey, on: boolean): void {
    game.act((s) => G.setAuto(s, key, on));
  }

  // ---- layout measurement: selection fill, arm chain, pitch axis ------------------------
  let scrollEl: HTMLDivElement | undefined = $state();
  let rungsEl: HTMLDivElement | undefined = $state();
  let fill = $state({ x: 0, y: 0, w: 0, h: 0, on: false });
  let fillReady = $state(false);
  let chains = $state<{ x: number; y1: number; y2: number; owned: boolean }[]>([]);
  let boxes = $state<{ n: number; mid: number }[]>([]);
  let height = $state(0);

  function measure(): void {
    const root = rungsEl;
    if (!root) return;
    const base = root.getBoundingClientRect();
    const box = (el: Element) => el.getBoundingClientRect();
    const el = shownId ? root.querySelector(`[data-node="${shownId}"]`) : null;
    if (el) {
      const r = box(el);
      fill = { x: r.left - base.left - 7, y: r.top - base.top - 3, w: r.width + 14, h: r.height + 6, on: true };
    } else fill = { ...fill, on: false };
    const arms = ['arm1', 'arm2', 'arm3'].map((id) => root.querySelector(`[data-node="${id}"]`));
    const out: typeof chains = [];
    for (let i = 0; i < 2; i++) {
      const lo = arms[i];
      const hi = arms[i + 1];
      if (!lo || !hi) continue;
      // a bracket in the gutter left of the hands column, from one arm's name to the next
      const nl = lo.querySelector('.nm') ?? lo;
      const nh = hi.querySelector('.nm') ?? hi;
      const rl = box(nl);
      const rh = box(nh);
      out.push({ x: rl.left - base.left - 7, y1: rh.top - base.top + rh.height / 2, y2: rl.top - base.top + rl.height / 2, owned: byId[`arm${i + 2}`]?.status === 'owned' });
    }
    chains = out;
    boxes = ladder.bands.map((b) => {
      const sp = root.querySelector(`[data-node="${b.nodes[0]?.u.id}"]`);
      const r = sp ? box(sp) : null;
      return { n: b.n, mid: r ? r.top - base.top + r.height / 2 : 0 };
    });
    height = root.scrollHeight;
    if (!fillReady) requestAnimationFrame(() => (fillReady = true));
  }

  /** Re-measure every frame while a band collapses, so the fill, chain and axis follow it. */
  let followRaf = 0;
  function followLayout(ms = 750): void {
    cancelAnimationFrame(followRaf);
    const end = performance.now() + ms;
    const step = () => {
      measure();
      if (performance.now() < end) followRaf = requestAnimationFrame(step);
    };
    followRaf = requestAnimationFrame(step);
  }
  onDestroy(() => cancelAnimationFrame(followRaf));

  $effect(() => {
    void shownId;
    void ladder;
    tick().then(measure);
  });

  onMount(() => {
    if (!rungsEl) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(rungsEl);
    // Open at the frontier: the lowest band with something left, a third of the way up.
    tick().then(() => {
      measure();
      const sc = scrollEl;
      if (!sc || sc.scrollHeight <= sc.clientHeight + 1 || ladder.frontier === null) return;
      const b = rungsEl?.querySelector<HTMLElement>(`[data-band-n="${ladder.frontier}"]`);
      if (!b) return;
      sc.scrollTop = Math.max(0, b.offsetTop + b.offsetHeight / 2 - sc.clientHeight * (2 / 3));
    });
    if (game.s.unseen.includes('feature:overtones')) {
      game.act((s) => { G.markSeen(s, 'feature:overtones'); return { ok: true as const }; }, { quiet: true });
    }
    return () => ro.disconnect();
  });

  const axis = $derived.by(() => {
    if (!boxes.length || boxes.length !== ladder.bands.length) return [];
    const ns = ladder.bands.map((b) => b.n);
    const lo = Math.log2(Math.min(...ns));
    const hi = Math.log2(Math.max(...ns));
    const span = hi - lo || 1;
    const y0 = (boxes[0]?.mid ?? 0) - 6;
    const y1 = (boxes[boxes.length - 1]?.mid ?? 0) + 6;
    return ladder.bands.map((b, i) => {
      const ty = y0 + (1 - (Math.log2(b.n) - lo) / span) * (y1 - y0);
      const by = boxes[i].mid;
      const s = b.nodes[0]!.u;
      const cls = s.status === 'owned' ? 'owned' : s.affordable ? 'afford' : '';
      return { n: b.n, ty, by, cls };
    });
  });
  const axisTop = $derived(axis.length ? Math.min(axis[0].ty, axis[0].by) - 4 : 0);
  const axisBottom = $derived(axis.length ? Math.max(axis[axis.length - 1].ty, axis[axis.length - 1].by) + 4 : 0);

  // ---- keyboard: the ladder is a grid ---------------------------------------------------
  function nodeAt(bi: number, col: number): LadderNode | null {
    return ladder.bands[bi]?.nodes[col] ?? null;
  }
  function focusNode(id: string): void {
    focusId = id;
    rungsEl?.querySelector<HTMLElement>(`[data-pick="${id}"]`)?.focus();
  }
  function onGridKey(e: KeyboardEvent): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
    if (!btn) return;
    const id = btn.dataset.pick!;
    const bi = Number(btn.dataset.band);
    const col = Number(btn.dataset.col);
    const nearestIn = (b: number, c: number): LadderNode | null => {
      for (const d of [0, -1, 1, -2, 2]) { const x = nodeAt(b, c + d); if (x) return x; }
      return null;
    };
    let target: LadderNode | null = null;
    switch (e.key) {
      case 'ArrowUp': for (let b = bi - 1; b >= 0 && !target; b--) target = nearestIn(b, col); break;
      case 'ArrowDown': for (let b = bi + 1; b < ladder.bands.length && !target; b++) target = nearestIn(b, col); break;
      case 'ArrowLeft': for (let c = col - 1; c >= 0 && !target; c--) target = nodeAt(bi, c); break;
      case 'ArrowRight': for (let c = col + 1; c <= 2 && !target; c++) target = nodeAt(bi, c); break;
      case 'Home': target = nearestIn(0, col); break;
      case 'End': target = nearestIn(ladder.bands.length - 1, col); break;
      case 'Enter':
        e.preventDefault();
        select(id);
        tick().then(() => inspectorEl?.querySelector<HTMLElement>('button')?.focus());
        return;
      case ' ': {
        e.preventDefault();
        const u = byId[id];
        const key = u ? (u.effects.find((x) => x.kind === 'auto') as { key: AutoKey } | undefined)?.key : undefined;
        if (u && u.status === 'owned' && key) setAuto(key, !autos[key]);
        else select(id);
        return;
      }
      default: return;
    }
    e.preventDefault();
    if (target) focusNode(target.u.id);
  }

  // ---- text helpers -----------------------------------------------------------------------
  function stateText(x: LadderNode): string {
    const u = x.u;
    if (u.status === 'owned') return x.auto ? (autos[x.auto] ? 'On' : 'Off') : 'Yours';
    if (u.status === 'locked') return lockedLine(u, byId);
    return costText(u.cost);
  }
  function stateClass(x: LadderNode): string {
    const u = x.u;
    if (u.status === 'owned') return 'owned';
    if (u.status === 'locked') return 'locked';
    return u.affordable ? 'afford' : 'short';
  }
  function spokenNode(x: LadderNode): string {
    return `${x.u.name}, ${kindOf(x.u).toLowerCase()}. ${stateText(x)}.`;
  }
  /** Engine copy with fractions set as real fractions. */
  function pieces(text: string): { t: string; frac: boolean }[] {
    return engineCopy(text).split(/(\d+\/\d+)/).filter(Boolean).map((t) => ({ t, frac: /^\d+\/\d+$/.test(t) }));
  }
  function leafNames(b: Band): string {
    return [b.nodes[1], b.nodes[2]].filter(Boolean).map((x) => x!.u.name).join(', ');
  }
</script>

<div class="overtones" class:rm={reduced}>
  <header class="head">
    <div class="h-top">
      <p class="count"><RollNumber value={overtones} {reduced} /> {overtones === 1 ? 'overtone' : 'overtones'}</p>
      {#if gain >= 1}
        <p class="gain"><span class="nd-num">+{countText(gain)}</span> if you let it ring out</p>
      {/if}
    </div>
    <p class="sub">
      {#if earned}Each harmonic is yours for good.{:else if gain >= 1}Overtones come from letting {place} ring out.{:else}Overtones come from letting {place} ring out. The first one is a while away.{/if}
    </p>
    <div class="cols" aria-hidden="true"><span class="ch hands">Hands</span><span class="ch craft">Craft</span></div>
  </header>

  <div class="scroll" bind:this={scrollEl}>
    {#each ladder.hidden as line (line)}<p class="hidden-line">{line}</p>{/each}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="rungs" bind:this={rungsEl} role="group" aria-label="The harmonic tree" onkeydown={onGridKey}
         onpointerleave={() => (preview = null)}>
      <span class="fill" class:on={fill.on} class:ready={fillReady}
            style="transform: translate({fill.x}px, {fill.y}px); width: {fill.w}px; height: {fill.h}px" aria-hidden="true"></span>
      {#each chains as c, i (i)}
        <span class="chain" class:owned={c.owned} style="left: {c.x}px; top: {c.y1}px; height: {Math.max(0, c.y2 - c.y1)}px" aria-hidden="true"></span>
      {/each}
      {#if axis.length}
        <svg class="axis" width="34" height={height} aria-hidden="true">
          <line class="spine" x1="8" x2="8" y1={axisTop} y2={axisBottom} />
          {#each axis as a (a.n)}
            <line class="tk {a.cls}" x1="4" x2="12" y1={a.ty} y2={a.ty} />
            <path class="cn {a.cls}" d="M12 {a.ty} C 21 {a.ty}, 21 {a.by}, 32 {a.by}" />
          {/each}
        </svg>
      {/if}
      {#each ladder.bands as b, bi (b.n)}
        {@const spine = b.nodes[0]!}
        <div class="band" class:collapsed={collapsed.has(b.n)} data-band-n={b.n}>
          <span class="n nd-num" aria-hidden="true">{b.n}</span>
          <span class="lp {stateClass(spine)}"><Loops n={b.n} grow={grow[spine.u.id] ?? 0} {reduced} /></span>
          {#each b.nodes as x, col (col)}
            {#if x}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="node c{col} {stateClass(x)}" class:lit={litLeaf.has(x.u.id)} class:sel={shownId === x.u.id} data-node={x.u.id}
                   onpointerenter={(e) => { if (e.pointerType === 'mouse') preview = x.u.id; }}>
                <button type="button" class="pick" data-pick={x.u.id} data-band={bi} data-col={col}
                        tabindex={focusId === x.u.id || (!focusId && selected === x.u.id) ? 0 : -1}
                        aria-label={spokenNode(x)} aria-current={selected === x.u.id ? 'true' : undefined}
                        onclick={() => select(x.u.id)} onfocus={() => (focusId = x.u.id)}>
                  <span class="nm">{x.u.name}</span>
                  {#if col === 0 && collapsed.has(b.n) && leafNames(b)}<span class="also">{leafNames(b)}</span>{/if}
                  {#if !(x.auto && x.u.status === 'owned')}<span class="st">{stateText(x)}</span>{/if}
                </button>
                {#if x.auto && x.u.status === 'owned'}
                  <span class="st sw-line">
                    <Switch checked={!!autos[x.auto]} label={autos[x.auto] ? 'On' : 'Off'} tabindex={-1}
                            ariaLabel="{x.u.name}: {AUTO_DOING[x.auto].toLowerCase()}" onchange={(on) => setAuto(x.auto!, on)} />
                  </span>
                {/if}
              </div>
            {:else}
              <span class="empty c{col}" aria-hidden="true"></span>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
  </div>

  {#if shown}
    <div class="inspector" bind:this={inspectorEl} aria-live="off">
      <div class="i-main">
        <div class="i-head">
          <h4 class="i-name">{shown.name}</h4>
          <span class="i-kind">{kindOf(shown)}</span>
        </div>
        <p class="i-text">{#each pieces(shown.text) as p, i (i)}{#if p.frac}<span class="nd-frac">{p.t}</span>{:else}{p.t}{/if}{/each}</p>
        {#if requirementLine(shown, byId)}<p class="i-req" class:met={shown.status !== 'locked'}>{requirementLine(shown, byId)}</p>{/if}
      </div>
      <div class="i-act">
        {#if shown.status === 'owned'}
          {#if shownAuto}
            <Switch size="full" checked={!!autos[shownAuto]} label={AUTO_DOING[shownAuto]} onchange={(on) => setAuto(shownAuto!, on)} />
          {:else}
            <span class="yours">Yours</span>
          {/if}
        {:else if shown.status === 'available' && shown.affordable}
          <button type="button" class="buy" onclick={() => buy(shown!.id)}>
            Buy for <span class="nd-num">{countText(shown.cost)}</span><span class="unit">&nbsp;{shown.cost === 1 ? 'overtone' : 'overtones'}</span>
          </button>
        {:else if shown.status === 'available'}
          <span class="short-by"><span class="nd-num">{countText(shown.cost - overtones)}</span> more{' '}<span class="unit">{shown.cost - overtones === 1 ? 'overtone' : 'overtones'}</span></span>
        {/if}
      </div>
    </div>
  {/if}
  <p class="sr" aria-live="polite">{announce}</p>
</div>

<style>
  .overtones {
    --cols: 28px 14px 44px minmax(0, 1.25fr) minmax(0, 1fr) minmax(0, 1fr);
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    height: 100%;
    min-height: 0;
  }
  p, h4 { margin: 0; }

  /* ---- header ---- */
  .head {
    flex: none;
    position: sticky;
    top: var(--nd-sticky-top, 0px);
    z-index: 3;
    padding-top: 26px;
    background: var(--c-bg);
  }
  .h-top { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
  .count {
    font-size: var(--t-head);
    font-weight: var(--w-medium);
    color: var(--c-overtone);
    line-height: 1.1;
    white-space: nowrap;
  }
  .gain { font-size: var(--t-small); color: var(--c-text-muted); letter-spacing: var(--track-small); white-space: nowrap; }
  .gain .nd-num { color: var(--c-overtone); font-weight: var(--w-medium); }
  .sub { margin-top: 5px; font-size: var(--t-small); color: var(--c-text-muted); letter-spacing: var(--track-small); }
  .cols { display: grid; grid-template-columns: var(--cols); column-gap: 8px; margin-top: 12px; height: 16px; }
  .ch { font-size: 12px; color: var(--c-text-muted); letter-spacing: var(--track-small); line-height: 16px; }
  .hands { grid-column: 5; }
  .craft { grid-column: 6; }

  /* ---- the scroll window ---- */
  .scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--c-rule) transparent;
    -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 16px, #000 calc(100% - 16px), transparent 100%);
    mask-image: linear-gradient(to bottom, transparent 0, #000 16px, #000 calc(100% - 16px), transparent 100%);
  }
  .hidden-line {
    padding: 14px 0 0 102px;
    font-size: 12.5px;
    color: var(--c-locked);
    letter-spacing: var(--track-small);
  }
  .hidden-line + .hidden-line { padding-top: 2px; }
  .rungs { position: relative; padding: 10px 0 14px; }

  .fill {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 0;
    border-radius: var(--r-row);
    background: var(--lamp-glow);
    opacity: 0;
    pointer-events: none;
  }
  .fill.on { opacity: 1; }
  .fill.ready {
    transition: transform var(--dur-pill) var(--ease-pill), width var(--dur-pill) var(--ease-pill),
      height var(--dur-pill) var(--ease-pill), opacity 160ms linear;
  }
  .rm .fill.ready { transition: opacity 120ms linear; }
  .chain {
    position: absolute;
    width: 4px;
    z-index: 0;
    border: 1px solid var(--c-rule);
    border-right: 0;
    border-radius: 2px 0 0 2px;
  }
  .chain.owned { border-color: rgb(from var(--sand) r g b / 0.4); }

  .axis { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
  .axis .spine { stroke: var(--c-rule); stroke-width: 1; }
  .axis .tk { stroke: var(--c-locked); stroke-width: 1; }
  .axis .tk.owned { stroke: var(--sand); }
  .axis .tk.afford { stroke: var(--bronze); }
  .axis .cn { fill: none; stroke: var(--c-rule); stroke-width: 1; opacity: 0.8; }
  .axis .cn.owned { stroke: rgb(from var(--sand) r g b / 0.45); }
  .axis .cn.afford { stroke: rgb(from var(--bronze) r g b / 0.6); }

  /* ---- bands ---- */
  .band {
    position: relative;
    display: grid;
    grid-template-columns: var(--cols);
    column-gap: 8px;
    align-items: center;
    height: 52px;
    transition: height var(--dur-close) var(--ease-close);
  }
  .rm .band { transition: none; }
  .band.collapsed { height: 32px; }
  .n { grid-column: 2; font-size: 12px; color: var(--c-text-muted); text-align: right; }
  .lp { grid-column: 3; color: var(--c-locked); display: flex; }
  .lp.owned { color: var(--sand); }
  .lp.afford { color: var(--bronze); }
  .node { position: relative; z-index: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
  .node.c0 { grid-column: 4; }
  .node.c1, .empty.c1 { grid-column: 5; }
  .node.c2, .empty.c2 { grid-column: 6; }
  .pick {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    margin: 0;
    padding: 3px 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    border-radius: 4px;
    -webkit-tap-highlight-color: transparent;
  }
  .pick:focus-visible { outline: 2px solid var(--c-focus); outline-offset: 3px; }
  .nm {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 14px;
    line-height: 1.2;
    color: var(--c-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 1200ms linear;
  }
  .nm { font-size: 13.5px; }
  .c0 .nm { font-size: 15px; }
  .st {
    font-size: 12.5px;
    line-height: 1.25;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sw-line { display: flex; margin-top: 0; }
  .sw-line :global(.sw) { min-height: 20px; font-size: 12.5px; }
  .afford .st { color: var(--c-overtone); }
  .locked .nm, .locked .st { color: var(--c-locked); }
  .lit .nm { color: var(--c-new); transition: none; }
  .also { display: none; }
  @media (hover: hover) {
    .node:not(.sel) .pick:hover .nm { color: var(--lamp); }
  }

  .collapsed .st:not(.sw-line) { display: none; }
  .collapsed .pick { padding: 0; }
  .collapsed .nm { font-size: 13px; }
  .collapsed .c0 .nm { font-size: 14px; }
  .collapsed .node:not(.c0) { flex-direction: row; align-items: center; justify-content: flex-start; gap: 8px; }
  .collapsed .sw-line :global(.lab) { display: none; }

  /* ---- inspector ---- */
  .inspector {
    flex: none;
    position: sticky;
    bottom: var(--nd-sticky-bottom, 0px);
    z-index: 3;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 22px;
    align-items: center;
    min-height: 112px;
    padding: 14px 0 10px;
    background: var(--c-bg);
    box-shadow: 0 -1px 0 var(--c-rule);
  }
  .i-head { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
  .i-name { font-family: var(--font-serif); font-weight: var(--w-serif); font-size: var(--t-name); line-height: 1.2; }
  .i-kind { font-size: 13px; color: var(--c-text-muted); letter-spacing: var(--track-small); white-space: nowrap; }
  .i-text {
    margin-top: 4px;
    font-size: var(--t-small);
    line-height: var(--lh-sans);
    color: var(--c-text);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    max-width: 46ch;
  }
  .i-text .nd-frac { font-size: 1.08em; }
  .i-req { margin-top: 4px; font-size: 13px; color: var(--c-text-muted); letter-spacing: var(--track-small); }
  .i-act { display: flex; align-items: center; justify-content: flex-end; min-width: 0; }
  .buy {
    height: 44px;
    padding: 0 18px;
    margin: 0;
    border: 0;
    border-radius: var(--r-control);
    background: var(--bronze);
    color: #1d140a;
    font: inherit;
    font-size: 15px;
    font-weight: var(--w-medium);
    white-space: nowrap;
    cursor: pointer;
    transition: transform var(--dur-press) var(--ease-press), filter 160ms linear;
  }
  .buy:hover { filter: brightness(1.06); }
  .buy:active { transform: scale(0.97); }
  .rm .buy:active { transform: none; }
  .yours, .short-by { font-size: var(--t-small); color: var(--c-text-muted); letter-spacing: var(--track-small); white-space: nowrap; }

  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  /* ---- phone: each band is a short stack ---- */
  @media (max-width: 640px) {
    .overtones { height: auto; }
    .head { padding-top: 20px; }
    .cols { display: none; }
    .scroll { overflow: visible; -webkit-mask-image: none; mask-image: none; }
    .hidden-line { padding-left: 0; }
    .axis, .chain { display: none; }
    .band {
      grid-template-columns: 16px 44px minmax(0, 1fr);
      grid-auto-rows: auto;
      column-gap: 10px;
      height: auto;
      transition: none;
    }
    .band.collapsed { height: auto; }
    .n { grid-column: 1; grid-row: 1; }
    .lp { grid-column: 2; grid-row: 1; }
    .node.c0 { grid-column: 3; grid-row: 1; min-height: 44px; }
    .node.c1, .node.c2 { grid-column: 3; min-height: 40px; padding-left: 0; flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; }
    .empty { display: none; }
    .pick { flex-direction: row; align-items: baseline; justify-content: space-between; gap: 12px; width: 100%; padding: 8px 0; }
    .node.c1 .pick, .node.c2 .pick { flex: 1; }
    .node:has(.sw-line) .pick { flex: 1; }
    .st { flex: none; }
    .collapsed .node:not(.c0) { display: none; }
    .collapsed .node.c0 { min-height: 32px; }
    .collapsed .pick { padding: 4px 0; justify-content: flex-start; }
    .also { display: block; flex: 1; min-width: 0; font-size: 12.5px; color: var(--c-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: var(--track-small); }
    .inspector {
      bottom: var(--nd-sticky-bottom, calc(64px + env(safe-area-inset-bottom)));
      min-height: 96px;
      column-gap: 14px;
      padding: 12px 0 10px;
    }
    /* the ladder already shows the harmonic number, and a met requirement goes without saying */
    .i-kind, .i-req.met { display: none; }
    .i-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .i-text { font-size: 13px; }
    .buy { height: 44px; padding: 0 14px; font-size: 14px; }
    .buy .unit, .short-by .unit { display: none; }
  }
</style>
