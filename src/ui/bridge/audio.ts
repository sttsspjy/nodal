// Audio bridge: the hum plays the chord the player tuned.
//
// - The engine is created lazily and unlocked on the first pointerdown / keydown (a gesture).
// - setVoices / setFundamental follow the game, checked 5 times a second (not every frame).
// - bow follows the player's bow every frame; a bow arm adds a soft, steady bowing underneath.
// - cues on events; catch-up events (offline, hidden tab) and auto purchases stay quiet.
// - while a ceremony runs (except the finale) the chord and the root belong to it.

import * as G from '../../game';
import { createAudio, type AudioEngine } from '../../audio';
import { game } from '../game.svelte';

let audio: AudioEngine | null = null;
let chordSig = '';
let rootHz = -1;
let lastBow = -1;
let syncClock = 0;
let hadCeremony = false;
let lastEnabled: boolean | null = null;
let lastVolume = -1;
let unsub: (() => void) | null = null;
let lastBuyCue = 0;
let pendingMilestone: G.VoiceId | null = null;
/** Silenced while another tab plays (the sound setting itself is untouched). */
let paused = false;
let watchedCtx: BaseAudioContext | null = null;
let warming = false;

/**
 * Render the big cues' sounds and the cathedral reverb at idle, one piece per idle callback,
 * so a start-over or a new stage does not stall on its first frame. Run after the sound
 * starts, and again after each big moment (the chord and the root may have changed).
 */
function warmAudio(delay = 4000): void {
  if (warming || !audio) return;
  warming = true;
  const ric = (window as Window & { requestIdleCallback?: (cb: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => number }).requestIdleCallback;
  const later = (fn: () => void) => (ric ? ric(() => fn(), { timeout: 4000 }) : window.setTimeout(fn, 200));
  window.setTimeout(() => {
    const steps = audio?.warmSteps() ?? [];
    const next = () => {
      const s = steps.shift();
      if (!s || !audio) {
        warming = false;
        return;
      }
      // Not while a big moment plays: the card and the camera have the frames then.
      if (game.ui.ceremony) {
        steps.unshift(s);
        window.setTimeout(next, 1000);
        return;
      }
      s();
      later(next);
    };
    later(next);
  }, delay);
}

function ensure(): AudioEngine {
  if (!audio) {
    audio = createAudio({ volume: game.ui.volume });
    // Panels cue their own actions (the figure book's mode control, the overtone ladder) and the
    // bridge cues the same action from its event: the same cue twice within 60 ms plays once.
    const cue = audio.cue.bind(audio);
    const last: Record<string, number> = {};
    audio.cue = ((kind: Parameters<AudioEngine['cue']>[0]) => {
      const now = performance.now();
      if (now - (last[kind] ?? -1e9) < 60) return;
      last[kind] = now;
      cue(kind);
    }) as AudioEngine['cue'];
    game.audio = audio;
    unsub = game.on(onEvent);
    applySettings();
    sync(true);
  }
  return audio;
}

function contextState(): string {
  const c = audio?.debug.context as BaseAudioContext | null | undefined;
  return c ? (c.state as string) : 'none';
}

/**
 * Follow the context: browsers suspend or "interrupt" it (iOS when backgrounded or on a call).
 * Then the sound is locked again: the caption says so, and the next gesture resumes it.
 */
function watchContext(): void {
  const c = audio?.debug.context as BaseAudioContext | null | undefined;
  if (!c || c === watchedCtx) return;
  watchedCtx = c;
  c.addEventListener('statechange', () => {
    const running = (c.state as string) === 'running';
    if (running) {
      game.ui.audioReady = true;
      if (game.ui.notice === SOUND_LOCKED) game.ui.notice = null;
    } else if (game.ui.soundOn && !paused) {
      // Suspended on purpose when muted (setEnabled(false)); otherwise the browser did it.
      game.ui.audioReady = false;
    }
  });
}

/**
 * Gesture listeners that create and unlock the engine. They stay installed (cheap: a state
 * check) so a context the browser suspended later is resumed by the next tap or key.
 */
export function installAudio(): () => void {
  const unlock = () => {
    if (paused) return;
    if (audio && game.ui.audioReady && contextState() === 'running') return;
    if (audio && !game.ui.soundOn) return; // muted on purpose: nothing to resume
    const a = ensure();
    a.unlock()
      .then(() => {
        watchContext();
        warmAudio();
        if (contextState() === 'running' || !game.ui.soundOn) {
          game.ui.audioReady = true;
          if (game.ui.notice === SOUND_LOCKED) game.ui.notice = null;
        }
      })
      .catch(() => {
        /* the next gesture tries again */
      });
  };
  const remove = () => {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  return () => {
    remove();
    unsub?.();
    void audio?.dispose();
    audio = null;
    game.audio = null;
  };
}

export const SOUND_LOCKED = 'Sound is off until you tap or press a key.';

/** Stop the bow sound now (the tab is hidden or lost focus; no frame will run to do it). */
export function releaseAudioBow(): void {
  if (!audio) return;
  audio.bow(0);
  lastBow = 0;
}

/** Silence everything while another tab plays; give it back when this tab plays again. */
export function pauseAudio(on: boolean): void {
  paused = on;
  if (on) releaseAudioBow();
  applySettings();
}

/** The tab is visible again: a context the browser suspended may resume without a gesture. */
export function resumeAudio(): void {
  if (!audio || paused || !game.ui.soundOn) return;
  const c = audio.debug.context as BaseAudioContext | null | undefined;
  if (c && (c.state as string) !== 'running' && 'resume' in c) {
    void (c as AudioContext).resume().catch(() => undefined);
  }
}

function applySettings(): void {
  if (!audio) return;
  const want = game.ui.soundOn && !paused;
  if (lastEnabled !== want) {
    lastEnabled = want;
    audio.setEnabled(want);
  }
  if (lastVolume !== game.ui.volume) {
    lastVolume = game.ui.volume;
    audio.setVolume(lastVolume);
  }
}

function sync(force = false): void {
  if (!audio) return;
  const s = game.s;
  const chord = G.chordForAudio(s);
  let sig = '';
  for (const v of chord) sig += `${v.id}:${v.ratio.toFixed(5)}:${v.level.toFixed(2)};`;
  if (force || sig !== chordSig) {
    chordSig = sig;
    audio.setVoices(chord);
  }
  const hz = G.audioRootHz(s);
  if (force || Math.abs(hz - rootHz) > 1e-12 * Math.max(1, hz)) {
    rootHz = hz;
    audio.setFundamental(hz, force ? 0 : 1600);
  }
}

function onEvent(e: G.GameEvent): void {
  if (!audio || game.catchingUp) return;
  const cer = game.ui.ceremony;
  const quiet = !!cer && cer.kind !== 'finale';
  switch (e.type) {
    case 'voiceBought': {
      // The engine raises `milestone` just before the purchase that reached it; only a
      // purchase made by hand sounds it (DESIGN 13.7: autobought milestones play no sound).
      const ms = pendingMilestone === e.id;
      pendingMilestone = null;
      if (e.auto || quiet) break;
      const now = performance.now();
      audio.cue('buy');
      // A milestone, or a first unit, is struck in the voice's own timbre.
      if (ms) audio.strike(e.id, 0.95);
      else if (e.owned === e.count && now - lastBuyCue > 300) audio.strike(e.id, 0.7);
      lastBuyCue = now;
      break;
    }
    case 'milestone':
      pendingMilestone = e.id;
      break;
    case 'modeReached':
      if (!e.auto && !quiet) audio.cue('mode');
      break;
    case 'voiceRevealed':
    case 'featureUnlocked':
      if (!quiet) audio.cue('unlock');
      break;
    case 'chordDiscovered':
      if (!quiet) audio.cue('chord');
      break;
    case 'prestige':
      audio.cue('prestige');
      warmAudio(8000);
      break;
  }
  // Purchases change the chord: follow at once instead of waiting for the next sync.
  if (!quiet && (e.type === 'voiceBought' || e.type === 'movementChanged' || e.type === 'descended')) syncClock = 1;
}

/** Called by the loop every frame. */
export function audioFrame(dt: number): void {
  if (!audio) return;
  applySettings();
  const cer = game.ui.ceremony;
  const owned = !!cer && cer.kind !== 'finale';
  if (owned) {
    hadCeremony = true;
  } else {
    if (hadCeremony) {
      hadCeremony = false;
      sync(false);
      syncClock = 0;
    }
    syncClock += dt;
    if (syncClock >= 0.2) {
      syncClock = 0;
      sync(false);
    }
  }
  // The player's bow, and a bow arm as a soft constant bowing (the arm plays the plate too).
  const s = game.s;
  // bowTarget = max(pressure, arm): with the bow released it is the arm's level.
  const p = owned ? 0 : Math.max(s.bow.pressure, G.bowTarget(s) * 0.35);
  if (p > 0 || lastBow !== 0) {
    if (Math.abs(p - lastBow) > 1e-3 || p > 0) audio.bow(p);
    lastBow = p;
  }
}

/** A new state (load, erase, import): set the chord and root without glides. */
export function audioResync(): void {
  sync(true);
}
