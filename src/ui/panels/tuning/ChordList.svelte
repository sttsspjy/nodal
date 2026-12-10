<script lang="ts">
  // The twenty named chords (DESIGN.md 13.2), in the engine's order so every chord keeps its
  // place as the list fills in. A chord you can build but have not found shows its hint, not its
  // name: finding it is the reward, and the row turning from hint to name is the announcement.
  import { slide } from 'svelte/transition';
  import type { ChordListEntry } from '../../../game';
  import { multText, numberWord } from '../shared/format';
  import { springEase, springDuration } from '../shared/ease';
  import { tokenSpring } from '../shared/spring';

  let { chords, lit, reduced = false }: { chords: ChordListEntry[]; lit: Set<string>; reduced?: boolean } = $props();

  const found = $derived(chords.filter((c) => c.found).length);
  const rows = $derived(chords.filter((c) => c.id !== 'series' && (c.found || c.formable)));
  const unreachable = $derived(chords.filter((c) => c.id !== 'series' && !c.found && !c.formable).length);
  const series = $derived(chords.find((c) => c.id === 'series'));

  const reveal = tokenSpring('reveal');
  const ease = springEase(reveal);
  const dur = springDuration(reveal);

  function ratioText(c: ChordListEntry, known: boolean): string {
    const parts = known ? c.ints.map(String) : c.ints.map(() => '?');
    if (parts.length > 5) return `${parts[0]} : ${parts[1]} : … : ${parts[parts.length - 1]}`;
    return parts.join(' : ');
  }

  function spoken(c: ChordListEntry): string {
    if (c.found) {
      return `${c.name}, ${c.ints.join(' to ')}. Found, everything ${multText(c.foundBonus).replace('×', 'times ')}${c.held ? `, and ${multText(c.heldBonus).replace('×', 'times ')} while it sounds. Sounding now` : ''}.`;
    }
    return `Not found yet, a chord of ${numberWord(c.ints.length)} notes. ${c.hint}`;
  }
</script>

<section class="chords" aria-labelledby="chords-title">
  <header class="head">
    <h3 class="title" id="chords-title">Chords</h3>
    <p class="count"><span class="nd-num">{found} of {chords.length}</span> found</p>
  </header>
  <ul class="list">
    {#each rows as c (c.id)}
      <li
        class="row"
        class:held={c.held}
        class:found={c.found}
        class:hint={!c.found}
        class:fresh={c.found && lit.has(c.id)}
        transition:slide={{ duration: reduced ? 0 : dur, easing: ease }}
      >
        <span class="mark" aria-hidden="true"></span>
        <span class="text">{c.found ? c.name : c.hint}</span>
        <span class="ratio" aria-hidden="true">{ratioText(c, c.found)}</span>
        <span class="bonus nd-num" aria-hidden="true">
          {multText(c.foundBonus)}{#if c.held}<span class="sep">&nbsp;·&nbsp;</span>{multText(c.heldBonus)}{/if}
        </span>
        <span class="sr">{spoken(c)}</span>
      </li>
    {/each}
  </ul>
  {#if unreachable > 0}
    <p class="more">{unreachable === 1 ? 'One more chord needs' : `${unreachable} more chords need`} notes you have not unlocked.</p>
  {/if}
  {#if series}
    <div class="series-wrap">
      <div class="row series" class:held={series.held} class:found={series.found} class:hint={!series.found}
           class:unreachable={!series.found && !series.formable} class:fresh={series.found && lit.has(series.id)}>
        <span class="mark" aria-hidden="true"></span>
        <span class="text">
          {#if series.found}{series.name}{:else if series.formable}{series.hint}{:else}The last chord. Play it over the first sound.{/if}
          {#if !series.found && series.formable}<span class="last">The last chord. Play it over the first sound.</span>{/if}
        </span>
        <span class="ratio" aria-hidden="true">{ratioText(series, series.found)}</span>
        <span class="bonus nd-num" aria-hidden="true">
          {multText(series.foundBonus)}{#if series.held}<span class="sep">&nbsp;·&nbsp;</span>{multText(series.heldBonus)}{/if}
        </span>
        <span class="sr">{spoken(series)}</span>
      </div>
    </div>
  {/if}
</section>

<style>
  .chords { margin-top: 30px; }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin-bottom: 8px; }
  .title {
    margin: 0;
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-name);
    line-height: 1.2;
  }
  .count { margin: 0; font-size: var(--t-small); color: var(--c-text-muted); letter-spacing: var(--track-small); }
  .list { list-style: none; margin: 0; padding: 0; }
  .row {
    position: relative;
    display: grid;
    grid-template-columns: 10px minmax(0, 1fr) 92px 86px;
    column-gap: 10px;
    align-items: baseline;
    min-height: 34px;
    padding: 8px 0 7px;
    border-top: 1px solid var(--c-rule);
  }
  .mark {
    align-self: center;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    margin-left: 1px;
  }
  .text {
    font-family: var(--font-serif);
    font-size: 15px;
    line-height: 1.3;
    min-width: 0;
    transition: color 1200ms linear;
  }
  .ratio {
    font-family: var(--font-serif);
    font-size: 14px;
    font-variant-numeric: lining-nums;
    color: var(--c-text-muted);
    white-space: nowrap;
    text-align: right;
  }
  .bonus {
    font-size: 13px;
    text-align: right;
    color: var(--c-text-muted);
    white-space: nowrap;
  }
  .sep { color: inherit; opacity: 0.6; }

  .held .mark { background: var(--lamp); }
  .held .text, .held .ratio, .held .bonus { color: var(--lamp); }
  .fresh .mark { background: var(--c-new); }
  .fresh .text { color: var(--c-new); }

  .hint .mark { box-shadow: inset 0 0 0 1px var(--c-locked); }
  .hint .text { font-style: italic; font-size: 14px; color: var(--c-text-muted); }
  .hint .ratio, .hint .bonus { color: var(--c-locked); }

  .more {
    margin: 0;
    padding: 9px 0 8px 20px;
    border-top: 1px solid var(--c-rule);
    font-size: 13px;
    color: var(--c-locked);
    letter-spacing: var(--track-small);
  }
  .series-wrap { margin-top: 14px; }
  .series { border-top-color: var(--c-rule); }
  .series .last { display: block; font-family: var(--font-sans); font-style: normal; font-size: 12.5px; color: var(--c-text-muted); margin-top: 2px; letter-spacing: var(--track-small); }
  .unreachable .text { font-style: normal; font-family: var(--font-sans); font-size: 13px; color: var(--c-locked); letter-spacing: var(--track-small); }
  .unreachable .mark { box-shadow: none; }

  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  @media (max-width: 640px) {
    .row { grid-template-columns: 10px minmax(0, 1fr) auto auto; column-gap: 8px; }
    .ratio { font-size: 13px; }
    .bonus { font-size: 12.5px; min-width: 40px; }
  }
</style>
