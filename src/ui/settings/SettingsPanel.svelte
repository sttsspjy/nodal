<script lang="ts">
  // Settings (DESIGN 5.12, 8.1). Replaces the panel on desktop (tabs hidden; Done returns); a
  // full page on the phone.
  import { onMount, tick } from 'svelte';
  import { game } from '../game.svelte';
  import { exportCode, importCode } from '../loop';
  import { savingDisabled } from '../debug';
  import { press } from '../motion/actions';
  import Segmented from '../shell/Segmented.svelte';
  import Switch from './Switch.svelte';
  import Slider from './Slider.svelte';
  import { savePrefs, setReducedMotionSetting } from './prefs';

  let now = $state(Date.now());
  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(t);
  });

  const savedLine = $derived.by(() => {
    if (savingDisabled) return 'Saving is off for this visit (a debug link). ';
    const at = game.ui.lastSavedAt;
    if (!at) return 'Not saved on this device yet. ';
    const s = Math.max(0, Math.round((now - at) / 1000));
    if (s < 2) return 'Saved on this device just now. ';
    if (s < 60) return `Saved on this device <span class="num">${s}</span> seconds ago. `;
    const m = Math.round(s / 60);
    return `Saved on this device <span class="num">${m}</span> minute${m === 1 ? '' : 's'} ago. `;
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
      say(err, true);
      return;
    }
    pasting = false;
    pasteText = '';
    say('Save loaded. Welcome back.');
  }

  function setSound(on: boolean) {
    game.ui.soundOn = on;
    savePrefs();
  }
  function setVolume(v: number) {
    game.ui.volume = v;
    if (v > 0 && !game.ui.soundOn) game.ui.soundOn = true;
    savePrefs();
  }
</script>

<div class="settings-panel">
  <div class="set-head">
    <h2 class="cap-title">Settings</h2>
    <button class="text-btn" type="button" onclick={() => (game.ui.settingsOpen = false)}>Done</button>
  </div>
  <ul class="settings">
    <li>
      <span class="s-label" id="set-sound">Sound</span>
      <Switch checked={game.ui.soundOn} onchange={setSound} label="Sound" />
    </li>
    <li>
      <span class="s-label">Volume</span>
      <Slider value={game.ui.volume} onchange={setVolume} label="Volume" />
    </li>
    <li>
      <span class="s-label">Reduce motion</span>
      <div class="rm">
        <Segmented
          items={[
            { value: 'system', label: 'System' },
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
          value={game.ui.reducedMotionSetting}
          onselect={(v) => setReducedMotionSetting(v as 'system' | 'on' | 'off')}
          role="group"
          label="Reduce motion"
          size="small"
        />
      </div>
    </li>
    <li class="s-stack">
      <span class="s-label">Save</span>
      <span class="s-note">{@html savedLine}A save code moves your progress to another browser.</span>
      <span class="s-actions">
        <button class="btn-quiet" type="button" onclick={copy} use:press={{ scale: 0.97 }}>Copy save code</button>
        <button class="btn-quiet" type="button" aria-expanded={pasting} onclick={startPaste} use:press={{ scale: 0.97 }}
          >Paste a save code</button
        >
      </span>
      {#if copyFallback}
        <textarea class="code" readonly bind:this={copyBox} aria-label="Save code" rows="3">{copyFallback}</textarea>
      {/if}
      {#if pasting}
        <div class="paste">
          <textarea
            class="code"
            bind:this={pasteBox}
            bind:value={pasteText}
            rows="3"
            placeholder="NODAL1:…"
            aria-label="Paste a save code"
            spellcheck="false"
          ></textarea>
          <button class="btn-quiet" type="button" disabled={!pasteText.trim()} onclick={load} use:press={{ scale: 0.97 }}
            >Load this save</button
          >
        </div>
      {/if}
      {#if message}
        <span class="s-message" class:is-error={messageIsError} role="status">{message}</span>
      {/if}
    </li>
    <li class="s-stack">
      <span class="s-label">Start over</span>
      <span class="s-note">Erases every voice, figure, chord and overtone. This cannot be undone.</span>
      <span class="s-actions">
        <button class="btn-danger" type="button" onclick={() => game.openSheet('erase')} use:press={{ scale: 0.97 }}
          >Erase this save</button
        >
      </span>
    </li>
  </ul>
  <p class="colophon">Nodal. Sand on the still lines, since 1787.</p>
</div>

<style>
  .settings-panel {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  .set-head {
    display: flex;
    align-items: baseline;
    margin-top: 26px;
  }
  .set-head h2 {
    margin: 0;
  }
  .set-head .text-btn {
    margin-left: auto;
  }
  .settings {
    list-style: none;
    margin: 14px 0 0;
    padding: 0;
  }
  .settings li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 60px;
    border-top: 1px solid var(--c-rule);
    gap: 16px;
  }
  .settings li.s-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    padding: 16px 0;
    gap: 6px;
  }
  .s-label {
    font-size: 16px;
  }
  .s-note {
    font-size: 14px;
    color: var(--c-text-muted);
    max-width: 46ch;
    line-height: 1.45;
  }
  .s-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 6px;
  }
  .rm {
    width: 210px;
  }
  .paste {
    display: grid;
    gap: 10px;
    justify-items: start;
    margin-top: 6px;
  }
  .code {
    width: 100%;
    resize: vertical;
    min-height: 72px;
    padding: 10px 12px;
    border: 0;
    border-radius: var(--r-control);
    background: var(--c-well);
    box-shadow: inset 0 0 0 1px var(--c-rule);
    color: var(--c-text);
    font: 13px/1.4 var(--font-sans);
    letter-spacing: var(--track-small);
    word-break: break-all;
  }
  .code:focus-visible {
    outline: 2px solid var(--c-focus);
    outline-offset: 2px;
  }
  .s-message {
    font-size: 14px;
    color: var(--c-text);
  }
  .s-message.is-error {
    color: var(--c-danger);
  }
  .colophon {
    margin-top: auto;
    padding-top: 28px;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 14px;
    color: var(--c-text-muted);
  }
  :global(.is-phone) .settings-panel {
    overflow: visible;
  }
  :global(.is-phone) .rm {
    width: 180px;
  }
</style>
