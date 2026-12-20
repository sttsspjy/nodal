<script lang="ts">
  // Chords: what your instruments are playing now, the harmony bonus it gives, and every chord
  // to find. Tap "Play" and your instruments tune themselves to that chord.
  import * as G from '../../game';
  import { chordVoicing } from '../../game/autoplay';
  import { bestNoteSet, ownedVoiceCount } from '../../game/core';
  import { chordAlpha } from '../../game/economy';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { CHORD_NAMES, NOTES, chordName, noteColor, noteName, times } from '../copy';
  import Icon from '../Icon.svelte';
  import Toggle from '../Toggle.svelte';

  /** The notes sounding, one chip per piano key (two tunings can share a key). */
  const keys = $derived.by(() => {
    const seen = new Set<string>();
    const out: { name: string; color: string }[] = [];
    for (const r of view.notes) {
      const name = noteName(r);
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ name, color: noteColor(r) });
    }
    return out;
  });

  const view = $derived.by(() => {
    game.v;
    const s = game.s;
    const cv = G.chordView(s);
    const voices = ownedVoiceCount(s);
    const rows = cv.chords.map((c) => {
      const def = G.CHORDS.find((x) => x.id === c.id)!;
      const need = c.ints.length - 1;
      let state: 'playing' | 'play' | 'voices' | 'notes';
      if (c.held) state = 'playing';
      else if (!c.formable) state = 'notes';
      else if (need > voices || !chordVoicing(s, def)) state = need > voices ? 'voices' : 'notes';
      else state = 'play';
      return { ...c, need, state };
    });
    const order = { playing: 0, play: 1, voices: 2, notes: 3 } as const;
    rows.sort((a, b) => order[a.state] - order[b.state] || Number(b.found) - Number(a.found));
    // The biggest chord sounding names what is playing ("Octave" hides inside most chords).
    const playing = rows.filter((r) => r.state === 'playing').sort((a, b) => b.need - a.need || b.heldBonus - a.heldBonus);
    // The chord that names what is playing goes first; the smaller chords inside it follow.
    if (playing[0]) {
      const i = rows.indexOf(playing[0]);
      if (i > 0) rows.unshift(...rows.splice(i, 1));
    }
    const found = cv.chords.filter((c) => c.found).length;
    const autoOwned = G.getMods(s).autos.has('tune');
    return {
      notes: cv.notes,
      bonus: cv.consonanceMult * cv.heldMult,
      foundMult: cv.foundMult,
      found,
      total: cv.chords.length,
      playing,
      rows,
      voices,
      autoOwned,
      autoOn: autoOwned && s.auto.tune,
    };
  });

  /** Tune the owned instruments to these notes in one action (keeps instruments already on one). */
  function applyNotes(notes: string[]) {
    return game.act((s) => {
      const owned = G.VOICES.map((v) => v.id).filter((id) => s.voices[id].owned > 0 && id !== 'first');
      const want = new Set(notes);
      const free: G.VoiceId[] = [];
      for (const id of owned) {
        if (want.has(s.voices[id].ratio)) want.delete(s.voices[id].ratio);
        else free.push(id);
      }
      const left = [...want];
      let r: G.ActionResult = { ok: true };
      for (const id of free) {
        const next = left.shift() ?? '1/1';
        if (s.voices[id].ratio !== next) r = G.tune(s, id, next);
      }
      if (s.voices.first.owned > 0 && s.voices.first.ratio !== '1/1') G.tune(s, 'first', '1/1');
      return r;
    });
  }

  function play(id: string) {
    const def = G.CHORDS.find((c) => c.id === id);
    if (!def) return;
    const v = chordVoicing(game.s, def);
    if (!v) return;
    applyNotes(v);
    game.announce(`Playing ${chordName(id)}.`);
  }

  function best() {
    const s = game.s;
    applyNotes(bestNoteSet(s.ratios, ownedVoiceCount(s), chordAlpha(s)));
    game.announce('Tuned to the best chord.');
  }

  function setAuto(on: boolean) {
    game.act((s) => G.setAuto(s, 'tune', on));
  }
</script>

<div class="ch">
  <div class="head">
    <h2>Chords</h2>
    {#if view.autoOwned}
      <label class="auto">
        <span>Auto-tune</span>
        <Toggle checked={view.autoOn} onchange={setAuto} label="Auto-tune" />
      </label>
    {/if}
  </div>

  <!-- Now playing -->
  <div class="now">
    <div class="now-top">
      <div>
        <p class="k">Now playing</p>
        <p class="name">{view.playing.length ? chordName(view.playing[0].id) : view.notes.length > 1 ? 'No named chord' : 'One note'}</p>
      </div>
      <div class="bonus num" title="Harmony bonus">{times(view.bonus)}</div>
    </div>
    <div class="chips">
      {#each keys as k (k.name)}
        <span class="chip"><i class="dot" style="background:{k.color}"></i>{k.name}</span>
      {/each}
    </div>
    <div class="now-foot">
      <span class="num">Found {view.found} / {view.total} · {times(view.foundMult)} all {NOTES} forever</span>
      {#if !view.autoOn}
        <button class="btn btn-green best" type="button" onclick={best} use:press={{ scale: 0.96 }}>
          <Icon name="sparkle" size={18} stroke={2.4} /> Best chord
        </button>
      {/if}
    </div>
    <div class="bar"><i style="transform: scaleX({(view.found / Math.max(1, view.total)).toFixed(4)})"></i></div>
  </div>

  <p class="tip">Each chord you find makes all {NOTES} count for more, forever. Playing it gives even more.</p>

  <div class="list">
    {#each view.rows as c (c.id)}
      <div class="row {c.state}" class:found={c.found}>
        <span class="tile">
          {#if c.state === 'notes'}<Icon name="lock" size={20} stroke={2.4} />{:else if c.found}<Icon name="check" size={22} stroke={3} />{:else}<span class="num">{c.need + 1}</span>{/if}
        </span>
        <span class="body">
          <span class="cname">{CHORD_NAMES[c.id] ?? c.name}{#if c.isNew && !c.found}<span class="new">New</span>{/if}</span>
          <span class="sub num">
            {#if c.state === 'notes'}
              Needs new notes (Upgrades)
            {:else if c.state === 'voices'}
              Needs {c.need} instruments (you have {view.voices})
            {:else if c.found}
              Playing it: {times(c.heldBonus)}
            {:else}
              Find it: {times(c.foundBonus)} forever
            {/if}
          </span>
        </span>
        {#if c.state === 'playing' && c.id === view.playing[0]?.id}
          <span class="pill on"><Icon name="soundOn" size={16} stroke={2.4} /> Playing</span>
        {:else if c.state === 'playing'}
          <span class="pill inc" title="These notes are part of the chord you are playing">Included</span>
        {:else if c.state === 'play'}
          <button class="pill go" type="button" onclick={() => play(c.id)} use:press={{ scale: 0.95 }} aria-label="Play {chordName(c.id)}">
            <Icon name="play" size={16} stroke={2.6} /> Play
          </button>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 6px 10px;
  }
  h2 {
    font-size: 22px;
    font-weight: 600;
  }
  .auto {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 650;
    font-size: 15px;
    color: var(--label-2);
  }
  .now {
    margin: 0 4px;
    padding: 16px;
    border-radius: 20px;
    background:
      radial-gradient(120% 140% at 0% 0%, rgb(242 196 109 / 0.20), rgb(242 196 109 / 0) 60%),
      var(--card-2);
    box-shadow: inset 0 0 0 0.5px rgb(242 196 109 / 0.35);
    color: var(--text);
  }
  .now-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .k {
    font-size: 12px;
    font-weight: 550;
    color: var(--accent);
  }
  .name {
    font-size: 20px;
    font-weight: 650;
    letter-spacing: -0.02em;
    line-height: 1.15;
  }
  .bonus {
    padding: 6px 12px;
    border-radius: var(--r-pill);
    background: rgb(242 196 109 / 0.16);
    color: var(--accent);
    font-size: 18px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 12px;
  }
  .chip {
    min-width: 44px;
    height: 34px;
    padding: 0 11px 0 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border-radius: 10px;
    background: var(--card-3);
    color: var(--label);
    font-weight: 600;
    font-size: 14px;
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.08);
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
  }
  .now-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 12px;
    font-size: 12.5px;
    font-weight: 550;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }
  .best {
    min-height: 44px;
    padding: 0 14px;
    font-size: 15px;
    gap: 6px;
    background: var(--buy);
    color: var(--on-buy);
    flex: none;
  }
  .bar {
    margin-top: 10px;
    height: 4px;
    border-radius: 2px;
    background: rgb(255 255 255 / 0.10);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent);
    border-radius: 2px;
    transform-origin: 0 0;
  }
  .tip {
    margin: 12px 8px 4px;
    font-size: 12.5px;
    font-weight: 450;
    line-height: 1.45;
    color: var(--label-2);
  }
  .list {
    display: flex;
    flex-direction: column;
  }
  .row {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 12px;
    min-height: 56px;
    padding: 7px 6px;
    border-radius: 12px;
  }
  .tile {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 11px;
    background: rgb(242 196 109 / 0.10);
    color: var(--accent);
    font-weight: 650;
    font-size: 15px;
  }
  .row.found .tile {
    background: rgb(242 196 109 / 0.18);
    color: var(--accent);
  }
  .row.notes .tile,
  .row.voices .tile {
    background: var(--card-2);
    color: var(--label-3);
  }
  .row.playing {
    background: rgb(242 196 109 / 0.06);
  }
  .body {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .cname {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14.5px;
    font-weight: 600;
  }
  .row.notes .cname,
  .row.voices .cname {
    color: var(--label-2);
  }
  .new {
    padding: 1px 7px;
    border-radius: var(--r-pill);
    background: rgb(242 196 109 / 0.16);
    color: var(--accent);
    font-size: 11px;
  }
  .sub {
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    color: var(--label-2);
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 34px;
    padding: 0 12px;
    border-radius: var(--r-control);
    font-weight: 600;
    font-size: 13.5px;
  }
  .pill.go {
    background: var(--buy);
    color: var(--on-buy);
    box-shadow: none;
    min-width: 80px;
    justify-content: center;
  }
  .pill.on {
    background: rgb(242 196 109 / 0.14);
    color: var(--accent);
  }
  .pill.inc {
    background: none;
    color: var(--label-3);
    font-weight: 550;
    padding: 0 4px;
  }
  :global(.is-phone) .now-foot {
    flex-wrap: wrap;
  }
</style>
