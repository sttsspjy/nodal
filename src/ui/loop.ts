// The game loop and the save: load, offline catch-up, requestAnimationFrame ticks, autosave.
//
// Every frame: G.setBow (input) → G.tick (dt clamped to 0.25 s, × debug speed) → events → bump
// → plate and audio bridges → frame callbacks (readout, room light). While the tab is hidden the
// loop stops and the bow is released; on return the time away is applied. A visible frame longer
// than 0.25 s (a stall, a sleep the browser did not report) sends the excess the same way.
//
// Time away, one rule everywhere (load, hidden tab, long frame, a long ceremony): the first
// minute at full strength (plain ticks), the rest by the offline rules (cap, efficiency), with
// the offline report.
//
// Saving: every G.AUTOSAVE_MS, on hide, and on pagehide unless already hidden (the hide save
// holds the right stamp; a later one would claim the time away had been played). A refused
// write shows the save-failed line and keeps trying. One tab writes: a tab that starts, or
// "Play here", claims the save; the others stop and offer "Play here".
//
// While a ceremony plays the engine stands still (the plate and the sound are frozen, so the
// state must not drift from them: no autobought modes, no purchases). The time is held and
// applied on the first frame after the ceremony, before the bridges resync. During the finale
// the bow still moves (the plate stays open to bow). A save made meanwhile is stamped that much
// earlier, so a reload counts the held time as time away.

import * as G from '../game';
import { game } from './game.svelte';
import { bow, onBowStart, installKeyboardBow, releaseBow } from './bridge/input';
import { plateFrame, releasePlateBow } from './bridge/plate';
import { audioFrame, audioResync, installAudio, releaseAudioBow, pauseAudio, resumeAudio } from './bridge/audio';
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
/** Of the held time, how much the tab spent hidden; and whether the finale did the holding. */
let heldAwaySeconds = 0;
let heldFinale = false;
/** Another tab claimed the save: this one has stopped (see installTabGuard). */
let yielded = false;
const TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
let channel: BroadcastChannel | null = null;
let rates: G.Rates = G.production(game.s);
let started = false;

/** The production rates of the last frame (shared so nobody recomputes them). */
export function frameRates(): G.Rates {
  return rates;
}

// ---------------------------------------------------------------------------
// Save

/**
 * The save stamp: the moment the state is true for (now, or when the tab was hidden: the loop
 * has not run since), less any time a ceremony is holding back (it is still owed).
 */
function saveStamp(): number {
  return (hiddenAt || Date.now()) - heldWallMs;
}

/** A debug hook changed the game: never write this visit's state into the real save. */
function blockWrites(why: string): void {
  if (!writesBlocked) console.info(`[nodal] Saving is off for this visit: ${why} changes the game. Reload without it to save again.`);
  writesBlocked = true;
  game.ui.savingOff = true;
}

function save(): boolean {
  if (writesBlocked || yielded || game.ui.intro) return false;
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

/**
 * Apply `seconds` away to a state: the first minute at full strength (plain ticks), anything
 * beyond by the offline rules (cap, efficiency). Returns the report when those applied. One rule,
 * so 61 s away is never worth less than 59 s.
 */
function applyAway(s: G.GameState, seconds: number): G.OfflineReport | null {
  if (!(seconds > 0)) return null;
  const full = Math.min(seconds, OFFLINE_SHEET_AFTER);
  const earned = s.totalEarned;
  G.setBow(s, 0);
  G.tick(s, full);
  if (seconds <= OFFLINE_SHEET_AFTER) return null;
  const firstMinute = Math.max(0, s.totalEarned - earned);
  const report = G.applyOffline(s, seconds - full);
  report.awaySeconds = seconds;
  report.resonanceGained += firstMinute;
  return report;
}

function mergeReports(a: G.OfflineReport, b: G.OfflineReport): G.OfflineReport {
  const captures: G.OfflineReport['captures'] = { ...a.captures };
  for (const [k, n] of Object.entries(b.captures) as [keyof G.OfflineReport['captures'], number | undefined][]) {
    captures[k] = (captures[k] ?? 0) + (n ?? 0);
  }
  return {
    awaySeconds: a.awaySeconds + b.awaySeconds,
    simulatedSeconds: a.simulatedSeconds + b.simulatedSeconds,
    capped: a.capped || b.capped,
    capSeconds: b.capSeconds,
    efficiency: b.efficiency,
    resonanceGained: a.resonanceGained + b.resonanceGained,
    recordingsGained: a.recordingsGained + b.recordingsGained,
    captures,
    modesGained: a.modesGained + b.modesGained,
    voicesBought: a.voicesBought + b.voicesBought,
    events: [...a.events, ...b.events],
  };
}

/** Show an offline report; a second one while the first is still open is merged into it. */
function offerReport(report: G.OfflineReport): void {
  if (game.ui.ceremony || game.ui.intro || !(report.resonanceGained > 0)) return;
  if (game.ui.sheet === 'offline' && game.ui.sheetData) {
    game.ui.sheetData = mergeReports(game.ui.sheetData as G.OfflineReport, report);
  } else game.openSheet('offline', report);
}

/** Apply `seconds` away to the live game, quietly (no cues for what happened meanwhile). */
function catchUp(seconds: number, report = true): void {
  if (!(seconds > 0)) return;
  const r = applyAway(game.s, seconds);
  emitQuiet();
  game.bump();
  if (r && report) offerReport(r);
}

/**
 * The ceremony is over: apply the time it held by the same rules as any time away. A finale the
 * player sat through is not reported as an absence (only time the tab spent hidden is).
 */
function releaseHeld(): void {
  const seconds = heldSeconds;
  const report = !heldFinale || heldAwaySeconds > OFFLINE_SHEET_AFTER;
  heldSeconds = 0;
  heldWallMs = 0;
  heldAwaySeconds = 0;
  heldFinale = false;
  catchUp(seconds, report);
}

/** The finale holds the game but leaves the plate open to bow: only the bow moves. */
function advanceBowOnly(s: G.GameState, dt: number): void {
  G.setBow(s, bow.pressure);
  const [amp, vel] = G.advanceBow(s.bow.amp, s.bow.vel, G.bowTarget(s), dt, G.ringDownTau(s));
  s.bow.amp = amp;
  s.bow.vel = vel;
}

/** Let go of the bow everywhere at once (hidden tab, another tab): no frame will run to do it. */
function releaseInput(): void {
  releaseBow();
  G.setBow(game.s, 0);
  releaseAudioBow();
  releasePlateBow();
}

// ---------------------------------------------------------------------------
// The frame

function frame(now: number): void {
  rafId = requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000);
  last = now;
  const step = Math.min(raw, 0.25);
  const dt = step * clock.speed;
  const s = game.s;
  const cer = game.ui.ceremony;
  // Both before `discrete` is measured, so these gains roll in the readout like any other jump.
  if (!cer && heldSeconds > 0) releaseHeld();
  // A frame longer than 0.25 s: the excess is time away, never dropped.
  if (!cer && raw > step) catchUp((raw - step) * clock.speed);
  const discrete = s.resonance - lastRes;
  if (cer) {
    heldSeconds += raw * clock.speed;
    heldWallMs += raw * 1000;
    if (cer.kind === 'finale') {
      heldFinale = true;
      advanceBowOnly(s, dt);
    }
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
  heldAwaySeconds = 0;
  heldFinale = false;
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
  blockWrites('a debug jump'); // a debug state must never overwrite the real save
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
  if (params.min !== null) {
    game.replaceState(G.debugJumpMinutes(params.min));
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
      // Kept aside now: clear it from the save slot, so the next load does not copy it again.
      if (!writesBlocked) localStorage.removeItem(SAVE_KEY);
    } catch {
      /* storage full: the original stays where it is until the next save */
    }
    game.replaceState(r.state);
    game.ui.notice = 'The save on this device could not be read, so a new game began. The old save is kept aside.';
    return { intro: true, report: null };
  }
  game.replaceState(r.state);
  const report = applyAway(r.state, G.offlineSecondsSince(r.state, Date.now()));
  return { intro: false, report };
}

// ---------------------------------------------------------------------------
// One tab writes the save

function claim(): void {
  try {
    channel?.postMessage({ type: 'claim', id: TAB_ID });
  } catch {
    /* the channel is gone; the storage event still guards */
  }
}

/** Another tab took over: stop, write nothing, offer "Play here". */
function yieldToOther(): void {
  if (yielded || writesBlocked) return;
  yielded = true;
  game.ui.elsewhere = true;
  stopFrames();
  releaseInput();
  pauseAudio(true);
}

/**
 * "Play here": take the save back. The other tab wrote last, so its save is the truth: load it,
 * apply the time since its stamp, and claim (the other tab stops in turn).
 */
export function playHere(): void {
  if (!yielded) return;
  const raw = readSave();
  if (raw) {
    const r = G.deserialize(raw);
    if (!r.error) {
      replace(r.state);
      const report = applyAway(r.state, G.offlineSecondsSince(r.state, Date.now()));
      G.drainEvents(r.state);
      game.ui.intro = false;
      game.ui.bowHintDone = r.state.stats.bowSeconds >= 3;
      if (report) offerReport(report);
    }
  }
  yielded = false;
  game.ui.elsewhere = false;
  hiddenAt = 0;
  lastRes = game.s.resonance;
  pauseAudio(false);
  claim();
  save();
  startFrames();
}

function installTabGuard(): void {
  if (writesBlocked) return; // a debug visit never writes: it neither takes over nor stops
  try {
    channel = new BroadcastChannel('nodal');
    channel.onmessage = (e: MessageEvent) => {
      const m = e.data as { type?: string; id?: string } | null;
      if (m?.type === 'claim' && m.id !== TAB_ID) yieldToOther();
    };
  } catch {
    channel = null;
  }
  // Fallback (and old tabs): another tab wrote the save, so it is the one playing.
  window.addEventListener('storage', (e) => {
    if (e.key === SAVE_KEY && e.newValue !== null) yieldToOther();
  });
  claim();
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
  game.ui.savingOff = writesBlocked;
  if (writesBlocked) console.info('[nodal] Saving is off for this visit (debug parameters in the address).');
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
      if (hiddenAt) return;
      save();
      stopFrames();
      hiddenAt = Date.now();
      releaseInput();
    } else {
      if (!hiddenAt) return;
      const away = (Date.now() - hiddenAt) / 1000;
      hiddenAt = 0;
      if (yielded) return; // another tab is playing: stay stopped
      if (game.ui.ceremony && away > 0) {
        // Still mid-ceremony: the time away joins the held time and is applied when it ends
        // (by the offline rules, with the report: see releaseHeld).
        heldSeconds += away;
        heldWallMs += away * 1000;
        heldAwaySeconds += away;
      } else catchUp(away);
      resumeAudio();
      startFrames();
    }
  });
  // While hidden the hide save already holds this state with the right stamp; a write now would
  // stamp it with the closing time and lose the time away.
  window.addEventListener('pagehide', () => {
    if (!hiddenAt) save();
  });
  window.addEventListener('beforeunload', () => {
    if (!hiddenAt) save();
  });
  setInterval(() => {
    if (!document.hidden) save();
  }, G.AUTOSAVE_MS);

  installDebug(
    {
      jump,
      grant(g) {
        blockWrites('__nodal.grant');
        G.debugGrant(game.s, typeof g === 'number' ? { resonance: g } : g);
        game.bump();
      },
      speed(n) {
        if (Number.isFinite(n) && n > 0) {
          if (n !== 1) blockWrites('__nodal.speed');
          clock.speed = n;
        }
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

  installTabGuard();
  // A save written now records the time, so a reload a second later is not "time away".
  save();
  startFrames();
}
