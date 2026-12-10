<script lang="ts">
  // What a station listens for (DESIGN 13.3): the phenomenon's name with a drawn caret, opening a
  // small menu of every phenomenon that can be heard now. Choosing one starts the station over,
  // so a row says so first when the current recording is more than 10 % along.
  import { onMount, tick } from 'svelte';
  import * as G from '../../game';
  import { atFullHearing } from './copy';

  interface Option {
    id: G.PhenomenonId;
    name: string;
    seconds: number;
    captures: number;
  }

  let {
    station,
    current,
    currentName,
    progress,
    options,
    speed,
    onchoose,
  }: {
    station: number;
    current: G.PhenomenonId;
    currentName: string;
    progress: number;
    options: Option[];
    speed: number;
    onchoose: (id: G.PhenomenonId) => void;
  } = $props();

  let open = $state(false);
  let root: HTMLDivElement;
  let button: HTMLButtonElement;
  let items: HTMLButtonElement[] = $state([]);
  const menuId = $derived(`nd-target-${station}`);

  let up = $state(false);

  /** Open upward when the menu would not fit below (inside a scrolling panel, or above a tab bar). */
  function roomBelow(): boolean {
    const need = options.length * 40 + 16;
    const b = button.getBoundingClientRect();
    let top = 0;
    let bottom = window.innerHeight - (window.innerWidth <= 640 ? 72 : 8);
    for (let el = root.parentElement; el; el = el.parentElement) {
      const o = getComputedStyle(el).overflowY;
      if (o === 'auto' || o === 'scroll' || o === 'hidden') {
        const r = el.getBoundingClientRect();
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
        break;
      }
    }
    return bottom - b.bottom >= need || b.top - top < need;
  }

  async function show() {
    up = !roomBelow();
    open = true;
    await tick();
    const k = Math.max(0, options.findIndex((o) => o.id === current));
    items[k]?.focus();
  }

  function hide(refocus = true) {
    open = false;
    if (refocus) button?.focus();
  }

  function choose(id: G.PhenomenonId) {
    hide();
    if (id !== current) onchoose(id);
  }

  function onMenuKey(e: KeyboardEvent) {
    const k = items.indexOf(document.activeElement as HTMLButtonElement);
    const n = options.length;
    if (e.key === 'ArrowDown') items[(k + 1 + n) % n]?.focus();
    else if (e.key === 'ArrowUp') items[(k - 1 + n) % n]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[n - 1]?.focus();
    else if (e.key === 'Escape') hide();
    else if (e.key === 'Tab') {
      hide(false);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  function onButtonKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      void show();
    }
  }

  onMount(() => {
    const away = (e: PointerEvent) => {
      if (open && root && !root.contains(e.target as Node)) hide(false);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  });

  const startsOver = $derived(progress > 0.1 ? `Starts over (${Math.round(progress * 100)} % done).` : '');
</script>

<div class="tm" bind:this={root}>
  <button
    type="button"
    class="tm-btn"
    bind:this={button}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-controls={open ? menuId : undefined}
    aria-label="Station {station + 1} listens for {currentName}. Change"
    onclick={() => (open ? hide() : void show())}
    onkeydown={onButtonKey}
  >
    <span class="tm-name">{currentName}</span>
    <svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
  </button>
  {#if open}
    <div class="tm-menu" class:is-up={up} id={menuId} role="menu" tabindex="-1" aria-label="Listen for" onkeydown={onMenuKey}>
      {#each options as o, k (o.id)}
        {@const on = o.id === current}
        <button
          type="button"
          role="menuitemradio"
          aria-checked={on}
          class="tm-item"
          class:is-on={on}
          bind:this={items[k]}
          onclick={() => choose(o.id)}
        >
          <span class="tm-mark" aria-hidden="true">
            {#if on}
              <svg viewBox="0 0 12 10"><path d="M1.5 5.2l3 3 6-6.4" /></svg>
            {/if}
          </span>
          <span class="tm-label">
            {o.name}{#if o.captures === 0}<i class="dot" aria-label="not yet heard"></i>{/if}
          </span>
          <span class="tm-sub num">{on || !startsOver ? atFullHearing(o.seconds, speed) : startsOver}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .tm {
    position: relative;
    min-width: 0;
  }
  .tm-btn {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    height: 36px;
    /* The -10 px margin lines the name up with the column; the cap gives those 10 px back. */
    max-width: calc(100% + 10px);
    padding: 0 10px;
    margin-left: -10px;
    border-radius: var(--r-control);
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 15px;
    white-space: nowrap;
    color: var(--c-text);
  }
  .tm-name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tm-btn:hover,
  .tm-btn[aria-expanded='true'] {
    background: var(--c-surface);
  }
  .tm-btn svg {
    flex: none;
    width: 10px;
    height: 6px;
    fill: none;
    stroke: var(--c-text-muted);
    stroke-width: 1.3;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform var(--dur-pill) var(--ease-pill);
  }
  .tm-btn[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
  .tm-menu {
    position: absolute;
    z-index: 6;
    top: calc(100% + 4px);
    left: -10px;
    width: min(320px, calc(100vw - 32px));
    padding: 6px;
    border-radius: var(--r-control);
    background: var(--c-surface);
    /* Raised by light, not by a shadow (DESIGN 2.1: nearer the lamp is lighter). */
    box-shadow: inset 0 0 0 1px var(--c-rule);
    animation: nd-menu-in var(--dur-pill) var(--ease-pill);
    transform-origin: 20px 0;
  }
  .tm-menu.is-up {
    top: auto;
    bottom: calc(100% + 4px);
    transform-origin: 20px 100%;
  }
  .tm-menu:focus {
    outline: none;
  }
  @keyframes nd-menu-in {
    from {
      opacity: 0;
      transform: scale(0.97);
    }
  }
  .tm-item {
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr) auto;
    column-gap: 8px;
    align-items: center;
    width: 100%;
    height: 40px;
    padding: 0 10px 0 6px;
    border-radius: var(--r-row);
    text-align: left;
  }
  .tm-item:hover {
    background: var(--lamp-glow);
  }
  .tm-item:focus-visible {
    outline-offset: -2px;
  }
  .tm-mark svg {
    display: block;
    width: 12px;
    height: 10px;
    fill: none;
    stroke: var(--lamp);
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .tm-label {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .is-on .tm-label {
    color: var(--lamp);
  }
  .dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 7px;
    border-radius: 50%;
    background: var(--c-new);
    vertical-align: 2px;
  }
  .tm-sub {
    font-size: 12.5px;
    color: var(--c-text-muted);
    letter-spacing: var(--track-small);
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .tm-menu {
      animation: none;
    }
  }
</style>
