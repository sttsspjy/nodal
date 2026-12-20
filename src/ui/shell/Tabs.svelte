<script lang="ts">
  // Tabs: a segmented control on top of the card (desktop) or an iOS tab bar at the foot (phone).
  import type { Tab } from '../game.svelte';
  import { game } from '../game.svelte';
  import { press } from '../motion/actions';
  import Icon from '../Icon.svelte';
  import type { TabDef } from './tabs';

  interface Props {
    tabs: TabDef[];
    dots: Partial<Record<Tab, boolean>>;
    onselect: (t: Tab) => void;
    variant: 'top' | 'bottom';
  }
  let { tabs, dots, onselect, variant }: Props = $props();

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = tabs.findIndex((t) => t.id === game.ui.tab);
    const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    onselect(tabs[j].id);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${tabs[j].id}"]`)?.focus();
    e.preventDefault();
  }
</script>

<div class="tabs {variant}" class:many={tabs.length >= 4} role="tablist" aria-label="Sections" tabindex="-1" onkeydown={onKey}>
  {#each tabs as t (t.id)}
    {@const on = game.ui.tab === t.id}
    <button
      class="tab"
      class:on
      type="button"
      role="tab"
      aria-selected={on}
      tabindex={on ? 0 : -1}
      data-tab={t.id}
      onclick={() => onselect(t.id)}
      use:press={{ scale: 0.94 }}
    >
      <span class="ic">
        <Icon name={t.icon} size={variant === 'top' ? 18 : 24} stroke={variant === 'top' ? 2.2 : 2} />
        {#if dots[t.id]}<i class="dot" aria-label="new"></i>{/if}
      </span>
      <span class="lb">{t.label}</span>
    </button>
  {/each}
</div>

<style>
  .tabs {
    display: flex;
  }
  .top {
    gap: 2px;
    padding: 3px;
    background: rgb(0 0 0 / 0.22);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.06);
    border-radius: 12px;
  }
  .top .tab {
    flex: 1;
    min-width: 0;
    min-height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 6px;
    border-radius: 9px;
    color: var(--label-2);
    font-weight: 550;
    font-size: 13.5px;
    transition: background-color 160ms linear, color 160ms linear, box-shadow 160ms linear;
  }
  .top .tab:hover {
    color: var(--label);
  }
  .top .tab.on {
    background: rgb(255 255 255 / 0.11);
    color: var(--label);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10), 0 1px 3px rgb(0 0 0 / 0.25);
  }
  .top .lb {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* Four or more tabs: the label goes under the icon so every word fits. */
  .top.many .tab {
    flex-direction: column;
    gap: 1px;
    min-height: 46px;
    padding: 4px 2px;
    font-size: 11.5px;
  }

  .bottom {
    justify-content: space-around;
    padding: 6px 4px 6px;
  }
  .bottom .tab {
    flex: 1;
    min-width: 0;
    min-height: 50px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    color: var(--label-3);
    font-size: 11px;
    font-weight: 650;
  }
  .bottom .tab.on {
    color: var(--accent);
  }
  .ic {
    position: relative;
    display: block;
  }
  .dot {
    position: absolute;
    top: -3px;
    right: -5px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 0 2px var(--card-solid);
  }
  .top .tab.on .dot {
    display: none;
  }
</style>
