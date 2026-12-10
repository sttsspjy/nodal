// The game loop and the save: load, offline catch-up, requestAnimationFrame ticks, autosave.
//
// Every frame: G.setBow (input) → G.tick (dt clamped to 0.25 s, × debug speed) → events → bump
// → plate and audio bridges → frame callbacks (readout, room light). While the tab is hidden the
// loop stops; on return the time away is applied (the offline report if it was over a minute).
// Progress is saved every G.AUTOSAVE_MS, on hide and on pagehide; a refused write shows the
// save-failed line and keeps trying.
//
// While a ceremony plays the engine stands still (the plate and the sound are frozen, so the
// state must not drift from them: no autobought modes, no purchases). The time is held and
// applied in one tick on the first frame after the ceremony, before the bridges resync. A save
// made meanwhile is stamped that much earlier, so a reload counts the held time as time away.

import * as G from '../game';
import { game } from './game.svelte';
import { bow, onBowStart, installKeyboardBow } from './bridge/input';
import { plateFrame } from './bridge/plate';
import { audioFrame, audioResync, installAudio } from './bridge/audio';
import { params, savingDisabled, clock, installDebug, measureFps } from './debug';
import { loadPrefs } from './settings/prefs';

export const SAVE_KEY = 'nodal.save';
export const SAVE_FAILED = 'Could not save on this device. Copy a save code from Settings to keep your progress.';
const OFFLINE_SHEET_AFTER = 60;

export interface FrameInfo {
  dt: number;
  now: number;
  rates: G.Rates;
  /** Resonance that changed outside the tick since the last frame (purchases, resets, offline). */
  discrete: number;
}

type FrameCb = (f: FrameInfo) => void;
const frameCbs = new Set<FrameCb>();

/** Run something after every game frame (cheap DOM writes only). Returns the unsubscribe. */
export function onFrame(cb: FrameCb): () => void {
  frameCbs.add(cb);
  return () => frameCbs.delete(cb);
}

let rafId = 0;
let last = 0;
let lastRes = 0;
let hiddenAt = 0;
let writesBlocked = savingDisabled;
/** Game seconds held back during a ceremony, and the same span in wall-clock ms (for saves). */
let heldSeconds = 0;
let heldWallMs = 0;
let rates: G.Rates = G.production(game.s);
let started = false;

/** The production rates of the last frame (shared so nobody recomputes them). */
export function frameRates(): G.Rates {
  return rates;
}

// ---------------------------------------------------------------------------
// Save

/** The save stamp: now, less any time a ceremony is holding back (it is still owed). */
function saveStamp(): number {
  return Date.now() - heldWallMs;
}

function save(): boolean {
  if (writesBlocked || game.ui.intro) return false;
  try {
    const now = saveStamp();
    localStorage.setItem(SAVE_KEY, G.serialize(game.s, now));
    game.ui.lastSavedAt = now;
    if (game.ui.notice === SAVE_FAILED) game.ui.notice = null;
    return true;
  } catch {
    game.ui.notice = SAVE_FAILED;
    return false;
  }
}

function readSave(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

/** Deliver catch-up events quietly (no cues or kicks for things that happened while away). */
function emitQuiet(): void {
  const events = G.drainEvents(game.s);
  if (!events.length) return;
  game.catchingUp = true;
  try {
    game.emit(events);
  } finally {
    game.catchingUp = false;
  }
}

/** Apply `seconds` away. Over a minute: the offline report. Under: plain ticks at full strength. */
function catchUp(seconds: number): void {
  if (!(seconds > 0)) return;
  const s = game.s;
  if (seconds > OFFLINE_SHEET_AFTER) {
    const report = G.applyOffline(s, seconds);
    emitQuiet();
    game.bump();
    if (!game.ui.ceremony && !game.ui.intro && report.resonanceGained > 0) game.openSheet('offline', report);
  } else {
    G.setBow(s, 0);
    G.tick(s, seconds);
    emitQuiet();
    game.bump();
  }
}

/** The ceremony is over: apply the time it held, at full strength, quietly (no burst of cues). */
function releaseHeld(): void {
  const seconds = heldSeconds;
  heldSeconds = 0;
  heldWallMs = 0;
  if (!(seconds > 0)) return;
  G.setBow(game.s, 0);
  G.tick(game.s, seconds);
  emitQuiet();
  game.bump();
}

// ---------------------------------------------------------------------------
// The frame

function frame(now: number): void {
  rafId = requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000);
  last = now;
  const dt = Math.min(raw, 0.25) * clock.speed;
  const s = game.s;
  const cer = game.ui.ceremony;
  // Before `discrete` is measured, so the held gain rolls in the readout like any other jump.
  if (!cer && heldSeconds > 0) releaseHeld();
  const discrete = s.resonance - lastRes;
  if (cer) {
    heldSeconds += dt;
    heldWallMs += Math.min(raw, 0.25) * 1000;
  } else {
    G.setBow(s, bow.pressure);
    G.tick(s, dt);
  }
  const events = G.drainEvents(s);
  if (events.length) game.emit(events);
  game.bump();

  rates = G.production(s);
  game.glowBoost *= Math.exp(-raw / 0.9);
  if (game.glowBoost < 1e-3) game.glowBoost = 0;
  if (!game.ui.bowHintDone && s.stats.bowSeconds >= 3) game.ui.bowHintDone = true;

  plateFrame(rates);
  audioFrame(raw);
  const info: FrameInfo = { dt, now, rates, discrete };
  for (const cb of frameCbs) {
    try {
      cb(info);
    } catch (e) {
      console.error(e);
    }
  }
  lastRes = game.s.resonance;
}

function startFrames(): void {
  if (rafId) return;
  last = performance.now();
  rafId = requestAnimationFrame(frame);
}

function stopFrames(): void {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}

// ---------------------------------------------------------------------------
// Public actions used by Settings and the debug hooks

/** Replace the whole state (erase, import, jump). The bridges resync on the next frame. */
function replace(next: G.GameState): void {
  heldSeconds = 0; // time held for the old state does not belong to the new one
  heldWallMs = 0;
  G.drainEvents(next);
  game.replaceState(next);
  audioResync();
}

export function eraseSave(): void {
  if (!writesBlocked) {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* nothing to erase */
    }
  }
  game.closeSheet();
  game.ui.settingsOpen = false;
  game.ui.tab = 'voices';
  replace(G.newGame());
  game.ui.bowHintDone = false;
  game.ui.intro = true;
  game.ui.notice = 'Save erased.';
}

/** Paste a save code. Returns an error line for the player, or null when it loaded. */
export function importCode(text: string): string | null {
  const r = G.importSave(text);
  if (r.error) return 'That code is not a Nodal save. Copy it again from Settings and paste the whole thing.';
  replace(r.state);
  game.ui.intro = false;
  game.ui.bowHintDone = r.state.stats.bowSeconds >= 3;
  save();
  return null;
}

export function exportCode(): string {
  return G.exportSave(game.s, saveStamp());
}

function jump(point: G.JumpPoint): void {
  writesBlocked = true; // a debug state must never overwrite the real save
  replace(G.debugJumpTo(point));
  game.ui.intro = false;
  game.ui.bowHintDone = true;
}

// ---------------------------------------------------------------------------
// Boot

function loadInitial(): { intro: boolean; report: G.OfflineReport | null } {
  if (params.jump) {
    game.replaceState(G.debugJumpTo(params.jump));
    return { intro: false, report: null };
  }
  if (params.fresh) {
    game.replaceState(G.newGame());
    return { intro: !params.nointro, report: null };
  }
  const raw = readSave();
  if (!raw) {
    game.replaceState(G.newGame());
    return { intro: !params.nointro, report: null };
  }
  const r = G.deserialize(raw);
  if (r.error) {
    // Never lose progress: keep the unreadable save aside before anything can overwrite it.
    try {
      localStorage.setItem(`${SAVE_KEY}.unreadable-${Date.now()}`, raw);
    } catch {
      /* storage full: the original stays where it is until the next save */
    }
    game.replaceState(r.state);
    game.ui.notice = 'The save on this device could not be read, so a new game began. The old save is kept aside.';
    return { intro: true, report: null };
  }
  game.replaceState(r.state);
  const away = G.offlineSecondsSince(r.state, Date.now());
  let report: G.OfflineReport | null = null;
  if (away > OFFLINE_SHEET_AFTER) report = G.applyOffline(r.state, away);
  else if (away > 0) {
    G.setBow(r.state, 0);
    G.tick(r.state, away);
  }
  return { intro: false, report };
}

const FAKE_REPORT: G.OfflineReport = {
  awaySeconds: 6 * 3600 + 12 * 60,
  simulatedSeconds: 3 * 3600 + 6 * 60,
  capped: false,
  capSeconds: 8 * 3600,
  efficiency: 0.5,
  resonanceGained: 1.42e9,
  recordingsGained: 0,
  captures: {},
  modesGained: 2,
  voicesBought: 0,
  events: [],
};

/** Load, catch up, start the loop. Call once before mounting the app. */
export function boot(): void {
  if (started) return;
  started = true;
  loadPrefs();
  const { intro, report } = loadInitial();
  if (params.grant > 0) G.debugGrant(game.s, { resonance: params.grant });
  G.drainEvents(game.s);
  game.ui.intro = intro;
  game.ui.bowHintDone = game.s.stats.bowSeconds >= 3;
  lastRes = game.s.resonance;
  rates = G.production(game.s);

  if (params.tab === 'settings') game.ui.settingsOpen = true;
  else if (params.tab) game.ui.tab = params.tab;
  if (params.sheet === 'offline') game.openSheet('offline', report ?? FAKE_REPORT);
  else if (params.sheet) game.openSheet(params.sheet);
  else if (report && report.resonanceGained > 0) game.openSheet('offline', report);

  game.setSaver(save);
  onBowStart(() => {
    if (game.ui.intro) game.ui.intro = false;
  });
  installKeyboardBow();
  installAudio();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      save();
      stopFrames();
      hiddenAt = Date.now();
      bow.key = false;
      bow.pointer = false;
    } else {
      const away = hiddenAt ? (Date.now() - hiddenAt) / 1000 : 0;
      hiddenAt = 0;
      if (game.ui.ceremony && away > 0) {
        // Still mid-ceremony: the time away joins the held time and is applied when it ends.
        heldSeconds += away;
        heldWallMs += away * 1000;
      } else catchUp(away);
      startFrames();
    }
  });
  window.addEventListener('pagehide', () => save());
  window.addEventListener('beforeunload', () => save());
  setInterval(() => {
    if (!document.hidden) save();
  }, G.AUTOSAVE_MS);

  installDebug(
    {
      jump,
      grant(g) {
        G.debugGrant(game.s, typeof g === 'number' ? { resonance: g } : g);
        game.bump();
      },
      speed(n) {
        if (Number.isFinite(n) && n > 0) clock.speed = n;
        return clock.speed;
      },
      bow(on) {
        bow.forced = !!on;
        if (on && game.ui.intro) game.ui.intro = false;
      },
      fps: measureFps,
    },
    { game, G },
  );

  // A save written now records the time, so a reload a second later is not "time away".
  save();
  startFrames();
}
