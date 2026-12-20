<script lang="ts">
  // Depth (Stage 3): how deep you are, what each level gives, the next level, and the big stops
  // on the way down (new instruments), ending with the final chord.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { INSTRUMENTS, NOTES, short, shortWords, times } from '../copy';
  import Icon from '../Icon.svelte';
  import { roundWord } from '../shell/goals';

  const view = $derived.by(() => {
    game.v;
    const s = game.s;
    const d = G.depthView(s);
    const e = G.endingView(s);
    const owned = (id: G.VoiceId) => s.voices[id].owned > 0;
    return { d, e, s, firstOwned: owned('first'), round: roundWord(s) };
  });

  function tuneFinal() {
    const notes = G.SERIES_ON_ROOT.filter((r) => r !== '1/1');
    game.act((s) => {
      const ids = G.VOICES.map((v) => v.id).filter((id) => s.voices[id].owned > 0 && id !== 'first');
      const want = new Set(notes);
      const free: G.VoiceId[] = [];
      for (const id of ids) {
        if (want.has(s.voices[id].ratio)) want.delete(s.voices[id].ratio);
        else free.push(id);
      }
      const left = [...want];
      for (const id of free) {
        const r = left.shift();
        if (r && s.voices[id].ratio !== r) G.tune(s, id, r);
      }
      return s.voices.first.owned > 0 ? G.tune(s, 'first', '1/1') : { ok: true };
    });
    game.announce('Tuned for the final chord.');
  }
</script>

<div class="dp">
  <div class="head"><h2>Depth</h2></div>

  <div class="hero">
    <span class="hi"><Icon name="down" size={30} stroke={2.6} /></span>
    <span class="body">
      <span class="k">You are at</span>
      <span class="big num">Depth {view.d.depth}</span>
      <span class="s num">Each level: all {NOTES} {times(view.d.perOctave)}</span>
    </span>
  </div>

  <div class="next">
    {#if view.d.canDescend}
      <div class="row">
        <span class="t num">You can reach depth {view.d.reachable}</span>
        <button class="btn btn-green go" type="button" onclick={() => game.openSheet('descend')} use:press={{ scale: 0.96 }}>Go deeper</button>
      </div>
    {:else}
      <span class="t num">Depth {view.d.depth + 1} at {shortWords(view.d.nextThreshold)} {NOTES}{view.round}</span>
      <div class="bar"><i style="transform: scaleX({view.d.progress.toFixed(4)})"></i></div>
    {/if}
  </div>

  <h3>On the way down</h3>
  <div class="track">
    {#each view.d.landmarks as l (l.id)}
      {@const ic = INSTRUMENTS[l.id]}
      <div class="stop" class:done={l.reached}>
        <span class="si" style:background={l.reached ? ic.color : undefined} style:color={l.reached ? ic.ink : undefined}><Icon name={l.reached ? ic.icon : 'lock'} size={22} stroke={2.2} /></span>
        <span class="body">
          <span class="t">{ic.name}</span>
          <span class="s num">{l.reached ? 'Unlocked' : `Depth ${l.depth}`}</span>
        </span>
        {#if l.reached}<span class="ok"><Icon name="check" size={18} stroke={3} /></span>{/if}
      </div>
    {/each}
  </div>

  {#if view.d.depth >= G.DESCENT.perseus && !view.e.ended}
    <h3>The final chord</h3>
    <div class="final">
      <div class="check" class:done={view.e.checks[0].done}><Icon name={view.e.checks[0].done ? 'check' : 'lock'} size={18} stroke={3} /> Reach depth {G.DESCENT.perseus}</div>
      <div class="check" class:done={view.firstOwned}><Icon name={view.firstOwned ? 'check' : 'lock'} size={18} stroke={3} /> Own a {INSTRUMENTS.first.name}</div>
      <div class="check" class:done={view.e.checks[2].done && view.e.checks[3].done}>
        <Icon name={view.e.checks[2].done && view.e.checks[3].done ? 'check' : 'lock'} size={18} stroke={3} /> Tune everything to Full harmony
      </div>
      {#if view.e.ready}
        <button class="btn btn-green" type="button" onclick={() => game.openSheet('ending')} use:press={{ scale: 0.97 }}>Play the final chord</button>
      {:else if view.firstOwned}
        <button class="btn btn-grey" type="button" onclick={tuneFinal} use:press={{ scale: 0.97 }}>Tune for the final chord</button>
        {#if view.e.missing.length}<p class="miss num">{view.e.missing.length} notes still missing</p>{/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .head {
    padding: 6px 6px 10px;
  }
  h2 {
    font-size: 22px;
    font-weight: 600;
  }
  h3 {
    margin: 18px 6px 6px;
    font-size: 15px;
    font-weight: 600;
    color: var(--label-2);
  }
  .hero {
    display: flex;
    gap: 14px;
    align-items: center;
    margin: 0 4px;
    padding: 16px;
    border-radius: 20px;
    background:
      radial-gradient(120% 140% at 0% 0%, rgb(157 192 242 / 0.18), rgb(157 192 242 / 0) 60%),
      var(--card-2);
    box-shadow: inset 0 0 0 0.5px rgb(157 192 242 / 0.30);
    color: var(--text);
  }
  .hi {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 14px;
    background: rgb(157 192 242 / 0.16);
    color: #b8d0f5;
    flex: none;
  }
  .body {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .k {
    font-size: 13px;
    font-weight: 650;
    opacity: 0.8;
  }
  .big {
    font-size: 32px;
    font-weight: 600;
    line-height: 1.1;
  }
  .hero .s {
    font-size: 14px;
    font-weight: 650;
    color: rgb(255 255 255 / 0.88);
  }
  .next {
    margin: 10px 4px 0;
    padding: 14px;
    border-radius: 18px;
    background: var(--card-2);
  }
  .next .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .t {
    font-size: 16px;
    font-weight: 600;
  }
  .go {
    min-height: 44px;
    flex: none;
  }
  .bar {
    margin-top: 10px;
    height: 8px;
    border-radius: 4px;
    background: var(--sep);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--gem);
    transform-origin: 0 0;
  }
  .track {
    display: flex;
    flex-direction: column;
  }
  .stop {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    column-gap: 12px;
    align-items: center;
    padding: 8px 6px;
  }
  .si {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--card-2);
    color: var(--label-3);
  }
  .done .si {
    color: #b8d0f5;
  }
  .s {
    font-size: 13px;
    color: var(--label-2);
  }
  .ok {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: rgb(242 196 109 / 0.14);
    color: var(--accent);
  }
  .final {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0 4px;
    padding: 14px;
    border-radius: 18px;
    background: rgb(255 69 58 / 0.08);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 650;
    color: var(--label-2);
  }
  .check.done {
    color: var(--accent);
  }
  .miss {
    font-size: 13px;
    font-weight: 600;
    color: var(--label-2);
    text-align: center;
  }
</style>
