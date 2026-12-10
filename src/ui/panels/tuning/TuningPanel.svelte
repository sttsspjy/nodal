<script lang="ts">
  // Tuning (DESIGN.md 5.9, 13.2): the chord you built, a monochord string per owned voice, the
  // twenty named chords, and the Tuning hand. The chord block is sticky so the chord and its
  // multiplier stay in view while you tune the lower strings.
  import { onDestroy, onMount, untrack } from 'svelte';
  import * as G from '../../../game';
  import type { VoiceId, ChordListEntry } from '../../../game';
  import { game } from '../../game.svelte';
  import ChordTrace from './ChordTrace.svelte';
  import TuningString from './TuningString.svelte';
  import ChordList from './ChordList.svelte';
  import Switch from '../shared/Switch.svelte';
  import { fretLength, fretX, fracWidth, LANDMARKS, type Fret } from './ratios';
  import { multText, superscript } from '../shared/format';
  import { prefersReducedMotion } from '../shared/spring';

  const reduced = $derived(prefersReducedMotion(game.ui.reducedMotion));

  // Everything below re-derives only when this signature changes (a retune, a voice owned for
  // the first time, an unlock), not on every frame's bump.
  const sig = $derived.by(() => {
    game.v;
    const s = game.s;
    let k = '';
    for (const id of G.VOICE_IDS) {
      const v = s.voices[id];
      k += (v.owned > 0 ? v.ratio : '-') + ',';
    }
    return `${k}|${s.ratios.length}|${s.chords.length}|${s.unseen.length}|${s.auto.tune ? 1 : 0}|${s.upgrades.length}|${s.depth}|${s.features.length}`;
  });

  const open = $derived.by(() => { void sig; return game.s.features.includes('tuning'); });
  const chord = $derived.by(() => { void sig; return G.chordView(game.s); });
  const frets = $derived.by((): Fret[] => {
    void sig;
    return G.palette(game.s).map((r) => ({ id: r.id, name: r.name, value: r.value, x: fretX(r.value), len: fretLength(r.id), isNew: r.isNew }));
  });
  const strings = $derived.by(() => {
    void sig;
    const s = game.s;
    return G.VOICES.filter((d) => s.voices[d.id].owned > 0).map((d) => ({ id: d.id, name: d.name, movement: d.movement, ratio: s.voices[d.id].ratio }));
  });
  const groups = $derived.by(() => {
    const out: { movement: number; items: typeof strings }[] = [];
    for (const st of strings) {
      const g = out[out.length - 1];
      if (g && g.movement === st.movement) g.items.push(st);
      else out.push({ movement: st.movement, items: [st] });
    }
    return out;
  });
  const hand = $derived.by(() => { void sig; return { owned: game.s.upgrades.includes('autoTune'), on: game.s.auto.tune }; });
  const sounding = $derived(new Set(chord.notes));
  const base = $derived.by(() => { void sig; return 4 * G.audioRootHz(game.s); });

  /** The biggest named chord sounding now. */
  const named = $derived.by((): ChordListEntry | null => {
    const held = chord.chords.filter((c) => c.held);
    held.sort((a, b) => b.ints.length - a.ints.length || b.foundBonus - a.foundBonus);
    return held[0] ?? null;
  });
  const mult = $derived(chord.consonanceMult * chord.heldMult);
  const single = $derived(chord.integers.length < 2);
  const ratioText = $derived(chord.integers.join(' : '));
  const ratioSize = $derived(chord.integers.length <= 4 ? 'l' : chord.integers.length <= 6 ? 'm' : 's');

  // How often the summed wave repeats: the 1/1 note (the fork, 440 Hz at home) over its partial.
  const repeat = $derived.by(() => {
    const hz = base / Math.max(1, chord.integers[0] ?? 1);
    if (hz >= 1) {
      const t = hz >= 100 ? String(Math.round(hz)) : hz >= 10 ? String(Math.round(hz * 10) / 10) : hz.toFixed(1);
      return { lead: single ? 'The note repeats' : 'The chord repeats', num: t, tail: hz === 1 ? 'time a second.' : 'times a second.' };
    }
    return { lead: single ? 'The note repeats once every' : 'The chord repeats once every', num: '', tail: period(1 / hz) + '.' };
  });

  /**
   * "2.6 seconds", "4 minutes", "83 million years": two significant figures, words spelled out.
   * Deep in the descent the root is octaves below anything physical; past a trillion years the
   * wait is written in powers of ten ("2.3 × 10²² years") rather than a wall of zeros.
   */
  function period(sec: number): string {
    const Y = 31557600;
    const units: [number, string, string][] = [
      [1, 'second', 'seconds'], [60, 'minute', 'minutes'], [3600, 'hour', 'hours'], [86400, 'day', 'days'],
      [Y, 'year', 'years'], [1e3 * Y, 'thousand years', 'thousand years'],
      [1e6 * Y, 'million years', 'million years'], [1e9 * Y, 'billion years', 'billion years'],
    ];
    if (sec >= 1e12 * Y) {
      const yrs = sec / Y;
      let e = Math.floor(Math.log10(yrs));
      let m = Number((yrs / 10 ** e).toPrecision(2));
      if (m >= 10) { m /= 10; e += 1; }
      if (!Number.isFinite(e)) return 'forever';
      return `${m} × 10${superscript(e)} years`;
    }
    let u = units[0];
    for (const c of units) if (sec >= c[0]) u = c;
    const v = Number((sec / u[0]).toPrecision(2));
    if (v === 1 && u[0] < 1e3 * Y) return u[1];
    return `${v.toLocaleString('en-US')} ${u[2]}`;
  }

  // ---- Tuning hand ---------------------------------------------------------------------
  let handStopped = $state(false);

  function pluck(r: string): void {
    const [num, den] = r.split('/').map(Number);
    if (num > 0 && den > 0) game.audio?.note(num / den, { kind: 'pluck', velocity: 0.7 });
  }
  /** Commit a tuning (release, key step, tap). `heard`: the drag already plucked this fret. */
  function tuneVoice(id: VoiceId, r: string, heard = false): void {
    const was = game.s.auto.tune && game.s.upgrades.includes('autoTune');
    const res = game.act((s) => G.tune(s, id, r), { quiet: true });
    if (res.ok && !heard) pluck(r);
    if (was && !game.s.auto.tune) handStopped = true;
  }
  /** While dragging: hear the fret under the finger, tune nothing (review m9). */
  function previewVoice(r: string): void {
    pluck(r);
  }
  function setHand(on: boolean): void {
    game.act((s) => G.setAuto(s, 'tune', on));
    if (on) handStopped = false;
  }
  function tuneForMe(): void {
    game.act((s) => G.applyAutoTune(s));
  }

  // ---- New things: lit for this viewing, marked seen after 2 s -------------------------
  let lit = $state(new Set<string>());
  let litNames = $state(new Set<string>());
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  function seeLater(key: string, ms = 2000): void {
    if (timers.has(key)) return;
    timers.set(key, setTimeout(() => {
      game.act((s) => { G.markSeen(s, key); return { ok: true as const }; }, { quiet: true });
    }, ms));
  }

  $effect(() => {
    const fresh = chord.chords.filter((c) => c.isNew && c.found).map((c) => c.id);
    const freshRatios = frets.filter((f) => f.isNew).map((f) => f.id);
    untrack(() => {
      let changed = false;
      const next = new Set(lit);
      const names = new Set(litNames);
      for (const id of fresh) {
        if (!next.has(id)) { next.add(id); names.add(id); changed = true; setTimeout(() => { litNames.delete(id); litNames = new Set(litNames); }, 4000); }
        seeLater(`chord:${id}`);
      }
      for (const r of freshRatios) seeLater(`ratio:${r}`);
      if (changed) { lit = next; litNames = names; }
    });
  });

  onMount(() => {
    if (game.s.unseen.includes('feature:tuning')) {
      game.act((s) => { G.markSeen(s, 'feature:tuning'); return { ok: true as const }; }, { quiet: true });
    }
  });
  onDestroy(() => { for (const t of timers.values()) clearTimeout(t); });

  const foundNow = $derived(named !== null && lit.has(named.id));
  const nameLit = $derived(named !== null && litNames.has(named.id));

  // ---- The shared fret scale -----------------------------------------------------------
  let scaleW = $state(0);
  let hoverFret = $state<string | null>(null);

  interface Label { id: string; x: number; line: 0 | 1; kind: 'sound' | 'mark' | 'new' | 'hover' }

  const labels = $derived.by((): Label[] => {
    const w = scaleW || 320;
    const ends: [number, number] = [-Infinity, -Infinity];
    const out: Label[] = [];
    const gap = 6;
    const span = (f: Fret) => { const h = fracWidth(f.id) / 2; return [f.x * w - h, f.x * w + h] as const; };
    const placeFret = (f: Fret, kind: Label['kind'], force: boolean) => {
      const [l, r] = span(f);
      const fits = [ends[0] + gap <= l, ends[1] + gap <= l];
      // the top line first; the second only to stagger labels that would collide
      let line: 0 | 1 | -1 = fits[0] ? 0 : fits[1] ? 1 : -1;
      if (line === -1) {
        if (!force) return;
        line = ends[0] <= ends[1] ? 0 : 1;
      }
      ends[line] = Math.max(ends[line], r);
      out.push({ id: f.id, x: f.x, line, kind });
    };
    // sounding ratios first (they always get a label), then landmarks and new ones if they fit
    const want = new Map<string, Label['kind']>();
    for (const f of frets) {
      if (sounding.has(f.id)) want.set(f.id, 'sound');
      else if (f.isNew) want.set(f.id, 'new');
      else if (LANDMARKS.has(f.id)) want.set(f.id, 'mark');
    }
    const sound = frets.filter((f) => want.get(f.id) === 'sound');
    for (const f of sound) placeFret(f, 'sound', true);
    // landmarks: re-run the sweep in x order including the placed ones, so collisions are real
    const placed = new Set(out.map((l) => l.id));
    for (const f of frets) {
      const k = want.get(f.id);
      if (!k || placed.has(f.id)) continue;
      const [l, r] = span(f);
      const clash = (line: 0 | 1) => out.some((o) => {
        if (o.line !== line) return false;
        const of = frets.find((q) => q.id === o.id)!;
        const [ol, or] = span(of);
        return !(r + gap <= ol || or + gap <= l);
      });
      const line: 0 | 1 | -1 = !clash(0) ? 0 : !clash(1) ? 1 : -1;
      if (line === -1) continue;
      out.push({ id: f.id, x: f.x, line, kind: k });
    }
    if (hoverFret && !out.some((o) => o.id === hoverFret)) {
      const f = frets.find((q) => q.id === hoverFret);
      if (f) {
        const [l, r] = span(f);
        const clash = (line: 0 | 1) => out.some((o) => {
          if (o.line !== line) return false;
          const [ol, or] = span(frets.find((q) => q.id === o.id)!);
          return !(r + 2 <= ol || or + 2 <= l);
        });
        out.push({ id: f.id, x: f.x, line: !clash(0) ? 0 : !clash(1) ? 1 : 0, kind: 'hover' });
      }
    }
    return out;
  });

  const showLegend = $derived(new Set(frets.map((f) => f.len)).size > 1);
  const compact = $derived(strings.length > 8);
  const places = ['', 'Workshop voices', 'Earth voices', 'Sky voices'];

</script>

<div class="tuning" class:rm={reduced}>
  {#if !open}
    <p class="closed">Tuning opens when the sand draws its third figure.</p>
  {:else}
    <div class="chord" class:has-hand={hand.owned}>
      <div class="top">
        <div class="ident">
          {#if single}
            <p class="ratio nd-frac" aria-label="One note">1/1</p>
          {:else}
            <p class="ratio size-{ratioSize}" aria-label={chord.integers.join(' to ')}>{ratioText}</p>
          {/if}
          <div class="meta">
            {#if single}
              <p class="cname muted">One note</p>
              <p class="sub">{strings.length < 2 ? 'Own a second voice to hear a chord.' : 'Tune a second voice against the fork to hear a chord.'}</p>
            {:else}
              <p class="cname" class:muted={!named} class:lit={nameLit}>{named ? named.name : 'An unnamed chord'}</p>
              <p class="sub">Everything <span class="nd-num">{multText(mult)}</span>.{#if foundNow}{' '}Found just now.{/if}</p>
            {/if}
          </div>
        </div>
        {#if hand.owned}
          <div class="hand">
            {#if !hand.on}
              <button class="quiet" type="button" onclick={tuneForMe}>Tune for me</button>
            {/if}
            <Switch checked={hand.on} label={hand.on ? 'Tuning hand on' : 'Tuning hand'} onchange={setHand} />
          </div>
        {/if}
      </div>
      <ChordTrace ints={chord.integers.length ? chord.integers : [1]} {reduced} />
      <p class="note">
        {repeat.lead}{#if repeat.num}&nbsp;<span class="nd-num">{repeat.num}</span>{/if} {repeat.tail}
        {#if !single}Shorter repeats sound sweeter.{/if}
      </p>
      {#if handStopped && hand.owned && !hand.on}
        <p class="stopped">The Tuning hand stopped so your tuning stays. <button class="text" type="button" onclick={() => setHand(true)}>Turn it back on</button></p>
      {/if}
    </div>

    {#if strings.length === 0}
      <p class="closed">Own a voice to tune it.</p>
    {:else}
      <div class="frets" class:compact role="group" aria-label="Tuning, each voice against the fundamental">
        <div class="scale" class:two={labels.some((l) => l.line === 1)} bind:clientWidth={scaleW} aria-hidden="true">
          {#each labels as l (l.id)}
            <span class="lab nd-frac {l.kind}" class:lo={l.line === 1} style="left: {l.x * 100}%">{l.id}</span>
          {/each}
        </div>
        {#each groups as g (g.movement)}
          {#if groups.length > 1}<span class="group" aria-hidden="true">{places[g.movement]}</span>{/if}
          {#each g.items as st (st.id)}
            <TuningString
              id={st.id}
              name={st.name}
              ratio={st.ratio}
              {frets}
              {sounding}
              {reduced}
              hover={hoverFret ?? ''}
              onTune={tuneVoice}
              onPreview={previewVoice}
              onHover={(f) => (hoverFret = f)}
            />
          {/each}
        {/each}
      </div>
      {#if showLegend}<p class="legend">Longer frets are simpler ratios.</p>{/if}
    {/if}

    <ChordList chords={chord.chords} {lit} {reduced} />
  {/if}
</div>

<style>
  .tuning { padding-bottom: 28px; }
  p { margin: 0; }
  .closed { margin-top: 26px; font-size: var(--t-small); color: var(--c-text-muted); letter-spacing: var(--track-small); }

  /* ---- chord block (sticky) ---- */
  .chord {
    position: sticky;
    top: var(--nd-sticky-top, 0px);
    z-index: 2;
    padding-top: 26px;
    padding-bottom: 6px;
    background: var(--c-bg);
  }
  .chord::after {
    /* a short fade under the block so strings slide beneath it, not against an edge */
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 100%;
    height: 14px;
    background: linear-gradient(var(--c-bg), rgb(from var(--c-bg) r g b / 0));
    pointer-events: none;
  }
  .top { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 16px; align-items: start; }
  .ident { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 22px; row-gap: 2px; min-width: 0; }
  .ratio {
    font-family: var(--font-serif);
    font-weight: 400;
    font-size: var(--t-chord);
    line-height: 1;
    font-variant-numeric: lining-nums;
    letter-spacing: 0.01em;
    white-space: nowrap;
  }
  .ratio.size-m { font-size: 1.875rem; }
  .ratio.size-s { font-size: 1.5rem; }
  .meta { min-width: 0; }
  .cname {
    font-family: var(--font-serif);
    font-style: italic;
    font-weight: var(--w-serif);
    font-size: var(--t-title);
    line-height: 1.2;
    transition: color 1200ms linear;
  }
  .cname.lit { color: var(--c-new); transition: none; }
  .cname.muted { color: var(--c-text-muted); }
  .sub { margin-top: 3px; font-size: var(--t-small); color: var(--c-text-muted); letter-spacing: var(--track-small); }
  .hand { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; padding-top: 2px; }
  .quiet {
    height: 32px;
    padding: 0 12px;
    margin: 0;
    border: 0;
    border-radius: var(--r-control);
    background: none;
    box-shadow: inset 0 0 0 1px var(--c-rule);
    color: var(--c-text);
    font: inherit;
    font-size: 13px;
    font-weight: var(--w-medium);
    letter-spacing: var(--track-small);
    cursor: pointer;
    transition: transform var(--dur-press) var(--ease-press), background-color 160ms linear;
  }
  .quiet:hover { background: var(--c-surface); }
  .quiet:active { transform: scale(0.97); }
  .rm .quiet:active { transform: none; }
  .note {
    margin-top: 8px;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 14px;
    line-height: var(--lh-serif);
    color: var(--c-text-muted);
  }
  .note .nd-num { font-family: var(--font-serif); font-style: italic; }
  .stopped { margin-top: 6px; font-size: 13px; color: var(--c-text-muted); letter-spacing: var(--track-small); }
  .text {
    margin: 0 0 0 4px;
    padding: 6px 2px;
    border: 0;
    background: none;
    font: inherit;
    font-weight: var(--w-medium);
    color: var(--c-text);
    cursor: pointer;
  }
  .text:hover { color: var(--lamp); }

  /* ---- strings ---- */
  .frets {
    --row: 36px;
    margin-top: 18px;
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr) 72px;
    column-gap: 14px;
    position: relative;
  }
  .frets.compact { --row: 32px; }
  .scale { grid-column: 2; position: relative; height: 20px; transition: height 160ms linear; }
  .scale.two { height: 38px; }
  .lab {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    font-size: 15px;
    line-height: 1;
    color: var(--c-text-muted);
    white-space: nowrap;
  }
  .lab.lo { top: 18px; }
  .lab.sound { color: var(--c-text); }
  .lab.new { color: var(--c-new); }
  .lab.hover { color: var(--c-text); }
  .group {
    grid-column: 1 / -1;
    font-size: 12px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    padding: 10px 0 2px;
    font-family: var(--font-sans);
  }
  .legend { margin-top: 10px; font-size: 12.5px; color: var(--c-text-muted); letter-spacing: var(--track-small); padding-left: 126px; }

  @media (max-width: 640px) {
    .chord { padding-top: 20px; }
    .ratio { font-size: 1.875rem; }
    .ratio.size-m { font-size: 1.625rem; }
    .ratio.size-s { font-size: 1.3125rem; }
    .cname { font-size: var(--t-name); }
    /* the hand goes under the chord's name: the ratio needs the whole width */
    .top { grid-template-columns: minmax(0, 1fr); }
    .hand { flex-direction: row-reverse; justify-content: flex-end; align-items: center; gap: 14px; padding-top: 12px; }
    .frets { grid-template-columns: 102px minmax(0, 1fr) 44px; column-gap: 16px; }
    .lab { font-size: 13px; }
    .legend { padding-left: 118px; }
  }
</style>
