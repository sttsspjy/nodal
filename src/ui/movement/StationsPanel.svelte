<script lang="ts">
  // The Stations tab, Movement II (DESIGN 13.3): where the sensors sit, what each is listening
  // for, and what the Earth has said so far.
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { roll } from '../motion/actions';
  import { waitText } from '../format';
  import Switch from '../panels/shared/Switch.svelte';
  import Ring from './Ring.svelte';
  import TargetMenu from './TargetMenu.svelte';
  import { link, arrayNote, rememberCaptures, lastCaptureDetail } from './shared.svelte';
  import {
    pct, VOICE_NOUN, PHENOMENON_OBJECT, LISTENING_FOR, heardTimes, ordinal, countWord, multPlain, upgradeMult,
  } from './copy';

  rememberCaptures();

  const view = $derived.by(() => {
    game.v;
    return G.stationsView(game.s);
  });
  const arrayOwned = $derived.by(() => {
    game.v;
    return game.s.upgrades.includes('array');
  });
  const arrayOn = $derived.by(() => {
    game.v;
    return arrayOwned && game.s.auto.array !== false;
  });
  const speed = $derived.by(() => {
    game.v;
    return upgradeMult(game.s, 'stationSpeed');
  });
  const recMult = $derived.by(() => {
    game.v;
    return upgradeMult(game.s, 'recordingMult');
  });
  // A string, not a Set: the version bumps every frame, and a string that has not changed does not
  // wake what depends on it (a new Set each frame kept re-arming the 2 s "seen" timer, review m1).
  const unseenKey = $derived.by(() => {
    game.v;
    return game.s.unseen.join('\n');
  });
  const unseen = $derived(new Set(unseenKey ? unseenKey.split('\n') : []));
  const freshKey = $derived(
    unseenKey
      .split('\n')
      .filter((k) => k.startsWith('phenomenon:'))
      .join('\n'),
  );

  const next = $derived.by(() => {
    const n = view.stations.length;
    if (n >= 4) return 'Four stations, all the Earth allows.';
    if (view.nextStationAt !== null) return `The ${ordinal(n + 1)} station arrives at ${view.nextStationAt.toLocaleString('en-US')} recordings.`;
    if (!game.s.upgrades.includes('station3')) return `A ${ordinal(n + 1)} station hangs from the eighth harmonic.`;
    return '';
  });

  const available = $derived(view.phenomena.filter((p) => p.available));

  function moveToBrightest(i: number) {
    const others = game.s.stations.filter((_, k) => k !== i);
    const sp = view.spots.find((p) => others.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 0.25)) ?? view.spots[0];
    if (!sp) return;
    const r = game.act((s) => G.placeStation(s, i, sp.x, sp.y));
    const st = game.s.stations[i];
    if (r.ok && st) game.announce(`Station ${i + 1} moved. It hears ${pct(st.quality)} percent.`);
  }

  function setTarget(i: number, id: G.PhenomenonId) {
    const r = game.act((s) => G.setStationTarget(s, i, id));
    if (r.ok) game.announce(`Station ${i + 1} listens for ${G.PHENOMENA.find((p) => p.id === id)?.name.toLowerCase() ?? id}.`);
  }

  function setArray(on: boolean) {
    game.act((s) => G.setAuto(s, 'array', on));
    if (on) arrayNote.stopped = false;
  }

  // ---- The chain: a phenomenon's flavour shows on hover or tap, in place of its detail line. ----
  let open = $state<G.PhenomenonId | null>(null);
  let hover = $state<G.PhenomenonId | null>(null);

  // ---- New phenomena stay lit for 2 s of looking, then are seen. ----
  let seenTimer = 0;
  $effect(() => {
    const keys = freshKey ? freshKey.split('\n') : [];
    untrack(() => {
      clearTimeout(seenTimer);
      if (!keys.length) return;
      seenTimer = window.setTimeout(() => {
        game.act((s) => {
          for (const k of keys) G.markSeen(s, k);
          return { ok: true } as const;
        });
      }, 2000);
    });
  });

  onMount(() => {
    // Later captures tick softly while the tab is open (the first ones are the caption's).
    let lastTick = 0;
    const off = game.on((e) => {
      if (e.type !== 'stationCapture' || e.firstTime || game.catchingUp || game.ui.ceremony) return;
      const now = performance.now();
      if (now - lastTick > 400) game.audio?.cue('buy');
      lastTick = now;
    });
    return () => {
      off();
      clearTimeout(seenTimer);
      // The note about the array goes away the next time you leave the tab (DESIGN 13.3).
      arrayNote.stopped = false;
      link.hot = -1;
    };
  });

  const eta = (s: G.StationView) => (Number.isFinite(s.eta) && s.quality > 0 ? (waitText(s.eta) ?? '–') : '–');
</script>

<div class="st">
  <header class="st-head">
    <p class="st-count"><span class="num" use:roll={{ value: view.recordings, as: 'count' }}></span> recordings</p>
    <p class="st-mult num">Everything {multPlain(view.recordingMult)}</p>
    {#if next}<p class="st-next">{next}</p>{/if}
    {#if arrayOwned}
      <div class="st-array">
        <Switch checked={arrayOn} label="Seismic array: the stations follow the antinodes." onchange={setArray} />
      </div>
    {/if}
    {#if arrayNote.stopped && !arrayOn}
      <p class="st-note" role="status">
        The array stopped so your placement stays.
        <button type="button" class="text-btn st-again" onclick={() => setArray(true)}>Turn it back on</button>
      </p>
    {/if}
  </header>

  <div class="st-scroll">
  <ol class="st-list" aria-label="Stations">
    {#each view.stations as s (s.index)}
      {@const poor = s.quality < 0.5}
      <li
        class="st-row"
        class:is-poor={poor}
        class:is-hot={link.hot === s.index}
        style:--p={s.progress.toFixed(4)}
        onpointerenter={() => (link.hot = s.index)}
        onpointerleave={() => {
          if (link.hot === s.index) link.hot = -1;
        }}
      >
        <span class="sr-name">Station {s.index + 1}</span>
        <span class="sr-mk"><Ring progress={s.progress} {poor} /></span>
        <span class="sr-target">
          <TargetMenu
            station={s.index}
            current={s.target}
            currentName={s.targetName}
            progress={s.progress}
            options={available}
            {speed}
            onchoose={(id) => setTarget(s.index, id)}
          />
        </span>
        <span class="sr-q">hears <b class="num">{pct(s.quality)} %</b></span>
        <span class="sr-eta num">{eta(s)}</span>
        {#if poor && !arrayOn && view.placeable}
          <button type="button" class="sr-move" onclick={() => moveToBrightest(s.index)}>Move to the brightest free spot</button>
        {/if}
        <i class="sr-bar" aria-hidden="true"></i>
      </li>
    {/each}
  </ol>

  <section class="chain" aria-labelledby="nd-chain-title">
    <h2 class="chain-title" id="nd-chain-title">What the Earth is saying</h2>
    <ol class="phen">
      {#each view.phenomena as p, k (p.id)}
        {@const heard = p.captures > 0}
        {@const fresh = unseen.has(`phenomenon:${p.id}`)}
        {@const prev = k > 0 ? view.phenomena[k - 1] : null}
        {@const showFlavour = p.available && (open === p.id || hover === p.id)}
        <li
          class="ph"
          class:is-locked={!p.available}
          class:is-unheard={p.available && !heard}
          onpointerenter={(e) => {
            if (e.pointerType === 'mouse') hover = p.id;
          }}
          onpointerleave={() => {
            if (hover === p.id) hover = null;
          }}
        >
          <button
            type="button"
            class="ph-btn"
            aria-expanded={p.available ? open === p.id : undefined}
            disabled={!p.available}
            onclick={() => (open = open === p.id ? null : p.id)}
          >
            <span class="ph-name" class:is-new={fresh}>{p.name}{#if fresh}<i class="dot" aria-label="new"></i>{/if}</span>
            <span class="ph-heard">{p.available ? heardTimes(p.captures) : ''}</span>
            <span class="ph-boost">
              {#if heard}
                {VOICE_NOUN[p.voice]} <span class="num">{multPlain(p.boost)}</span>
              {:else if p.available}
                reveals {VOICE_NOUN[p.voice]}
              {/if}
            </span>
            <span class="ph-rew num">+{(p.reward * recMult).toLocaleString('en-US')} each</span>
            <span class="ph-detail">
              {#if !p.available}
                Record {PHENOMENON_OBJECT[prev?.id ?? 'evensong']} first.
              {:else if showFlavour}
                {p.flavor}
              {:else if heard}
                Last: {lastCaptureDetail(p.id, p.captures)}
              {:else}
                {LISTENING_FOR[p.id]}
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ol>
  </section>
  </div>
  <p class="sr">{countWord(view.stations.length)} station{view.stations.length === 1 ? '' : 's'} listening.</p>
</div>

<style>
  /* Desktop: the header stays put (DESIGN 13.3, "sticky") and the rows scroll under it. */
  .st {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .st-scroll {
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    margin: 0 -14px;
    padding: 0 14px 18px;
    scrollbar-width: thin;
    scrollbar-color: var(--c-rule) transparent;
    mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent);
  }
  .st-head {
    flex: none;
    margin-top: 26px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    row-gap: 4px;
  }
  .st-count {
    font-size: var(--t-head);
    font-weight: var(--w-medium);
    line-height: 1.1;
  }
  .st-mult {
    font-size: 15px;
    color: var(--c-text-muted);
  }
  .st-next {
    grid-column: 1 / -1;
    font-size: var(--t-small);
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
  }
  .st-array {
    grid-column: 1 / -1;
    margin-top: 6px;
  }
  .st-note {
    grid-column: 1 / -1;
    font-size: 13px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 10px;
  }
  .st-again {
    padding: 8px 2px;
    color: var(--lamp);
    font-size: 13px;
  }

  .st-list {
    margin-top: 14px;
  }
  .st-row {
    --mk-left: 126px;
    position: relative;
    display: grid;
    grid-template-columns: 80px 22px minmax(0, 1fr) 96px 92px;
    column-gap: 12px;
    align-items: center;
    min-height: 56px;
    padding: 4px 0;
  }
  .st-row::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--c-rule);
  }
  /* Progress toward the next capture: under what the station listens for, not under its name
     (starting at the left edge read as a selected-tab underline). */
  .sr-bar {
    position: absolute;
    z-index: 1;
    left: var(--mk-left);
    right: 0;
    bottom: 0;
    height: 2px;
    background: var(--lamp);
    opacity: 0.85;
    transform-origin: 0 50%;
    transform: scaleX(var(--p));
  }
  .is-poor .sr-bar {
    background: var(--ink-3);
    opacity: 1;
  }
  .sr-name {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 16px;
    white-space: nowrap;
  }
  .sr-mk {
    display: grid;
    place-items: center;
  }
  .sr-mk :global(svg) {
    transition: transform var(--dur-snap) var(--ease-snap);
  }
  .is-hot .sr-mk :global(svg) {
    transform: scale(1.2857);
  }
  .sr-target {
    min-width: 0;
    justify-self: start;
    max-width: 100%;
  }
  .sr-q {
    font-size: 13px;
    color: var(--c-text-muted);
    text-align: right;
    white-space: nowrap;
    letter-spacing: var(--track-small);
  }
  .sr-q b {
    font-weight: var(--w-medium);
    font-size: 14px;
    color: var(--lamp);
    margin-left: 3px;
  }
  .is-poor .sr-q b {
    color: var(--ink-2);
  }
  .sr-eta {
    text-align: right;
    font-size: 14px;
    white-space: nowrap;
  }
  .is-poor .sr-eta {
    color: var(--c-text-muted);
  }
  .sr-move {
    grid-column: 3 / -1;
    justify-self: start;
    margin: -10px 0 6px;
    padding: 6px 0;
    font-size: 13px;
    font-weight: var(--w-medium);
    color: var(--lamp);
    letter-spacing: var(--track-small);
    border-radius: var(--r-row);
  }
  .sr-move:hover {
    color: color-mix(in oklab, var(--lamp), white 14%);
  }

  .chain {
    margin-top: 28px;
  }
  .chain-title {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-name);
    line-height: 1.2;
    margin-bottom: 8px;
  }
  .ph {
    border-top: 1px solid var(--c-rule);
  }
  .ph-btn {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 104px 156px 62px;
    column-gap: 12px;
    align-items: baseline;
    width: 100%;
    min-height: 40px;
    padding: 8px 0 9px;
    text-align: left;
    border-radius: 0;
  }
  .ph-btn:disabled {
    cursor: default;
  }
  .ph-btn:focus-visible {
    outline-offset: -1px;
  }
  .ph-name {
    grid-column: 1;
    grid-row: 1;
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 15px;
    white-space: nowrap;
  }
  .ph-name.is-new {
    color: var(--c-new);
  }
  .dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 7px;
    border-radius: 50%;
    background: var(--c-new);
    vertical-align: 2px;
  }
  .ph-detail {
    grid-column: 1 / -1;
    grid-row: 2;
    margin-top: 1px;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 13px;
    line-height: 1.4;
    color: var(--c-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ph-btn[aria-expanded='true'] .ph-detail {
    white-space: normal;
  }
  .ph-heard {
    grid-column: 2;
    grid-row: 1;
    font-size: 13px;
    color: var(--c-text-muted);
    white-space: nowrap;
    letter-spacing: var(--track-small);
  }
  .ph-boost {
    grid-column: 3;
    grid-row: 1;
    font-size: 13px;
    white-space: nowrap;
    letter-spacing: var(--track-small);
  }
  .ph-rew {
    grid-column: 4;
    grid-row: 1;
    text-align: right;
    font-size: 13px;
    color: var(--c-text-muted);
    white-space: nowrap;
  }
  .is-unheard .ph-boost {
    color: var(--c-text-muted);
  }
  .is-locked .ph-name,
  .is-locked .ph-detail,
  .is-locked .ph-rew {
    color: var(--c-locked);
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .sr-mk :global(svg) {
      transition: none;
    }
    .is-hot .sr-mk :global(svg) {
      transform: none;
    }
  }

  /* Phone (DESIGN 13.3 mock): the marker leads, name and ETA on one line, target and hearing under. */
  @media (max-width: 640px) {
    .st-scroll {
      overflow: visible;
      margin: 0;
      padding: 0 0 8px;
      mask-image: none;
    }
    .st-row {
      --mk-left: 32px;
      grid-template-columns: 22px minmax(0, 1fr) auto;
      grid-template-areas: 'mk name eta' 'mk target q' 'mk move move';
      column-gap: 10px;
      row-gap: 0;
      padding: 9px 0 9px;
    }
    .sr-mk {
      grid-area: mk;
      align-self: start;
      margin-top: 1px;
    }
    .sr-name {
      grid-area: name;
    }
    .sr-eta {
      grid-area: eta;
    }
    .sr-target {
      grid-area: target;
    }
    .sr-q {
      grid-area: q;
    }
    .sr-move {
      grid-area: move;
      margin: -2px 0 2px;
    }
    .ph-btn {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .ph-heard {
      grid-column: 2;
      text-align: right;
    }
    .ph-detail {
      grid-column: 1;
      grid-row: 2;
    }
    .ph-boost {
      grid-column: 2;
      grid-row: 2;
      text-align: right;
    }
    .ph-rew {
      display: none;
    }
    .st-mult {
      font-size: 14px;
    }
  }
</style>
