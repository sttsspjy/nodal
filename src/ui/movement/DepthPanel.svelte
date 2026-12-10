<script lang="ts">
  // The Depth tab, Movement III (DESIGN 13.4): how far below middle C the fundamental has gone,
  // read downward on a sounding line, and the descent that takes it further.
  //
  // During the descent ceremony the line is the subject: the ceremony drives `descentShow`, the
  // lamp dot slides down one octave per step and the number, hertz and period follow it.
  import { untrack } from 'svelte';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { count, num } from '../format';
  import { press } from '../motion/actions';
  import { descentShow } from './shared.svelte';
  import { freqParts, periodWords, LANDMARKS, octavesLabel, countWord, multPlain } from './copy';

  const view = $derived.by(() => {
    game.v;
    return G.depthView(game.s);
  });
  const prestige = $derived.by(() => {
    game.v;
    return G.prestigeView(game.s);
  });
  const ending = $derived.by(() => {
    game.v;
    return G.endingView(game.s);
  });
  const stations = $derived.by(() => {
    game.v;
    return G.stationsView(game.s);
  });
  const revealed = $derived.by(() => {
    game.v;
    const out: Partial<Record<G.VoiceId, boolean>> = {};
    for (const id of G.VOICE_IDS) out[id] = game.s.voices[id].revealed;
    return out;
  });
  const goal = $derived.by(() => {
    game.v;
    return game.s.ended ? G.nextGoal(game.s) : null;
  });

  const ceremony = $derived(game.ui.ceremony);
  const descending = $derived(descentShow.active);

  /** The depth on screen: the ceremony's while it plays, the game's otherwise. */
  const shown = $derived(descending ? descentShow.depth : view.depth);
  const shownInt = $derived(Math.max(0, Math.floor(shown + 1e-6)));
  const hz = $derived(G.MIDDLE_C_HZ / Math.pow(2, shownInt));
  const hzNow = $derived(freqParts(hz, 3));
  const periodNow = $derived(shownInt === 0 ? periodWords(hz, 3) : 'one cycle ' + periodWords(hz, 3));

  // ---- The sounding line's scale: 0 → 60 octaves at 4.6 px each; it grows past 60 in free play.
  // On a desktop the tab never scrolls if it can help it: when the first sound's checklist opens,
  // the line gives up height (down to 2.4 px an octave) so the descent stays in view.
  const deepest = $derived(Math.max(view.depth, view.reachable, shown));
  const D = $derived(game.s.ended || deepest > 58 ? Math.max(60, Math.ceil((deepest + 6) / 4) * 4) : 60);
  let budget = $state(276);
  const PX = $derived(Math.min(4.6, Math.max(144, Math.min(276, budget)) / D));
  let dpEl: HTMLDivElement | undefined = $state();
  let headEl: HTMLDivElement | undefined = $state();
  let firstEl: HTMLDivElement | undefined = $state();
  let descentEl: HTMLDivElement | undefined = $state();
  let footEl: HTMLParagraphElement | undefined = $state();
  $effect(() => {
    const els = [dpEl, headEl, firstEl, descentEl, footEl].filter((e): e is NonNullable<typeof e> => !!e);
    if (!dpEl) return;
    const fit = () => {
      // the scale holds still while a descent plays on it
      if (untrack(() => descentShow.active)) return;
      if (!dpEl || window.innerWidth <= 640) {
        budget = 276;
        return;
      }
      const used = [headEl, firstEl, descentEl, footEl].reduce((a, e) => a + (e?.offsetHeight ?? 0), 0);
      // margins: head 24, line 16, first 6, foot 14, padding 8; the line's own top and foot 18
      budget = Math.floor(dpEl.clientHeight - used - 24 - 16 - 6 - 14 - 8 - 18);
    };
    const ro = new ResizeObserver(fit);
    for (const e of els) ro.observe(e);
    fit();
    return () => ro.disconnect();
  });
  const TOP = 10;
  const y = (d: number) => TOP + d * PX;
  const H = $derived(y(D) + 8);
  const ticks = $derived(Array.from({ length: Math.floor(D / 4) }, (_, k) => (k + 1) * 4).filter((d) => d < D));

  const marks = $derived(
    LANDMARKS.map((m) => {
      const f = G.MIDDLE_C_HZ / Math.pow(2, m.depth);
      return {
        ...m,
        hz: freqParts(f, 2),
        period: periodWords(f, 2),
        passed: shown >= m.depth - 1e-6,
        voiceDot: m.voice ? !!revealed[m.voice] : false,
        // the lamp number takes the gutter when the player is this close to a landmark
        hideNum: Math.abs(shown - m.depth) * PX < 13,
      };
    }),
  );

  // ---- Where "a descent now reaches 43" goes: as near its end as it can without touching a row.
  const reach = $derived(!descending && view.reachable > view.depth ? Math.min(view.reachable, D) : null);
  const reachLabelY = $derived.by(() => {
    if (reach === null) return 0;
    const rows = LANDMARKS.map((m) => y(m.depth));
    const cands = [y(reach) + 10, (y(view.depth) + y(reach)) / 2 + 4, y(reach) - 10, y(view.depth) + 16];
    let best = cands[0];
    let bestGap = -1;
    for (const c of cands) {
      const gap = Math.min(...rows.map((r) => Math.abs(r - c)));
      if (gap >= 15) return c;
      if (gap > bestGap) {
        bestGap = gap;
        best = c;
      }
    }
    return best;
  });

  const octaves = $derived(view.reachable - view.depth);
  const nextHz = $derived(freqParts(G.MIDDLE_C_HZ / Math.pow(2, view.reachable), 3));
  const series = $derived(G.SERIES_ON_ROOT);
  const missing = $derived(new Set(ending.missing));
  const atPerseus = $derived(view.depth >= G.DESCENT.perseus);

  const stationLine = $derived.by(() => {
    const n = stations.stations.length;
    if (!n) return '';
    const who = n === 1 ? 'One station still listens' : `${countWord(n)} stations still listen`;
    return `${who}: ${count(stations.recordings)} recordings, everything ${multPlain(stations.recordingMult)}.`;
  });

  const label = $derived(
    `Depth: ${shownInt} ${octavesLabel(shownInt)} below middle C. ` +
      LANDMARKS.filter((m) => m.depth > 0)
        .map((m) => `${m.name} at ${m.depth}${shown >= m.depth ? ', passed' : ''}`)
        .join('; ') +
      '.',
  );
</script>

<div class="dp" class:is-descending={descending} bind:this={dpEl}>
  <div class="dp-head" bind:this={headEl}>
    <p class="dp-depth">
      <span class="dp-num num">{shownInt}</span><span class="dp-unit">{octavesLabel(shownInt)} below middle C</span>
    </p>
    <p class="dp-hz"><span class="num">{@html hzNow.html}</span><span class="dp-dot" aria-hidden="true">·</span><span class="dp-period">{periodNow}</span></p>
    {#if goal}<p class="dp-goal">{goal.label}</p>{/if}
  </div>

  <div class="sounding" style:height="{H}px" role="img" aria-label={label}>
    <i class="sd-line" style:top="{y(0)}px" style:height="{y(D) - y(0)}px"></i>
    {#each ticks as d (d)}<i class="sd-tick" style:top="{y(d)}px"></i>{/each}

    {#each marks as m (m.depth)}
      <i class="sd-mark" class:is-ahead={!m.passed} style:top="{y(m.depth)}px"></i>
      {#if !m.hideNum}<span class="sd-d num" class:is-ahead={!m.passed} style:top="{y(m.depth)}px">{m.depth}</span>{/if}
      <p class="sd-row" class:is-ahead={!m.passed} style:top="{y(m.depth)}px">
        <span class="sd-name">{#if m.voiceDot}<i class="vdot" aria-hidden="true"></i>{/if}{m.name}</span>
        <span class="sd-hz num">{@html m.hz.html}</span>
        <span class="sd-per">{m.period}</span>
      </p>
    {/each}

    {#if reach !== null}
      <i class="sd-reach" style:top="{y(view.depth)}px" style:height="{(reach - view.depth) * PX}px"></i>
      <span class="sd-reach-l" style:top="{reachLabelY}px">a descent now reaches {view.reachable}</span>
    {/if}

    <i class="sd-end" style:top="{y(D)}px"></i>
    {#if D > 60}<span class="sd-deep" style:top="{y(D)}px">deeper than anything known</span>{/if}

    <i class="sd-you" style:top="{y(shown)}px"></i>
    <span class="sd-you-n num" style:top="{y(shown)}px">{shownInt}</span>
  </div>

  <!-- The last landmark: the first sound, and what it still needs (DESIGN 13.6). -->
  <div class="first" class:is-reached={ending.ended} bind:this={firstEl}>
    <p class="first-name">the first sound</p>
    {#if ending.ended}
      <p class="first-sub">Sounded. The music goes on.</p>
    {:else if !atPerseus}
      <p class="first-sub">needs Perseus, 1/1 and the harmonic series above it</p>
    {:else}
      <ul class="checks">
        {#each ending.checks as c, k (k)}
          <li class:is-done={c.done}>
            <svg class="ck" viewBox="0 0 14 14" aria-hidden="true">
              {#if c.done}<path d="M3 7.4l2.6 2.6 5.4-5.8" />{:else}<circle cx="7" cy="7" r="5" />{/if}
            </svg>
            <span class="ck-text">
              {k === 3 ? 'Sound the harmonic series.' : `${c.label}.`}
              <span class="sr">{c.done ? 'Done.' : 'Not yet.'}</span>
            </span>
            {#if k === 3}
              <span class="series">
                {#each series as r (r)}
                  <span class="frac" class:is-missing={missing.has(r)} title={missing.has(r) ? 'not sounding yet' : 'sounding'}>{r}</span>
                {/each}
              </span>
              {#if !c.done}
                <button type="button" class="text-btn tune-it" onclick={() => (game.ui.tab = 'tuning')}>Tune it</button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
      {#if ending.ready}
        <button type="button" class="first-note" onclick={() => game.openSheet('ending')} use:press={{ scale: 0.97 }}>Sound the first note</button>
      {/if}
    {/if}
  </div>

  <div class="descent" bind:this={descentEl}>
    <p class="dc-next">
      <span>Next octave: <span class="num">{@html num(view.nextThreshold, 'short')}</span> in one run</span>
      <span class="num dc-pct">{Math.floor(view.progress * 100)} %</span>
    </p>
    <i class="dc-bar" style:--p={view.progress.toFixed(4)} aria-hidden="true"></i>
    {#if view.canDescend && !ceremony}
      <div class="dc-row">
        <div>
          <p class="dc-title"><span class="num">+{@html count(prestige.ringOutGain)}</span> overtones and {octaves} {octavesLabel(octaves)}</p>
          <p class="dc-sub">The fundamental drops to <span class="num">{@html nextHz.html}</span>.</p>
        </div>
        <button type="button" class="btn-bronze" onclick={() => game.openSheet('descend')} use:press={{ scale: 0.97 }}>
          Descend {octaves} {octavesLabel(octaves)}
        </button>
      </div>
    {/if}
  </div>

  {#if stationLine}<p class="dp-foot" bind:this={footEl}>{stationLine}</p>{/if}
</div>

<style>
  .dp {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    padding-bottom: 8px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--c-rule) transparent;
  }
  .dp-head {
    margin-top: 24px;
  }
  .dp-depth {
    display: flex;
    align-items: baseline;
    gap: 14px;
  }
  .dp-num {
    font-size: var(--t-read-s);
    font-weight: var(--w-light);
    line-height: 1;
    letter-spacing: var(--track-readout);
    margin-left: -2px;
  }
  .dp-unit {
    font-family: var(--font-serif);
    font-style: italic;
    font-size: var(--t-title);
    color: var(--c-text-muted);
  }
  /* During a descent the sounding line and the depth are the subject; the rest steps back. */
  .first,
  .descent,
  .dp-foot {
    transition: opacity 400ms linear;
  }
  .is-descending .first,
  .is-descending .descent,
  .is-descending .dp-foot {
    opacity: 0.4;
  }
  .dp-hz {
    margin-top: 10px;
    font-size: var(--t-body);
    display: flex;
    flex-wrap: wrap;
    column-gap: 12px;
    align-items: baseline;
  }
  .dp-dot,
  .dp-period {
    color: var(--c-text-muted);
    font-size: 15px;
  }
  .dp-goal {
    margin-top: 8px;
    font-size: var(--t-small);
    color: var(--lamp);
    letter-spacing: var(--track-small);
  }

  /* ---- The sounding line, read downward ---- */
  .sounding {
    position: relative;
    margin-top: 16px;
    flex: none;
  }
  .sounding > * {
    position: absolute;
    margin: 0;
  }
  .sd-line {
    left: 44px;
    width: 1px;
    background: var(--c-rule);
  }
  .sd-tick {
    left: 41px;
    width: 7px;
    height: 1px;
    background: var(--c-rule);
  }
  .sd-mark {
    left: 38px;
    width: 13px;
    height: 1px;
    background: var(--ink-2);
    transition: background-color 400ms linear;
  }
  .sd-mark.is-ahead {
    background: var(--ink-3);
  }
  .sd-d {
    right: calc(100% - 30px);
    transform: translateY(-50%);
    font-size: 12px;
    line-height: 1;
    color: var(--c-text-muted);
  }
  .sd-d.is-ahead {
    color: var(--c-locked);
  }
  .sd-row {
    left: 64px;
    right: 0;
    transform: translateY(-50%);
    display: grid;
    grid-template-columns: 128px 146px minmax(0, 1fr);
    column-gap: 10px;
    align-items: baseline;
    line-height: 1.2;
  }
  .sd-name {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 16px;
    white-space: nowrap;
    transition: color 400ms linear;
  }
  .sd-hz {
    font-size: 14px;
    white-space: nowrap;
    transition: color 400ms linear;
  }
  .sd-per {
    font-size: 13px;
    color: var(--c-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    letter-spacing: var(--track-small);
    transition: color 400ms linear;
  }
  .sd-row.is-ahead .sd-name,
  .sd-row.is-ahead .sd-hz,
  .sd-row.is-ahead .sd-per {
    color: var(--c-locked);
  }
  .vdot {
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--lamp);
    margin-right: 8px;
    vertical-align: 3px;
  }
  .sd-end {
    left: 38px;
    width: 13px;
    height: 4px;
    margin-top: -1px;
    border-top: 1px solid var(--ink-3);
    border-bottom: 1px solid var(--ink-3);
  }
  .sd-deep {
    left: 64px;
    transform: translateY(-50%);
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 13px;
    color: var(--c-text-muted);
    white-space: nowrap;
  }
  .sd-you {
    left: 40px;
    width: 9px;
    height: 9px;
    margin-top: -4.5px;
    border-radius: 50%;
    background: var(--lamp);
    box-shadow: 0 0 0 4px rgb(from var(--lamp) r g b / 0.14);
  }
  .sd-you-n {
    right: calc(100% - 30px);
    transform: translateY(-50%);
    font-size: 15px;
    font-weight: var(--w-medium);
    line-height: 1;
    color: var(--lamp);
  }
  .sd-reach {
    left: 44px;
    width: 0;
    margin-left: -0.25px;
    border-left: 1.5px dashed rgb(from var(--bronze) r g b / 0.9);
  }
  .sd-reach-l {
    left: 64px;
    transform: translateY(-50%);
    font-size: 13px;
    line-height: 1;
    color: var(--c-overtone);
    white-space: nowrap;
    letter-spacing: var(--track-small);
  }

  /* ---- The first sound and its checklist ---- */
  .first {
    margin: 6px 0 0 64px;
  }
  .first-name {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 16px;
    line-height: 1.2;
    color: var(--c-locked);
  }
  .first.is-reached .first-name {
    color: var(--c-text);
  }
  .first-sub {
    margin-top: 3px;
    font-size: 13px;
    color: var(--c-locked);
    letter-spacing: var(--track-small);
  }
  .first.is-reached .first-sub {
    color: var(--c-text-muted);
  }
  .checks {
    margin-top: 8px;
    display: grid;
    row-gap: 6px;
  }
  .checks li {
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr);
    column-gap: 10px;
    align-items: baseline;
    font-size: var(--t-small);
    letter-spacing: var(--track-small);
    color: var(--c-text-muted);
  }
  .checks li.is-done {
    color: var(--c-text);
  }
  .ck {
    width: 14px;
    height: 14px;
    align-self: center;
    fill: none;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke: var(--ink-3);
  }
  .is-done .ck {
    stroke: var(--lamp);
  }
  .series {
    grid-column: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-top: 4px;
  }
  .frac {
    font-family: var(--font-serif);
    font-variant-numeric: diagonal-fractions lining-nums;
    font-size: 16px;
    color: var(--lamp);
    transition: color 400ms linear;
  }
  .frac.is-missing {
    color: var(--c-locked);
  }
  .tune-it {
    grid-column: 2;
    justify-self: start;
    padding: 8px 0 4px;
    color: var(--lamp);
  }
  .first-note {
    margin-top: 16px;
    height: 56px;
    padding: 0 26px;
    border-radius: var(--r-control);
    background: var(--lamp);
    color: var(--room);
    font-family: var(--font-serif);
    font-style: italic;
    font-weight: var(--w-serif);
    font-size: 19px;
    white-space: nowrap;
  }
  .first-note:hover {
    background: color-mix(in oklab, var(--lamp), white 10%);
  }

  /* ---- The descent ---- */
  .descent {
    margin-top: auto;
    padding-top: 22px;
  }
  .dc-next {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    font-size: 13px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
  }
  .dc-pct {
    color: var(--c-text);
    font-size: 14px;
  }
  .dc-bar {
    display: block;
    position: relative;
    height: 2px;
    margin-top: 8px;
    border-radius: 1px;
    background: var(--c-rule);
    overflow: hidden;
  }
  .dc-bar::after {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--lamp);
    transform-origin: 0 50%;
    transform: scaleX(var(--p));
  }
  .dc-row {
    margin-top: 16px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 20px;
  }
  .dc-title {
    font-weight: var(--w-medium);
    color: var(--c-overtone);
    font-size: 15px;
  }
  .dc-sub {
    font-size: 13px;
    color: var(--c-text-muted);
    margin-top: 3px;
    letter-spacing: var(--track-small);
  }
  .dp-foot {
    margin-top: 14px;
    font-size: 13px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .dp {
      overflow: visible;
    }
    .dp-num {
      font-size: 2.5rem;
    }
    .dp-unit {
      font-size: 17px;
    }
    .dp-hz {
      font-size: 15px;
    }
    .dp-period {
      font-size: 14px;
    }
    .sd-row {
      left: 58px;
      grid-template-columns: 96px minmax(0, 1fr);
    }
    .sd-per {
      display: none;
    }
    .sd-reach-l,
    .sd-deep {
      left: 58px;
    }
    .first {
      margin-left: 58px;
    }
    .dc-row {
      grid-template-columns: 1fr;
      row-gap: 12px;
    }
    .dc-row .btn-bronze {
      justify-self: stretch;
    }
    .first-note {
      width: 100%;
    }
  }
</style>
