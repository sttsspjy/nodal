<script lang="ts">
  // Mics (Stage 2): each mic records one sound. Recordings unlock instruments and boost the one
  // that makes that sound. Drag the mics on the globe onto bright spots to record faster.
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import { INSTRUMENTS, SOUNDS, countStr, signalWord, timeStr, times } from '../copy';
  import Icon from '../Icon.svelte';
  import Toggle from '../Toggle.svelte';

  const view = $derived.by(() => {
    game.v;
    const s = game.s;
    const sv = G.stationsView(s);
    const arrayOwned = G.getMods(s).autos.has('array');
    return { sv, arrayOwned, arrayOn: arrayOwned && s.auto.array !== false, placeable: sv.placeable };
  });
  const available = $derived(view.sv.phenomena.filter((p) => p.available));

  function setTarget(i: number, id: G.PhenomenonId) {
    game.act((s) => G.setStationTarget(s, i, id));
    game.announce(`Mic ${i + 1} now records ${SOUNDS[id].name.toLowerCase()}.`);
  }
  function setArray(on: boolean) {
    game.act((s) => G.setAuto(s, 'array', on));
  }
</script>

<div class="mics">
  <div class="head">
    <h2>Mics</h2>
    {#if view.arrayOwned}
      <label class="auto"><span>Smart mics</span><Toggle checked={view.arrayOn} onchange={setArray} label="Smart mics" /></label>
    {/if}
  </div>

  {#if view.placeable && !view.arrayOn}
    <div class="tip">
      <span class="ti"><Icon name="hand" size={22} stroke={2.4} /></span>
      <span>Drag the mics on the globe onto the <b>bright spots</b> between the lines. Better spot, faster recording.</span>
    </div>
  {/if}

  <div class="stat">
    <span class="num"><b>{countStr(view.sv.recordings)}</b> recordings · all notes {times(view.sv.recordingMult)}</span>
    {#if view.sv.nextStationAt !== null}<span class="num">New mic at {countStr(view.sv.nextStationAt)}</span>{/if}
  </div>

  {#each view.sv.stations as st (st.index)}
    <div class="mic">
      <div class="top">
        <span class="badge"><Icon name="mic" size={20} stroke={2.4} /><i class="num">{st.index + 1}</i></span>
        <span class="body">
          <span class="t">Recording {SOUNDS[st.target].name.toLowerCase()}</span>
          <span class="s num">
            {(view.placeable ? `${signalWord(st.quality)} · ` : '') + (Number.isFinite(st.eta) ? `next in ${timeStr(st.eta)}` : 'not recording')}
          </span>
        </span>
      </div>
      <div class="bar"><i style="transform: scaleX({st.progress.toFixed(4)})"></i></div>
      {#if available.length > 1}
        <div class="pick" role="radiogroup" aria-label="What mic {st.index + 1} records">
          {#each available as p (p.id)}
            <button
              type="button"
              role="radio"
              aria-checked={st.target === p.id}
              class:on={st.target === p.id}
              onclick={() => setTarget(st.index, p.id)}
              use:press={{ scale: 0.95 }}
            >
              <Icon name={SOUNDS[p.id].icon} size={16} stroke={2.4} />
              {SOUNDS[p.id].name}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/each}

  <h3>Sounds</h3>
  {#each view.sv.phenomena as p (p.id)}
    <div class="snd" class:off={!p.available}>
      <span class="si" style:background={p.available ? INSTRUMENTS[p.voice].color : undefined} style:color={p.available ? INSTRUMENTS[p.voice].ink : undefined}>
        <Icon name={p.available ? SOUNDS[p.id].icon : 'lock'} size={20} stroke={2.4} />
      </span>
      <span class="body">
        <span class="t">{SOUNDS[p.id].name}</span>
        <span class="s num">
          {#if p.available}
            {countStr(p.captures)} recorded · {INSTRUMENTS[p.voice].name} {times(p.boost)}
          {:else}
            Needs: {INSTRUMENTS[p.voice].name}
          {/if}
        </span>
      </span>
    </div>
  {/each}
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
  h3 {
    margin: 18px 6px 6px;
    font-size: 15px;
    font-weight: 600;
    color: var(--label-2);
  }
  .auto {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 650;
    font-size: 15px;
    color: var(--label-2);
  }
  .tip {
    display: flex;
    gap: 12px;
    align-items: center;
    margin: 0 4px 10px;
    padding: 12px 14px;
    border-radius: 18px;
    background: rgb(255 159 10 / 0.14);
    font-size: 14px;
    font-weight: 600;
    color: var(--label);
  }
  .ti {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: rgb(95 201 185 / 0.16);
    color: #7fd8ca;
    flex: none;
  }
  .stat {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 0 8px 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--label-2);
  }
  .stat b {
    color: var(--label);
    font-weight: 600;
  }
  .mic {
    margin: 0 4px 8px;
    padding: 12px;
    border-radius: 18px;
    background: var(--card-2);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .badge {
    position: relative;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: rgb(95 201 185 / 0.16);
    color: #7fd8ca;
    flex: none;
  }
  .badge i {
    position: absolute;
    right: -4px;
    top: -4px;
    min-width: 20px;
    height: 20px;
    border-radius: 10px;
    background: #5fc9b9;
    color: #04161a;
    font-style: normal;
    font-size: 11px;
    font-weight: 600;
    display: grid;
    place-items: center;
  }
  .body {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .t {
    font-size: 16px;
    font-weight: 600;
  }
  .s {
    font-size: 13px;
    color: var(--label-2);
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
    background: var(--buy);
    transform-origin: 0 0;
  }
  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
  }
  .pick button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 44px;
    padding: 0 12px;
    border-radius: var(--r-pill);
    background: var(--card-3);
    font-size: 14px;
    font-weight: 650;
    color: var(--label-2);
  }
  .pick button.on {
    background: rgb(95 201 185 / 0.18);
    color: #9be7d9;
  }
  .snd {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    column-gap: 12px;
    align-items: center;
    padding: 8px 6px;
  }
  .si {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: rgb(95 201 185 / 0.14);
    color: #7fd8ca;
  }
  .off .si {
    color: var(--label-3);
  }
  .off .t {
    color: var(--label-2);
  }
</style>
