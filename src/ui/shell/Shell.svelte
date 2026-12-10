<script lang="ts">
  // The shell (DESIGN 4): stage and score. Desktop: the plate on the left at the largest square
  // the window allows, one score column on the right. Phone: one column in the same reading
  // order, the plate docking to the top right as the page scrolls, a tab bar at the foot.
  import { onMount, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import * as G from '../../game';
  import { game, type Tab } from '../game.svelte';
  import { onFrame } from '../loop';
  import { setLook, currentLook, type Look } from '../motion/look';
  import { isReduced } from '../motion/reduced';
  import { setPlateLook } from '../bridge/plate';
  import Stage from './Stage.svelte';
  import Header from './Header.svelte';
  import Readout from './Readout.svelte';
  import Intro from './Intro.svelte';
  import Segmented from './Segmented.svelte';
  import TabBar from './TabBar.svelte';
  import DockBar from './DockBar.svelte';
  import SettingsPanel from '../settings/SettingsPanel.svelte';
  import SheetHost from '../sheets/SheetHost.svelte';
  import VoicesPanel from '../voices/VoicesPanel.svelte';
  import TuningPanel from '../panels/tuning/TuningPanel.svelte';
  import OvertonesPanel from '../panels/overtones/OvertonesPanel.svelte';
  import FiguresPanel from '../panels/figures/FiguresPanel.svelte';
  import StationsPanel from '../movement/StationsPanel.svelte';
  import DepthPanel from '../movement/DepthPanel.svelte';
  import { visibleTabs, tabHasNew, TAB_FEATURE_KEYS, type TabDef } from './tabs';

  let app: HTMLDivElement;
  let glow: HTMLDivElement;
  let panelHost: HTMLDivElement | undefined = $state();

  // ---- Phone or desktop (one breakpoint, 640 px: DESIGN 4.2)
  const mq = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 640px)') : null;
  game.ui.phone = !!mq?.matches;
  onMount(() => {
    const on = () => (game.ui.phone = !!mq?.matches);
    mq?.addEventListener('change', on);
    return () => mq?.removeEventListener('change', on);
  });
  const phone = $derived(game.ui.phone);

  // ---- Tabs: which exist (recomputed per frame, re-rendered only when the set changes)
  let tabs: TabDef[] = $state.raw([]);
  let tabsKey = '';
  $effect(() => {
    game.v;
    const t = visibleTabs(game.s);
    const k = t.map((x) => x.id).join(',');
    if (k !== tabsKey) {
      tabsKey = k;
      tabs = t;
    }
  });
  // Keep the open tab one that exists.
  $effect(() => {
    const ids = tabs.map((t) => t.id);
    const cur = game.ui.tab;
    if (ids.length && !ids.includes(cur)) untrack(() => (game.ui.tab = 'voices'));
    if (!ids.length && cur !== 'voices') untrack(() => (game.ui.tab = 'voices'));
  });
  const dots = $derived.by(() => {
    game.v;
    const out: Partial<Record<Tab, boolean>> = {};
    for (const t of tabs) out[t.id] = t.id !== game.ui.tab && tabHasNew(game.s, t.id);
    return out;
  });
  const tabItems = $derived(tabs.map((t) => ({ value: t.id, label: t.label, dot: !!dots[t.id], id: `tab-${t.id}`, controls: 'panel' })));

  function selectTab(t: Tab) {
    if (game.ui.tab === t) return;
    game.ui.tab = t;
    // Phone: bring the panel's top into view under the docked plate.
    if (phone && panelHost) {
      const top = panelHost.getBoundingClientRect().top + window.scrollY - 96;
      if (window.scrollY > top) window.scrollTo({ top, behavior: isReduced() ? 'auto' : 'smooth' });
    }
  }

  // Opening a tab acknowledges its feature's lamp dot (panels clear their own items).
  $effect(() => {
    const t = game.ui.tab;
    const keys = TAB_FEATURE_KEYS[t];
    if (!keys || game.ui.intro) return;
    untrack(() => {
      const pending = keys.filter((k) => game.s.unseen.includes(k));
      if (pending.length) game.act((s) => (pending.forEach((k) => G.markSeen(s, k)), { ok: true as const }));
    });
  });

  // ---- Ceremonies: the score steps back (DESIGN 6.3, 13.4, 13.5, 13.6)
  const ceremony = $derived(game.ui.ceremony?.kind ?? null);
  $effect(() => {
    if (ceremony === 'descend' && tabs.some((t) => t.id === 'depth')) untrack(() => (game.ui.tab = 'depth'));
  });
  const scoreInert = $derived(!!game.ui.sheet || !!ceremony);

  // ---- The movement's light: tokens and plate palette crossfade together
  const look = $derived.by((): Look => {
    game.v;
    return game.s.ended ? 'finale' : (String(game.s.movement) as Look);
  });
  let applied: Look | null = currentLook();
  let lookTimer = 0;
  $effect(() => {
    const l = look;
    const cer = game.ui.ceremony;
    untrack(() => {
      if (applied === null) {
        setLook(l, 0);
        setPlateLook(l, 0);
        applied = l;
        return;
      }
      if (l === applied) return;
      clearTimeout(lookTimer);
      // During a Rest or the finale the Ceremonies layer changes the light on its own cue
      // (13.5: at 5.0 s; 13.6: over 8 s from 20 s). Stand back, then only catch up if it did not.
      if (cer && (cer.kind === 'rest' || cer.kind === 'finale')) return;
      if (currentLook() === l) {
        applied = l;
        return;
      }
      const delay = 0;
      const ms = l === 'finale' ? 8000 : 2400;
      lookTimer = window.setTimeout(() => {
        applied = l;
        setPlateLook(l, isReduced() ? 0 : ms);
        if (isReduced()) {
          // Reduced motion: the tokens switch inside a 400 ms dip of the whole page.
          app?.animate([{ opacity: 1 }, { opacity: 0.15, offset: 0.5 }, { opacity: 1 }], { duration: 400, easing: 'ease-in-out' });
          window.setTimeout(() => setLook(l, 0), 200);
        } else setLook(l, ms);
      }, delay);
    });
  });

  // ---- Room light: the plate lights the room a little, following the bow (τ 900 ms in the engine)
  onMount(() => {
    let last = -1;
    return onFrame(() => {
      const s = game.s;
      const amp = Math.min(1, Math.max(0, s.bow.amp));
      const e = game.ui.reducedMotion ? 0.35 : Math.max(amp, game.glowBoost);
      // alpha = 0.045 + 0.05 e, as a fraction of the gradient's full 0.095
      const o = Math.round(((0.045 + 0.05 * e) / 0.095) * 1000) / 1000;
      if (o !== last) {
        glow.style.opacity = String(o);
        last = o;
      }
    });
  });

  // ---- Keys: Escape leaves Settings
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && game.ui.settingsOpen && !game.ui.sheet) {
        game.ui.settingsOpen = false;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const intro = $derived(game.ui.intro);

  // ---- Leaving the intro (first bow): the header and readout fade in where the title was. On
  // the phone the plate sits in the same column, so its slot is FLIPped from where it was: the
  // plate glides to its place under the bow instead of jumping out from under the finger.
  let wasIntro = untrack(() => game.ui.intro);
  let slotTopBefore = 0;
  const slotTop = () => app?.querySelector('.plate-slot')?.getBoundingClientRect().top ?? 0;
  $effect.pre(() => {
    const i = intro;
    untrack(() => {
      if (wasIntro && !i) slotTopBefore = slotTop();
    });
  });
  $effect(() => {
    const i = intro;
    untrack(() => {
      if (wasIntro && !i && app) {
        const reduced = isReduced();
        for (const el of app.querySelectorAll('.score-body > .movement, .score-body > .readout')) {
          el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced ? 160 : 700, easing: 'ease-out' });
        }
        const slot = app.querySelector('.plate-slot');
        const dy = slotTopBefore - slotTop();
        if (phone && slot && !reduced && Math.abs(dy) > 1) {
          slot.animate([{ transform: `translateY(${dy.toFixed(1)}px)` }, { transform: 'translateY(0)' }], {
            duration: 620,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          });
        }
      }
      wasIntro = i;
    });
  });
  const settings = $derived(game.ui.settingsOpen && !intro);
  const showTabs = $derived(tabs.length > 0 && !intro);
</script>

<div
  class="app"
  class:is-phone={phone}
  class:is-intro={intro}
  class:has-sheet={!!game.ui.sheet}
  data-ceremony={ceremony}
  inert={game.ui.elsewhere}
  bind:this={app}
>
  <div class="room-shade" style="opacity: {Math.max(0, -game.ui.roomDim).toFixed(3)}" aria-hidden="true"></div>

  <section class="stage" aria-label="The plate">
    <div class="room-glow" bind:this={glow} aria-hidden="true"></div>
    <Stage />
  </section>

  <section class="score" data-anchor="score" aria-label="The music">
    <div class="score-body" inert={scoreInert}>
      {#if intro}
        <Intro />
      {:else}
        <Header />
        <Readout />
        {#if settings && !phone}
          <SettingsPanel />
        {:else}
          {#if showTabs && !phone}
            <div class="tabs">
              <Segmented items={tabItems} value={game.ui.tab} onselect={selectTab} role="tablist" label="Sections" />
            </div>
          {/if}
          <div
            class="panel-host"
            id="panel"
            role={showTabs ? 'tabpanel' : undefined}
            aria-labelledby={showTabs ? `tab-${game.ui.tab}${phone ? '-phone' : ''}` : undefined}
            bind:this={panelHost}
          >
            {#key game.ui.tab}
              <div class="panel" in:fade={{ duration: isReduced() ? 0 : 120 }}>
                {#if game.ui.tab === 'voices' || !showTabs}
                  <VoicesPanel />
                {:else if game.ui.tab === 'tuning'}
                  <TuningPanel />
                {:else if game.ui.tab === 'overtones'}
                  <OvertonesPanel />
                {:else if game.ui.tab === 'figures'}
                  <FiguresPanel />
                {:else if game.ui.tab === 'stations'}
                  <StationsPanel />
                {:else if game.ui.tab === 'depth'}
                  <DepthPanel />
                {/if}
              </div>
            {/key}
          </div>
        {/if}
      {/if}
    </div>
    <SheetHost />
  </section>

  {#if phone}
    {#if showTabs}
      <div class="tabbar-wrap" inert={!!ceremony}>
        <TabBar {tabs} onselect={selectTab} />
      </div>
    {/if}
    <DockBar />
    {#if settings}
      <div class="settings-page" transition:fade={{ duration: isReduced() ? 0 : 160 }}>
        <SettingsPanel />
      </div>
    {/if}
  {/if}

  <p class="sr" aria-live="polite" aria-atomic="true">{game.ui.announcement}</p>
</div>

<style>
  .app {
    --plate: min(calc(100dvh - 152px), 54vw, 820px);
    position: relative;
    display: grid;
    grid-template-columns: var(--plate) minmax(0, 640px);
    justify-content: center;
    column-gap: 72px;
    height: 100dvh;
    padding: 36px var(--gutter) 28px;
    isolation: isolate;
    overflow: clip;
  }
  .room-shade {
    position: fixed;
    inset: 0;
    z-index: -1;
    background: #000;
    pointer-events: none;
    transition: opacity 1500ms ease-in-out;
  }
  .stage {
    position: relative;
    display: grid;
    grid-template-rows: var(--plate) minmax(0, 1fr);
    row-gap: 22px;
    min-height: 0;
  }
  .stage > :global(.plate-sentinel) {
    display: none;
  }
  .room-glow {
    position: absolute;
    z-index: -1;
    left: calc(var(--plate) / 2 - 70vmax);
    top: calc(var(--plate) / 2 - 70vmax);
    width: 140vmax;
    height: 140vmax;
    background: radial-gradient(closest-side, rgb(from var(--lamp) r g b / 0.095), transparent 70%);
    pointer-events: none;
    opacity: 0.47;
    will-change: opacity;
  }
  .score {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
  }
  .score-body {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    transition: opacity 400ms linear;
  }
  .tabs {
    margin-top: 36px;
  }
  .panel-host {
    --nd-sticky-top: 0px;
    --nd-sticky-bottom: 0px;
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .panel {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }

  /* Ceremonies: the Ceremonies layer veils the score itself (src/ui/movement); the shell only
     makes it inert (scoreInert) so nothing behind the veil takes a click or a key. */

  /* Between the phone and a full desktop, the plate gives up some width to the score. */
  @media (max-width: 1080px) and (min-width: 641px) {
    .app {
      --plate: min(calc(100dvh - 152px), 46vw, 820px);
      column-gap: 40px;
      padding-left: 32px;
      padding-right: 32px;
    }
  }

  /* ---------------- Phone ---------------- */
  .app.is-phone {
    --plate: calc(100vw - 2 * var(--gutter-phone));
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    height: auto;
    /* Always tall enough for the plate to dock fully, however short the open panel is. */
    min-height: calc(100dvh + var(--plate) + 160px);
    padding: max(14px, env(safe-area-inset-top)) var(--gutter-phone) calc(96px + env(safe-area-inset-bottom));
    /* clip, not hidden: no scroll container, so the plate slot can still stick. The room glow
       is far larger than the page and must not lengthen it. */
    overflow: clip;
  }
  /* The intro is one still screen: nothing to scroll, nothing to dock. */
  .app.is-phone.is-intro {
    min-height: 100dvh;
  }
  .is-phone .stage,
  .is-phone .score,
  .is-phone .score-body {
    display: contents;
  }
  .is-phone .stage > :global(.plate-sentinel) {
    display: block;
  }
  .is-phone .room-glow {
    left: calc(50% - 70vmax);
    top: calc(150px + var(--plate) / 2 - 70vmax);
  }
  .is-phone .score-body > :global(.movement) {
    order: 1;
  }
  .is-phone .score-body > :global(.readout) {
    order: 2;
  }
  .is-phone .panel-host {
    order: 5;
    flex: none;
    --nd-sticky-top: calc(env(safe-area-inset-top, 0px) + 84px);
    --nd-sticky-bottom: calc(64px + env(safe-area-inset-bottom, 0px));
  }
  .settings-page {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-tabbar) + 2);
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--room);
    padding: max(14px, env(safe-area-inset-top)) var(--gutter-phone) calc(28px + env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
  }
  .settings-page :global(.set-head) {
    margin-top: 8px;
  }
</style>
