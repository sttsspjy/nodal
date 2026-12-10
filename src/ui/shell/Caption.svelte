<script lang="ts">
  // Plate caption (DESIGN 5.2): the mode, the chord, and the mode control. The first session
  // shows one muted line instead: how to bow. A chord found is announced here, in lamp, for 4 s.
  import { onMount } from 'svelte';
  import * as G from '../../game';
  import { game } from '../game.svelte';
  import { figureLabelHtml, mult, ratioLabel, multText } from '../format';
  import { SpringValue } from '../motion/spring';
  import ModeButton from './ModeButton.svelte';
  import { SOUND_LOCKED } from '../bridge/audio';
  import { press } from '../motion/actions';

  const showHint = $derived(!game.ui.bowHintDone);

  // The bow arm (DESIGN 13.7): "Bow arm at 45 %" joins the caption's muted line.
  const arm = $derived.by(() => {
    game.v;
    return G.bowView(game.s).arm;
  });
  const armText = $derived(arm > 0 ? `Bow arm at ${Math.round(arm * 100)}%` : '');

  // The ending (DESIGN 13.6): the mode button's slot becomes "Sound the first note".
  const endingReady = $derived.by(() => {
    game.v;
    return !game.s.ended && G.endingReady(game.s);
  });

  const mode = $derived.by(() => {
    game.v;
    return G.modeView(game.s);
  });
  const modeTitle = $derived(`Mode ${figureLabelHtml(mode.figure)}`);
  const modeSub = $derived(`Figure ${mode.mode + 1}.` + (mode.total > 1.0001 ? ` Everything ${mult(mode.total)}` : ''));

  // The chord: a named chord held right now, or just its ratio.
  const chord = $derived.by(() => {
    game.v;
    const c = G.chordView(game.s);
    if (c.integers.length < 2) return null;
    let name = '';
    let best = 0;
    for (const id of c.held) {
      const def = c.chords.find((x) => x.id === id);
      if (def && def.ints.length >= best) {
        best = def.ints.length;
        name = def.name;
      }
    }
    const m = c.consonanceMult * c.heldMult;
    return { name, ratio: ratioLabel(c.integers), long: c.integers.length > 5, mult: m, key: `${name}|${c.label}|${m.toFixed(3)}` };
  });

  // ---- The mode label changes 300 ms after the purchase, with the mode spring (DESIGN 6.3).
  let shown = $state({ title: '', sub: '' });
  let prev = $state({ title: '', sub: '' });
  let changeTimer = 0;
  let labelEl: HTMLDivElement | undefined = $state();
  let anim: SpringValue | null = null;

  $effect(() => {
    const next = { title: modeTitle, sub: modeSub };
    if (!shown.title) {
      shown = next;
      return;
    }
    if (next.title === shown.title) {
      if (next.sub !== shown.sub) shown = next;
      return;
    }
    clearTimeout(changeTimer);
    changeTimer = window.setTimeout(() => {
      prev = shown;
      shown = next;
      anim ??= new SpringValue(1, 'mode', (p) => labelEl?.style.setProperty('--p', p.toFixed(4)), 1e-3);
      anim.snap(0);
      anim.to(1);
    }, 300);
  });

  // ---- Chord discovered: the name in lamp for 4 s, then back to ink.
  let lit = $state(false);
  let litTimer = 0;
  // ---- A first capture (DESIGN 13.3) takes the mode and chord blocks for 6 s.
  let capture = $state<{ title: string; sub: string } | null>(null);
  let captureTimer = 0;
  onMount(() => {
    const off = game.on((e) => {
      if (e.type === 'stationCapture' && e.firstTime) {
        const ph = G.PHENOMENA.find((p) => p.id === e.phenomenon);
        const voice = ph ? G.VOICE_BY_ID[(ph as unknown as { voice: G.VoiceId }).voice] : null;
        capture = {
          title: `Recorded: ${e.detail}`,
          sub: voice ? `${voice.name} is now a voice.` : `${ph?.name ?? 'A new sound'} is recorded.`,
        };
        clearTimeout(captureTimer);
        captureTimer = window.setTimeout(() => (capture = null), 6000);
        game.announce(`${capture.title}. ${capture.sub}`);
        return;
      }
      if (e.type === 'chordDiscovered' && !game.catchingUp) {
        lit = true;
        clearTimeout(litTimer);
        litTimer = window.setTimeout(() => (lit = false), 4000);
        const c = G.chordView(game.s);
        game.announce(`Found a chord: ${e.name.toLowerCase()}. Everything times ${multText(c.consonanceMult * c.heldMult).slice(1)}.`);
      }
    });
    return () => {
      off();
      clearTimeout(litTimer);
      clearTimeout(captureTimer);
      clearTimeout(changeTimer);
      anim?.stop();
    };
  });

  const override = $derived(game.ui.captionOverride ?? (capture ? { ...capture, lamp: true } : null));
  const notice = $derived(game.ui.notice);
  const soundLocked = $derived(game.ui.soundOn && !game.ui.audioReady);
</script>

{#snippet control()}
  {#if endingReady}
    <button class="first-note" type="button" onclick={() => game.openSheet('ending')} use:press={{ scale: 0.97 }}
      >Sound the first note</button
    >
  {:else}
    <ModeButton />
  {/if}
{/snippet}

<div class="caption" class:is-hint={showHint}>
  {#if showHint}
    <p class="hint">Hold on the plate to bow it. Space works too.</p>
  {:else if override}
    <div class="cap-override" data-anchor="caption-override">
      <p class="cap-title" class:is-lamp={override.lamp}>{override.title}</p>
      {#if override.sub}<p class="cap-sub">{override.sub}</p>{/if}
    </div>
    {@render control()}
  {:else}
    <div class="cap-mode" bind:this={labelEl}>
      <div class="label-stack">
        {#if prev.title && prev.title !== shown.title}
          <div class="label old" aria-hidden="true">
            <p class="cap-title num">{@html prev.title}</p>
            <p class="cap-sub">{@html prev.sub}</p>
          </div>
        {/if}
        <div class="label new">
          <p class="cap-title num">{@html shown.title}</p>
          <p class="cap-sub">{@html shown.sub}</p>
        </div>
      </div>
    </div>
    {#if chord}
      <div class="cap-chord" class:is-lit={lit} class:is-long={chord.long}>
        {#if chord.name}
          <p class="cap-title chord-name">{chord.name}</p>
          <p class="cap-sub"><span class="ratio">{chord.ratio}</span>&ensp;<span>Everything {@html mult(chord.mult)}{#if armText}.{/if}</span>{#if armText}{' '}<span>{armText}</span>{/if}</p>
        {:else}
          <p class="cap-title ratio chord-ratio">{chord.ratio}</p>
          <p class="cap-sub"><span>Everything {@html mult(chord.mult)}{#if armText}.{/if}</span>{#if armText}{' '}<span>{armText}</span>{/if}</p>
        {/if}
      </div>
    {:else if armText}
      <div class="cap-chord"><p class="cap-title">&nbsp;</p><p class="cap-sub">{armText}</p></div>
    {:else}
      <div></div>
    {/if}
    {@render control()}
  {/if}
  {#if notice || (soundLocked && !showHint)}
    <p class="notice" role="status">{notice ?? SOUND_LOCKED}</p>
  {/if}
</div>

<style>
  .caption {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    column-gap: 40px;
    align-items: center;
    align-self: end;
    min-height: 56px;
    position: relative;
  }
  .caption.is-hint {
    grid-template-columns: minmax(0, 1fr);
  }
  .hint {
    font-size: var(--t-body);
    color: var(--c-text-muted);
  }
  .label-stack {
    display: grid;
  }
  .label {
    grid-area: 1 / 1;
  }
  .label.old {
    opacity: calc(1 - var(--p, 1));
    transform: translateY(calc(var(--p, 1) * -6px));
  }
  .label.new {
    opacity: var(--p, 1);
    transform: translateY(calc((1 - var(--p, 1)) * 6px));
  }
  .cap-title.num {
    font-variant-numeric: lining-nums;
  }
  .chord-name {
    font-style: italic;
    transition: color 1200ms linear;
  }
  .chord-ratio {
    font-style: normal;
  }
  .cap-chord.is-lit .chord-name,
  .cap-chord.is-lit .chord-ratio {
    color: var(--c-new);
    transition: color 200ms linear;
  }
  .cap-chord {
    min-width: 0;
    overflow: hidden;
  }
  .cap-chord .ratio {
    color: var(--c-text);
  }
  .cap-chord .cap-sub :global(span) {
    white-space: nowrap;
  }
  .cap-chord .cap-sub .ratio {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: bottom;
  }
  .cap-override {
    grid-column: span 2;
    animation: cap-in var(--dur-reveal) var(--ease-reveal) both;
  }
  .cap-override .cap-title {
    font-style: italic;
    font-size: 17px;
  }
  .cap-override .cap-title.is-lamp {
    color: var(--c-new);
  }
  @keyframes cap-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  .first-note {
    justify-self: end;
    height: 56px;
    padding: 0 26px;
    border-radius: var(--r-control);
    background: var(--lamp);
    color: var(--room);
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 19px;
  }
  .notice {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 6px);
    font-size: 13px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
  }

  :global(.is-phone) .caption {
    order: 4;
    margin-top: 18px;
    grid-template-columns: 1fr 1fr;
    row-gap: 14px;
    column-gap: 16px;
    align-self: stretch;
    align-items: start;
  }
  :global(.is-phone) .caption.is-hint {
    grid-template-columns: 1fr;
  }
  :global(.is-phone) .cap-chord.is-long {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  :global(.is-phone) .cap-title {
    font-size: 17px;
  }
  :global(.is-phone) .cap-sub {
    font-size: 13px;
  }
  :global(.is-phone) .cap-override {
    grid-column: 1 / -1;
  }
  :global(.is-phone) .first-note {
    grid-column: 1 / -1;
    justify-self: stretch;
  }
  :global(.is-phone) .notice {
    position: static;
    grid-column: 1 / -1;
    margin-top: -4px;
  }
</style>
