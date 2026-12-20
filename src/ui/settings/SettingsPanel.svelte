<script lang="ts">
  // Settings: sound, volume, motion, moving your save, deleting it. A card over the game on a
  // computer, a sheet from the bottom on a phone.
  import { onMount, tick } from 'svelte';
  import { game } from '../game.svelte';
  import { exportCode, importCode } from '../loop';
  import { press } from '../motion/actions';
  import Icon from '../Icon.svelte';
  import Toggle from '../Toggle.svelte';
  import Seg from '../Seg.svelte';
  import { savePrefs, setReducedMotionSetting } from './prefs';

  let now = $state(Date.now());
  let card: HTMLDivElement | undefined = $state();
  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 1000);
    requestAnimationFrame(() => card?.focus({ preventScroll: true }));
    return () => clearInterval(t);
  });

  const savedLine = $derived.by(() => {
    if (game.ui.savingOff) return 'Saving is off for this visit.';
    const at = game.ui.lastSavedAt;
    if (!at) return 'Not saved yet.';
    const s = Math.max(0, Math.round((now - at) / 1000));
    if (s < 2) return 'Saved just now.';
    if (s < 60) return `Saved ${s}s ago.`;
    return `Saved ${Math.round(s / 60)}m ago.`;
  });

  let message = $state('');
  let messageIsError = $state(false);
  let pasting = $state(false);
  let pasteText = $state('');
  let pasteBox: HTMLTextAreaElement | undefined = $state();
  let copyBox: HTMLTextAreaElement | undefined = $state();
  let copyFallback = $state('');

  function say(text: string, error = false) {
    message = text;
    messageIsError = error;
    game.announce(text);
  }

  async function copy() {
    const code = exportCode();
    copyFallback = '';
    try {
      await navigator.clipboard.writeText(code);
      say('Save code copied.');
    } catch {
      // Clipboard refused (insecure context or permissions): show the code, selected, to copy by hand.
      copyFallback = code;
      say('Copy the code below.');
      await tick();
      copyBox?.focus();
      copyBox?.select();
    }
  }

  async function startPaste() {
    pasting = !pasting;
    message = '';
    if (pasting) {
      await tick();
      pasteBox?.focus();
    }
  }

  function load() {
    const err = importCode(pasteText.trim());
    if (err) {
      say("That code didn't work. Check you copied all of it.", true);
      return;
    }
    pasting = false;
    pasteText = '';
    say('Save loaded.');
  }

  function setSound(on: boolean) {
    game.ui.soundOn = on;
    savePrefs();
  }
  function setVolume(e: Event) {
    const v = Number((e.currentTarget as HTMLInputElement).value) / 100;
    game.ui.volume = v;
    if (v > 0 && !game.ui.soundOn) game.ui.soundOn = true;
    savePrefs();
  }
  function close() {
    game.ui.settingsOpen = false;
  }
</script>

<div class="scrim" onclick={close} aria-hidden="true"></div>
<div class="wrap">
  <div class="card" bind:this={card} role="dialog" aria-modal="true" aria-labelledby="nd-settings-title" tabindex="-1">
    <div class="head">
      <h2 id="nd-settings-title">Settings</h2>
      <button class="done" type="button" onclick={close} use:press={{ scale: 0.95 }}>Done</button>
    </div>

    <div class="group">
      <div class="item">
        <span class="ic" style="background:rgb(242 196 109 / 0.15);color:var(--accent)"><Icon name={game.ui.soundOn ? 'soundOn' : 'soundOff'} size={18} stroke={2.4} /></span>
        <span class="lb">Sound</span>
        <Toggle checked={game.ui.soundOn} onchange={setSound} label="Sound" />
      </div>
      <div class="item">
        <span class="ic" style="background:rgb(242 196 109 / 0.15);color:var(--accent)"><Icon name="soundOn" size={18} stroke={2.4} /></span>
        <span class="lb">Volume</span>
        <input class="vol" type="range" min="0" max="100" step="1" value={Math.round(game.ui.volume * 100)} oninput={setVolume} aria-label="Volume" />
      </div>
      <div class="item">
        <span class="ic" style="background:rgb(169 199 245 / 0.15);color:var(--gem)"><Icon name="sparkle" size={18} stroke={2.4} /></span>
        <span class="lb">Less motion</span>
        <Seg
          items={[
            { value: 'system', label: 'Auto' },
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
          value={game.ui.reducedMotionSetting}
          onselect={(v) => setReducedMotionSetting(v as 'system' | 'on' | 'off')}
          label="Less motion"
        />
      </div>
    </div>

    <p class="gh">Your save</p>
    <div class="group">
      <div class="item stack">
        <span class="note">{savedLine} To play on another device, copy your save code there and paste it in.</span>
        <div class="row-btns">
          <button class="btn btn-grey" type="button" onclick={copy} use:press={{ scale: 0.97 }}>Copy save code</button>
          <button class="btn btn-grey" type="button" aria-expanded={pasting} onclick={startPaste} use:press={{ scale: 0.97 }}>Paste save code</button>
        </div>
        {#if copyFallback}
          <textarea class="code" readonly bind:this={copyBox} aria-label="Save code" rows="3">{copyFallback}</textarea>
        {/if}
        {#if pasting}
          <textarea class="code" bind:this={pasteBox} bind:value={pasteText} rows="3" placeholder="Paste your code here" aria-label="Paste a save code" spellcheck="false"></textarea>
          <button class="btn btn-green" type="button" disabled={!pasteText.trim()} onclick={load} use:press={{ scale: 0.97 }}>Load this save</button>
        {/if}
        {#if message}
          <span class="msg" class:err={messageIsError} role="status">{message}</span>
        {/if}
      </div>
    </div>

    <div class="group">
      <button class="item danger" type="button" onclick={() => game.openSheet('erase')} use:press={{ scale: 0.98 }}>
        <span class="ic" style="background:rgb(255 107 94 / 0.15);color:var(--warn)"><Icon name="close" size={18} stroke={2.6} /></span>
        <span class="lb">Delete save and start fresh</span>
      </button>
    </div>
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-sheet) - 3);
    background: rgb(3 5 10 / 0.6);
    animation: fade 200ms ease-out;
  }
  .wrap {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-sheet) - 2);
    display: grid;
    place-items: center;
    padding: 24px;
    pointer-events: none;
  }
  .card {
    pointer-events: auto;
    width: min(480px, 100%);
    max-height: calc(100dvh - 48px);
    overflow-y: auto;
    padding: 18px 18px 22px;
    border-radius: 24px;
    background: #111826;
    color: var(--label);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.10), 0 30px 80px rgb(0 0 0 / 0.6);
    outline: none;
    animation: rise 420ms cubic-bezier(0.3, 1.3, 0.5, 1);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 4px 12px;
  }
  h2 {
    font-size: 20px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }
  .done {
    min-height: 36px;
    padding: 0 16px;
    border-radius: var(--r-pill);
    background: var(--card-3);
    font-weight: 600;
    font-size: 14px;
    color: var(--accent);
  }
  .gh {
    margin: 18px 14px 6px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--label-3);
  }
  .group {
    margin-top: 10px;
    border-radius: 16px;
    background: var(--card-2);
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.06);
    overflow: hidden;
  }
  .gh + .group {
    margin-top: 0;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 8px 14px;
    text-align: left;
  }
  .item + .item {
    border-top: 1px solid var(--sep);
  }
  .ic {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 9px;
    flex: none;
  }
  .lb {
    flex: 1;
    font-size: 15px;
    font-weight: 550;
  }
  .vol {
    width: 160px;
    accent-color: var(--buy);
    height: 44px;
  }
  .stack {
    flex-direction: column;
    align-items: stretch;
    padding: 14px;
    gap: 10px;
  }
  .note {
    font-size: 13px;
    font-weight: 450;
    line-height: 1.45;
    color: var(--label-2);
  }
  .row-btns {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .row-btns .btn {
    flex: 1;
    min-height: 44px;
    font-size: 15px;
    padding: 0 12px;
  }
  .code {
    width: 100%;
    resize: vertical;
    min-height: 72px;
    padding: 10px 12px;
    border: 0;
    border-radius: var(--r-control);
    background: rgb(0 0 0 / 0.25);
    color: var(--label);
    font: 500 12.5px/1.4 ui-monospace, 'Cascadia Mono', Consolas, monospace;
    word-break: break-all;
  }
  .msg {
    font-size: 14px;
    font-weight: 650;
    color: var(--accent);
  }
  .msg.err {
    color: var(--warn);
  }
  .danger .lb {
    color: var(--warn);
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @keyframes rise {
    from {
      transform: translateY(40px) scale(0.96);
      opacity: 0;
    }
  }
  :global(.is-phone) .wrap {
    place-items: end stretch;
    padding: 0;
  }
  :global(.is-phone) .card {
    width: 100%;
    max-height: calc(100dvh - 40px);
    border-radius: 28px 28px 0 0;
    padding-bottom: calc(22px + env(safe-area-inset-bottom));
  }
  :global(.is-phone) .vol {
    width: 120px;
  }
  @media (prefers-reduced-motion: reduce) {
    .card,
    .scrim {
      animation: none;
    }
  }
</style>
