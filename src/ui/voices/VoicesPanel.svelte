<script lang="ts">
  // The Voices panel (DESIGN 5.6-5.8, 13.5, 13.7): the list head with the buy amount, earlier
  // movements folded to one row each, this movement's voices and its teaser, the next movement
  // as the Rest's checklist, and the ring-out (or descend) entry at the foot.
  import { onMount } from 'svelte';
  import * as G from '../../game';
  import { game, type BuyAmountUI } from '../game.svelte';
  import { count, countText, num, roman } from '../format';
  import { frameRates } from '../loop';
  import { press } from '../motion/actions';
  import { SpringValue } from '../motion/spring';
  import { isReduced } from '../motion/reduced';
  import Segmented from '../shell/Segmented.svelte';
  import Switch from '../settings/Switch.svelte';
  import VoiceRow from './VoiceRow.svelte';
  import { MOVEMENTS } from './copy';
  import { HANDS, autoOn, ownsAuto } from './auto';

  type M = 1 | 2 | 3;
  const TITLES: Record<M, string> = { 1: 'The workshop', 2: 'The Earth', 3: 'The sky' };
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

  const movement = $derived.by(() => {
    game.v;
    return game.s.movement as M;
  });

  // Per-frame rates, computed once by the loop and shared by every row.
  const rates = $derived.by(() => {
    game.v;
    return frameRates();
  });

  // Which rows exist (ids only, so rows are not rebuilt each frame).
  const ids = $derived.by(() => {
    game.v;
    const s = game.s;
    const out: Record<M, G.VoiceId[]> = { 1: [], 2: [], 3: [] };
    let teaser = false;
    for (const def of G.VOICES) {
      const m = def.movement as M;
      if (m > s.movement) break;
      if (s.voices[def.id].revealed) out[m].push(def.id);
      else if (!teaser && m === s.movement) {
        out[m].push(def.id);
        teaser = true;
      }
    }
    return out;
  });
  const idsKey = $derived(JSON.stringify(ids));
  const rowIds = $derived.by(() => {
    idsKey;
    return ids;
  });

  const heard = $derived.by(() => {
    game.v;
    let n = 0;
    for (const def of G.VOICES) if (game.s.voices[def.id].revealed) n++;
    return n;
  });

  // Rows present on first render do not animate in; rows that appear later open with the reveal spring.
  const initial = new Set<string>();
  let mounted = false;
  onMount(() => {
    mounted = true;
  });
  function isLate(id: string): boolean {
    if (!mounted) {
      initial.add(id);
      return false;
    }
    return !initial.has(id);
  }

  // ---- Buy amount (5.6): ×1, ×10, Max; B cycles.
  const AMOUNTS: { value: BuyAmountUI; label: string }[] = [
    { value: 1, label: '×1' },
    { value: 10, label: '×10' },
    { value: 'max', label: 'Max' },
  ];
  function setAmount(v: BuyAmountUI) {
    game.ui.buyAmount = v;
  }
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'b' && e.key !== 'B') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (game.ui.sheet || game.ui.settingsOpen || game.ui.ceremony || game.ui.intro) return;
      const i = AMOUNTS.findIndex((a) => a.value === game.ui.buyAmount);
      game.ui.buyAmount = AMOUNTS[(i + 1) % AMOUNTS.length].value;
      game.announce(`Buy amount: ${AMOUNTS[(i + 1) % AMOUNTS.length].label.replace('×', 'times ')}.`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- The hands for this movement (13.1): a mini switch beside the buy amount, once owned.
  const hands = $derived.by(() => {
    game.v;
    const h = HANDS[movement];
    return ownsAuto(game.s, h.key) ? { ...h, on: autoOn(game.s, h.key) } : null;
  });
  function setHands(on: boolean) {
    if (!hands) return;
    const key = hands.key;
    game.act((s) => G.setAuto(s, key, on));
  }

  // ---- Earlier movements fold (13.7).
  let open = $state<Record<number, boolean>>({});
  const folds = $derived.by(() => {
    game.v;
    const out: { m: M; line: string; aria: string }[] = [];
    for (let m = 1 as M; m < movement; m = (m + 1) as M) {
      const list = rowIds[m];
      let owned = 0;
      let rate = 0;
      for (const id of list) {
        owned += game.s.voices[id].owned;
        rate += rates.voices[id] ?? 0;
      }
      const share = rates.voiceTotal > 0 ? rate / rates.voiceTotal : 0;
      const pct = share > 0 && share < 0.01 ? 'under 1 %' : `${Math.round(share * 100)} %`;
      const h = HANDS[m];
      const handsLine = autoOn(game.s, h.key) ? ` ${h.name} keep buying them.` : '';
      const voices = `${WORDS[list.length] ?? list.length} voice${list.length === 1 ? '' : 's'}`;
      out.push({
        m,
        line: `${voices}, ${count(owned)} owned, ${pct} of the hum.${handsLine}`,
        aria: `${roman(m)}. ${TITLES[m]}. ${voices}, ${countText(owned)} owned.`,
      });
    }
    return out;
  });

  // ---- The next movement: the Rest's checklist (13.5). Further movements: one locked row (5.7).
  const rest = $derived.by(() => {
    game.v;
    if (movement === 3) return null;
    const pv = G.prestigeView(game.s);
    const r = pv.rest;
    if (!r) return null;
    const items: { html: string; done: boolean; progress?: number }[] = [];
    if (r.capture) {
      const ph = G.PHENOMENA.find((p) => p.id === r.capture);
      items.push({ html: `Record ${ph ? ph.name.toLowerCase() : 'it'}`, done: (game.s.captures[r.capture] ?? 0) >= 1 });
    }
    const vname = G.VOICE_BY_ID[r.voice].name;
    const article = /^The /.test(vname) ? vname.replace(/^The /, 'the ') : `a ${vname.toLowerCase()}`;
    items.push({ html: `Own ${article}`, done: game.s.voices[r.voice].owned >= 1 });
    const earned = game.s.runEarned >= r.runEarned;
    items.push({ html: `Earn ${num(r.runEarned)} in one run`, done: earned, progress: earned ? undefined : r.progress });
    const next = (movement + 1) as M;
    // In the workshop the checklist waits until it means something (the bell has been heard, or
    // the player has rung out once); before that the movement's one-line teaser is enough.
    // On Earth it is the movement's whole goal, so it shows from the start.
    const near = movement !== 1 || game.s.voices[r.voice].revealed || game.s.stats.ringOuts > 0;
    return {
      next,
      ready: pv.canRest,
      near,
      items,
      readyLine: movement === 1 ? 'The workshop can rest. The Earth is next.' : 'The Earth can rest. The sky is next.',
    };
  });
  const further = $derived(movement === 1 ? [3 as const] : []);

  // ---- The foot: descend (when possible) or ring out (5.8, 13.4).
  const foot = $derived.by(() => {
    game.v;
    const pv = G.prestigeView(game.s);
    if (movement === 3) {
      const d = G.depthView(game.s);
      if (d.canDescend) {
        const oct = d.reachable - d.depth;
        return {
          kind: 'descend' as const,
          title: `+${count(pv.ringOutGain)} overtones and ${oct} octave${oct === 1 ? '' : 's'}`,
          sub: `The fundamental drops to ${d.reachable} octaves below middle C.`,
          button: `Descend ${oct} octave${oct === 1 ? '' : 's'}`,
        };
      }
    }
    if (!pv.canRingOut) return null;
    const n = pv.ringOutGain;
    return {
      kind: 'ringOut' as const,
      title: `${count(n)} overtone${n === 1 ? ' is' : 's are'} ready`,
      sub: 'Every voice falls silent. Figures, chords and overtones stay.',
      button: 'Let it ring out',
    };
  });

  function openFoot() {
    if (!foot) return;
    game.openSheet(foot.kind);
  }

  // Fold rows open with the reveal spring.
  function foldOpen(node: HTMLElement) {
    if (isReduced()) return;
    const h = node.scrollHeight;
    node.style.height = '0px';
    node.style.overflow = 'hidden';
    const s = new SpringValue(0, 'reveal', (x) => (node.style.height = `${Math.max(0, x).toFixed(2)}px`), 0.05);
    s.to(h, {
      onRest: () => {
        node.style.height = '';
        node.style.overflow = '';
      },
    });
    return { destroy: () => s.stop() };
  }
</script>

<div class="voices-panel">
  <div class="list-head">
    <p class="heard"><span class="num">{heard}</span> of <span class="num">{G.VOICES.length}</span> voices heard</p>
    <div class="head-right">
      {#if hands}
        <Switch
          mini
          showLabel
          label={hands.on ? `${hands.name} on` : hands.name}
          checked={hands.on}
          onchange={setHands}
        />
      {/if}
      <div class="amount">
        <Segmented
          items={AMOUNTS.map((a) => ({ value: a.value, label: a.label }))}
          value={game.ui.buyAmount}
          onselect={setAmount}
          role="group"
          label="Buy amount"
          size="small"
        />
      </div>
    </div>
  </div>

  <div class="list">
    {#each folds as f (f.m)}
      <div class="locked is-fold">
        <button
          class="locked-btn"
          type="button"
          aria-expanded={!!open[f.m]}
          aria-label={f.aria}
          onclick={() => (open[f.m] = !open[f.m])}
        >
          <span class="lk-num">{roman(f.m)}</span>
          <span class="lk-name">{TITLES[f.m]}</span>
          <span class="lk-sub num">{@html f.line}</span>
        </button>
      </div>
      {#if open[f.m]}
        <div class="group" role="list" aria-label="{TITLES[f.m]} voices" use:foldOpen>
          {#each rowIds[f.m] as id (id)}
            <VoiceRow {id} {rates} amount={game.ui.buyAmount} reveal={false} />
          {/each}
        </div>
      {/if}
    {/each}

    {#if folds.length > 0 && movement > 1}
      <!-- With earlier movements folded above, this movement's voices get a heading of their own. -->
      <div class="locked is-fold is-head">
        <h3 class="locked-btn">
          <span class="lk-num">{roman(movement)}</span>
          <span class="lk-name">{TITLES[movement]}</span>
          <span class="lk-sub">{MOVEMENTS[movement as 2 | 3].line}</span>
        </h3>
      </div>
    {/if}
    <div class="group" role="list" aria-label="{TITLES[movement]} voices">
      {#each rowIds[movement] as id (id)}
        <VoiceRow {id} {rates} amount={game.ui.buyAmount} reveal={isLate(id)} />
      {/each}
    </div>

    {#if rest}
      <div class="locked rest" class:is-ready={rest.ready}>
        <div class="rest-head">
          <span class="lk-num">{roman(rest.next)}</span>
          <div class="rest-main">
            <p class="lk-name">{TITLES[rest.next]}</p>
            {#if rest.ready}
              <p class="lk-sub rest-line">{rest.readyLine}</p>
            {:else}
              <p class="lk-sub">{MOVEMENTS[rest.next as 2 | 3].line}</p>
            {/if}
          </div>
          {#if rest.ready}
            <button class="btn-lamp rest-btn" type="button" onclick={() => game.openSheet('rest')} use:press={{ scale: 0.97 }}
              >Rest</button
            >
          {/if}
        </div>
        {#if !rest.ready && rest.near}
          <ul class="checks">
            {#each rest.items as c, i (i)}
              <li class:done={c.done}>
                <svg class="mark" viewBox="0 0 14 14" aria-hidden="true">
                  {#if c.done}
                    <path d="M3 7.4 5.9 10.2 11.2 3.9" />
                  {:else}
                    <circle cx="7" cy="7" r="4.6" />
                  {/if}
                </svg>
                <span class="c-text num">{@html c.html}<span class="sr">{c.done ? ', done' : ', not yet'}</span></span>
                {#if c.progress !== undefined}
                  <span class="c-line" aria-hidden="true"><i style="transform: scaleX({c.progress.toFixed(4)})"></i></span>
                  <span class="c-pct num">{Math.floor(c.progress * 100)} %</span>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}

    {#each further as m (m)}
      <div class="locked">
        <div class="locked-btn">
          <span class="lk-num">{roman(m)}</span>
          <span class="lk-name">{TITLES[m]}</span>
          <span class="lk-sub">{MOVEMENTS[m].line}</span>
        </div>
      </div>
    {/each}
  </div>

  {#if foot}
    <div class="ring-out" class:is-descend={foot.kind === 'descend'}>
      <div>
        <p class="ro-title num">{@html foot.title}</p>
        <p class="ro-sub">{foot.sub}</p>
      </div>
      <button class="btn-bronze" type="button" onclick={openFoot} use:press={{ scale: 0.97 }}>{foot.button}</button>
    </div>
  {/if}
</div>

<style>
  .voices-panel {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-top: 26px;
    margin-bottom: 8px;
  }
  .heard {
    color: var(--c-text-muted);
    font-size: var(--t-small);
    letter-spacing: var(--track-small);
    white-space: nowrap;
  }
  .head-right {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .amount {
    width: 168px;
  }
  .list {
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    /* room for the lit row fill to bleed past the column edges */
    margin: 0 -14px;
    padding: 0 14px 12px;
    scrollbar-gutter: stable;
    mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent);
  }
  .group {
    position: relative;
  }
  .group :global(.voice + .voice::before) {
    content: '';
    position: absolute;
    top: 0;
    left: 48px;
    right: 0;
    height: 1px;
    background: var(--c-rule);
    transition: opacity 160ms linear;
  }
  .group :global(.voice:hover::before),
  .group :global(.voice:hover + .voice::before) {
    opacity: 0;
  }

  .locked {
    position: relative;
    margin-top: 14px;
  }
  .locked::before {
    content: '';
    position: absolute;
    top: 0;
    left: 48px;
    right: 0;
    height: 1px;
    background: var(--c-rule);
  }
  .locked-btn {
    display: grid;
    grid-template-columns: 38px 1fr;
    column-gap: 10px;
    padding: 14px 0 9px;
    color: var(--c-locked);
    width: 100%;
    text-align: left;
  }
  .lk-num {
    grid-row: 1 / span 2;
    font-family: var(--font-serif);
    font-size: 19px;
    text-align: center;
    align-self: center;
  }
  .lk-name {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-name);
    line-height: 1.2;
  }
  .lk-sub {
    font-size: 13px;
    margin-top: 3px;
    letter-spacing: var(--track-small);
  }
  .is-fold {
    margin-top: 0;
  }
  .is-fold + .is-fold::before {
    display: block;
  }
  .is-fold:first-child::before {
    display: none;
  }
  .is-fold .locked-btn {
    color: var(--c-text);
    border-radius: var(--r-row);
    transition: background-color 160ms linear;
  }
  .is-fold .lk-num,
  .is-fold .lk-sub {
    color: var(--c-text-muted);
  }
  .is-fold .locked-btn:hover {
    background: var(--c-surface);
  }
  .is-fold + .group {
    margin-bottom: 6px;
  }
  .is-head .locked-btn {
    font: inherit;
    margin: 0;
  }
  .is-head .lk-num {
    color: var(--c-text-muted);
  }

  /* The Rest (13.5): the next movement as a destination with its checklist. */
  .rest-head {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) auto;
    column-gap: 10px;
    align-items: center;
    padding: 14px 0 6px;
    color: var(--c-locked);
  }
  .rest-head .lk-num {
    grid-row: auto;
  }
  .rest .lk-name {
    transition: color 900ms linear;
  }
  .rest.is-ready .lk-name {
    color: var(--c-new);
  }
  .rest.is-ready .rest-line {
    color: var(--c-text);
  }
  .rest-btn {
    padding: 0 26px;
  }
  .checks {
    list-style: none;
    margin: 0;
    padding: 0 0 6px 48px;
  }
  .checks li {
    display: grid;
    grid-template-columns: 14px auto minmax(40px, 1fr) auto;
    align-items: center;
    column-gap: 10px;
    min-height: 28px;
    font-size: 14px;
    color: var(--c-text-muted);
  }
  .checks li.done .c-text {
    color: var(--c-text);
  }
  .mark {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: var(--c-locked);
    stroke-width: 1.2;
  }
  .done .mark {
    stroke: var(--lamp);
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .c-text {
    white-space: nowrap;
  }
  .c-line {
    position: relative;
    height: 2px;
    background: var(--c-rule);
    border-radius: 1px;
    overflow: hidden;
  }
  .c-line i {
    position: absolute;
    inset: 0;
    background: var(--lamp);
    transform-origin: 0 0;
  }
  .c-pct {
    font-size: 13px;
    color: var(--c-text-muted);
    min-width: 3.2em;
    text-align: right;
  }
  .checks li:not(:has(.c-line)) .c-text {
    grid-column: 2 / -1;
  }

  .ring-out {
    margin-top: auto;
    padding-top: 12px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 20px;
    min-height: 56px;
  }
  .ro-title {
    font-weight: var(--w-medium);
    color: var(--c-overtone);
    font-size: 15px;
  }
  .ro-sub {
    font-size: 13px;
    color: var(--c-text-muted);
    margin-top: 3px;
    letter-spacing: var(--track-small);
  }

  :global(.is-phone) .list-head {
    margin-top: 26px;
  }
  :global(.is-phone) .amount {
    width: 150px;
  }
  :global(.is-phone) .head-right {
    gap: 10px;
  }
  :global(.is-phone) .list {
    overflow: visible;
    margin: 0;
    padding: 0;
    mask-image: none;
  }
  :global(.is-phone) .ring-out {
    margin-top: 18px;
  }
  :global(.is-phone) .group :global(.voice + .voice::before),
  :global(.is-phone) .locked::before {
    left: 38px;
  }
  :global(.is-phone) .locked-btn,
  :global(.is-phone) .rest-head {
    grid-template-columns: 30px minmax(0, 1fr) auto;
    column-gap: 8px;
  }
  :global(.is-phone) .locked-btn {
    grid-template-columns: 30px 1fr;
  }
  :global(.is-phone) .checks {
    padding-left: 38px;
  }
</style>
