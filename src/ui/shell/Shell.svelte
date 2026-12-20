<script lang="ts">
  // The main screen. Desktop: the plate and its score on the left, a white card with the shop
  // (and the other tabs) on the right. Phone: one screen that does not scroll: the top bar, the
  // score, the plate, two goal cards, then the card with its own scrolling list and a tab bar.
  import { onMount, untrack } from 'svelte';
  import * as G from '../../game';
  import { game, type Tab } from '../game.svelte';
  import { setLook, currentLook, type Look } from '../motion/look';
  import { isReduced } from '../motion/reduced';
  import { setPlateLook } from '../bridge/plate';
  import TopBar from './TopBar.svelte';
  import Score from './Score.svelte';
  import Stage from './Stage.svelte';
  import GoalCards from './GoalCards.svelte';
  import NextBar from './NextBar.svelte';
  import Tabs from './Tabs.svelte';
  import Toasts from './Toasts.svelte';
  import SettingsPanel from '../settings/SettingsPanel.svelte';
  import SheetHost from '../sheets/SheetHost.svelte';
  import Shop from '../panels/Shop.svelte';
  import Upgrades from '../panels/Upgrades.svelte';
  import Chords from '../panels/Chords.svelte';
  import Patterns from '../panels/Patterns.svelte';
  import Mics from '../panels/Mics.svelte';
  import Depth from '../panels/Depth.svelte';
  import { visibleTabs, tabHasNew, TAB_FEATURE_KEYS, type TabDef } from './tabs';

  // ---- Phone or desktop. Portrait tablets (up to 1100 px wide) use the phone's stacked layout:
  // side by side, the play area would be too narrow for the world and the cards.
  const mq = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)') : null;
  game.ui.phone = !!mq?.matches;
  onMount(() => {
    const on = () => (game.ui.phone = !!mq?.matches);
    mq?.addEventListener('change', on);
    return () => mq?.removeEventListener('change', on);
  });
  const phone = $derived(game.ui.phone);
  // The world sits outside .app, so the phone flag also goes on <html> for its styles.
  $effect(() => {
    document.documentElement.classList.toggle('is-phone', phone);
  });

  // ---- Tabs that exist (re-rendered only when the set changes).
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
  $effect(() => {
    const ids = tabs.map((t) => t.id);
    const cur = game.ui.tab;
    if (!ids.includes(cur)) untrack(() => (game.ui.tab = 'voices'));
  });
  const dots = $derived.by(() => {
    game.v;
    const out: Partial<Record<Tab, boolean>> = {};
    for (const t of tabs) out[t.id] = t.id !== game.ui.tab && tabHasNew(game.s, t.id);
    return out;
  });

  let listEl: HTMLDivElement | undefined = $state();
  function selectTab(t: Tab) {
    if (game.ui.tab === t) {
      listEl?.scrollTo({ top: 0, behavior: isReduced() ? 'auto' : 'smooth' });
      return;
    }
    game.ui.tab = t;
    listEl?.scrollTo({ top: 0 });
  }

  // Opening a tab acknowledges its feature's dot.
  $effect(() => {
    const t = game.ui.tab;
    const keys = TAB_FEATURE_KEYS[t];
    if (!keys) return;
    untrack(() => {
      const pending = keys.filter((k) => game.s.unseen.includes(k));
      if (pending.length) game.act((s) => (pending.forEach((k) => G.markSeen(s, k)), { ok: true as const }), { quiet: true });
    });
  });

  // ---- Ceremonies take the screen; the rest steps back.
  const ceremony = $derived(game.ui.ceremony?.kind ?? null);
  $effect(() => {
    if (ceremony === 'descend' && tabs.some((t) => t.id === 'depth')) untrack(() => (game.ui.tab = 'depth'));
  });
  const inert = $derived(!!game.ui.sheet || !!ceremony);

  // ---- The stage's colour: tokens and plate palette crossfade together.
  const look = $derived.by((): Look => {
    game.v;
    return game.s.ended ? 'finale' : (String(game.s.movement) as Look);
  });
  let applied: Look | null = currentLook();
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
      // A stage change or the finale changes the colour on its own cue.
      if (cer && (cer.kind === 'rest' || cer.kind === 'finale')) return;
      if (currentLook() === l) {
        applied = l;
        return;
      }
      applied = l;
      const ms = isReduced() ? 0 : l === 'finale' ? 3000 : 1600;
      setPlateLook(l, ms);
      setLook(l, ms);
    });
  });

  // ---- The first purchase also ends the first-visit state (saving starts).
  onMount(() =>
    game.on((e) => {
      if (e.type === 'voiceBought' && game.ui.intro) game.ui.intro = false;
    }),
  );

  // ---- Escape leaves Settings.
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && game.ui.settingsOpen && !game.ui.sheet) game.ui.settingsOpen = false;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const showTabs = $derived(tabs.length > 1);
</script>

<Stage />
<div class="app" class:is-phone={phone} class:has-tabs={showTabs} data-ceremony={ceremony} inert={game.ui.elsewhere}>
  <TopBar />

  <main class="main" inert={inert}>
    <section class="left" aria-label="Play">
      <Score />
      <!-- The world's camera frames the scene in this gap (src/ui/world/world.ts). -->
      <div class="world-slot" data-world-slot></div>
      {#if !phone}<NextBar />{/if}
      <GoalCards />
    </section>

    <section class="right" aria-label="Shop and more">
      <div class="card">
        {#if showTabs && !phone}
          <div class="tabs-top">
            <Tabs {tabs} {dots} onselect={selectTab} variant="top" />
          </div>
        {/if}
        <div class="list" bind:this={listEl} data-list>
          {#key game.ui.tab}
            <div class="panel">
              {#if game.ui.tab === 'voices' || !showTabs}
                <Shop />
              {:else if game.ui.tab === 'overtones'}
                <Upgrades />
              {:else if game.ui.tab === 'tuning'}
                <Chords />
              {:else if game.ui.tab === 'figures'}
                <Patterns />
              {:else if game.ui.tab === 'stations'}
                <Mics />
              {:else if game.ui.tab === 'depth'}
                <Depth />
              {/if}
            </div>
          {/key}
        </div>
        {#if showTabs && phone}
          <div class="tabs-bottom">
            <Tabs {tabs} {dots} onselect={selectTab} variant="bottom" />
          </div>
        {/if}
      </div>
    </section>
  </main>

  {#if game.ui.settingsOpen}
    <SettingsPanel />
  {/if}
  <SheetHost />
  <Toasts />
  <p class="sr" aria-live="polite" aria-atomic="true">{game.ui.announcement}</p>
</div>

<style>
  .app {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    height: 100dvh;
    overflow: hidden;
    color: var(--on-bg);
    pointer-events: none;
  }
  .app > :global(*) {
    pointer-events: auto;
  }
  .app > .main {
    pointer-events: none;
  }
  .main {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(360px, 30vw, 440px);
    gap: 24px;
    padding: 0 24px 24px;
    width: 100%;
  }
  .left {
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .left > :global(*) {
    pointer-events: auto;
  }
  .left > .world-slot {
    pointer-events: none;
  }
  .world-slot {
    flex: 1;
    min-height: 120px;
    width: 100%;
  }
  .right {
    min-height: 0;
    display: flex;
    flex-direction: column;
    pointer-events: auto;
  }
  .card {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--card);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    color: var(--label);
    border-radius: var(--r-card);
    box-shadow: var(--glass-edge), var(--shadow-card);
    overflow: hidden;
  }
  .tabs-top {
    padding: 12px 12px 4px;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }
  .panel {
    padding: 6px 12px 20px;
    animation: panel-in 220ms ease-out;
  }
  @keyframes panel-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }

  /* ---------- Phone ---------- */
  .is-phone .main {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0;
  }
  .is-phone .left {
    flex: none;
    height: 47dvh;
    gap: 8px;
    padding: 0 12px;
  }
  .is-phone .right {
    flex: 1;
  }
  .is-phone .card {
    border-radius: var(--r-card) var(--r-card) 0 0;
  }
  .is-phone .panel {
    padding: 6px 10px 16px;
  }
  .tabs-bottom {
    flex: none;
    border-top: 1px solid var(--sep);
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: rgb(10 14 22 / 0.6);
  }
  @media (prefers-reduced-motion: reduce) {
    .panel {
      animation: none;
    }
  }
</style>
