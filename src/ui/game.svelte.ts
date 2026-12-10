// The UI's handle on the game: the one shared contract between every Svelte component.
//
// The engine mutates a plain GameState in place (thousands of writes per tick), so the state is
// held raw (no deep proxy) and a version counter `v` is bumped after every frame and action.
// Components subscribe by reading `game.v` inside a derived:
//
//   const chord = $derived.by(() => { game.v; return G.chordView(game.s); });
//
// Rules:
// - Mutate the game ONLY through `game.act(fn)` (actions) or the frame loop (tick). Never write to
//   `game.s` fields from a component.
// - Feedback (audio cues, plate kicks) is routed by listeners on `game.on(...)`; components
//   that need to react to an engine event (a chord found, a capture) subscribe there and must
//   unsubscribe on destroy (the return value of `on` does it).
// - `game.plate` / `game.audio` may be null (WebGL missing, audio not yet unlocked): always
//   guard with `?.`.
// - While `game.ui.ceremony` is non-null, a ceremony owns the plate's drive/figure and the audio
//   master: the per-frame bridges must not override what it sets (see the shell's bridges).

import * as G from '../game';
import type { ActionResult, GameEvent, GameState, Figure } from '../game';
import type { Plate } from '../plate';
import type { AudioEngine } from '../audio';

export type Tab = 'voices' | 'tuning' | 'overtones' | 'figures' | 'stations' | 'depth';
export type SheetKind = 'offline' | 'ringOut' | 'rest' | 'descend' | 'erase' | 'ending';
export type CeremonyKind = 'ringOut' | 'rest' | 'descend' | 'finale';
export type BuyAmountUI = 1 | 10 | 'max';

export interface Ceremony {
  kind: CeremonyKind;
  /** performance.now() at start. */
  startedAt: number;
  /** Payload for the ceremony (e.g. overtones gained, movement reached, octaves descended). */
  data?: Record<string, unknown>;
}

export interface UiState {
  tab: Tab;
  /** Settings replaces the score column (desktop) / page (phone). */
  settingsOpen: boolean;
  sheet: SheetKind | null;
  /** Data for the open sheet (e.g. the offline report). */
  sheetData: unknown;
  ceremony: Ceremony | null;
  buyAmount: BuyAmountUI;
  /** Effective reduced-motion flag (system preference or the setting). */
  reducedMotion: boolean;
  /** 'system' | 'on' | 'off' as chosen in Settings. */
  reducedMotionSetting: 'system' | 'on' | 'off';
  soundOn: boolean;
  volume: number;
  /** A figure shown as a ghost over the plate for a few seconds (figure book preview). */
  ghostFigure: Figure | null;
  /** True once the player has bowed for 3 s in total (hides the first-session hint). */
  bowHintDone: boolean;
  /** Phone layout active (set by the shell from a media query). */
  phone: boolean;

  // ---- Added by the shell (UI lead). Read freely; the shell owns the writes unless noted. ----
  /** First load: the intro is showing (score column shows the title and Chladni's line). */
  intro: boolean;
  /** One short line for the player (save failed, sound locked, save erased). null = none. */
  notice: string | null;
  /** Text for the hidden polite live region (purchases, milestones, chords). Use game.announce(). */
  announcement: string;
  /** Date.now() of the last successful save, 0 = never. */
  lastSavedAt: number;
  /** True once the AudioContext has been unlocked by a gesture. */
  audioReady: boolean;
  /** Set when the plate cannot be drawn (WebGL 2 missing): the message to show instead. */
  plateError: string | null;
  /** Phone only: 0 = plate full size, 1 = docked as a 64 px square (scroll-linked). */
  dock: number;
  /**
   * Replaces the plate caption's mode and chord blocks while set (DESIGN 13.3 first capture,
   * 13.4 "Sixteen octaves down: the Sun." during a descent). Ceremonies may write it; set it
   * back to null when done. `lamp` draws the title in lamp.
   */
  captionOverride: { title: string; sub?: string; lamp?: boolean } | null;
  /** Room light offset, -1..0 (a descent dims the room 3 % per octave). Ceremonies may write it. */
  roomDim: number;
  /**
   * Replaces the resonance readout (and the phone's docked readout) while set: a ceremony's
   * "+14 overtones" in the readout's place (DESIGN 6.3 at 7.2 s, 13.4, 13.5). Ceremonies may
   * write it; set it back to null when done (the real number then returns).
   * - `text`: shown in place of the number, as plain text.
   * - `value`: if given, the number rolls up from 0 to it with the number spring and is shown
   *   as `{prefix}{count}` (prefix defaults to "+"); `text` is then ignored. Assigning a new
   *   value to the same object rolls on from where it is.
   * - `tone`: 'overtone' draws it in bronze, 'ink' in the text colour.
   * - `unit`: replaces the italic "resonance" under the number (e.g. "overtones"); the
   *   per-second rate is hidden while the override is set.
   */
  readoutOverride: ReadoutOverride | null;
  /** Saving is off for this visit (a debug link or hook was used). */
  savingOff: boolean;
  /** Another tab took over the save: this one has stopped and offers "Play here". */
  elsewhere: boolean;
}

export interface ReadoutOverride {
  text: string;
  tone: 'overtone' | 'ink';
  value?: number;
  prefix?: string;
  unit?: string;
}

type Listener = (e: GameEvent) => void;

class GameHandle {
  /** The engine state. Replaced wholesale only on load / erase / debug jump. */
  s: GameState = $state.raw(G.newGame());
  /** Change counter: read it in a $derived to re-run when the game changes. */
  v = $state(0);
  plate: Plate | null = $state.raw(null);
  audio: AudioEngine | null = $state.raw(null);
  ui: UiState = $state({
    tab: 'voices',
    settingsOpen: false,
    sheet: null,
    sheetData: null,
    ceremony: null,
    buyAmount: 1,
    reducedMotion: false,
    reducedMotionSetting: 'system',
    soundOn: true,
    volume: 0.7,
    ghostFigure: null,
    bowHintDone: false,
    phone: false,
    intro: false,
    notice: null,
    announcement: '',
    lastSavedAt: 0,
    audioReady: false,
    plateError: null,
    dock: 0,
    captionOverride: null,
    roomDim: 0,
    readoutOverride: null,
    savingOff: false,
    elsewhere: false,
  });

  /**
   * True while the shell delivers catch-up events (offline report, return from a hidden tab):
   * listeners should skip sounds and plate kicks for them. Plain field, not reactive.
   */
  catchingUp = false;

  /** Room glow boost (0..1); the shell decays it with tau 900 ms. Plain field. */
  glowBoost = 0;

  #saver: (() => boolean) | null = null;

  /** Brighten the room for a moment (mode change, ceremonies). Decays on its own. */
  glow(level = 1): void {
    this.glowBoost = Math.max(this.glowBoost, Math.min(1, level));
  }

  /** Say something to screen readers (polite). */
  announce(text: string): void {
    // Re-setting the same string would not be re-read; toggle a trailing space.
    this.ui.announcement = this.ui.announcement === text ? text + ' ' : text;
  }

  /** Open a sheet (focus returns to the element that had it when the sheet closes). */
  openSheet(kind: SheetKind, data: unknown = null): void {
    this.ui.sheetData = data;
    this.ui.sheet = kind;
  }

  closeSheet(): void {
    this.ui.sheet = null;
  }

  /** Save now (no-op under ?nosave / ?jump / ?fresh). Returns false if the browser refused. */
  save(): boolean {
    return this.#saver ? this.#saver() : false;
  }

  /** The loop registers the real saver. */
  setSaver(fn: () => boolean): void {
    this.#saver = fn;
  }

  #listeners = new Set<Listener>();

  /** Mark the game as changed (re-runs every derived that reads `v`). */
  bump(): void {
    this.v++;
  }

  /** Subscribe to engine events. Returns the unsubscribe function. */
  on(fn: Listener): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  /** Deliver events to every listener (the frame loop and `act` call this). */
  emit(events: GameEvent[]): void {
    for (const e of events) {
      for (const l of this.#listeners) {
        try {
          l(e);
        } catch (err) {
          // One broken listener must not stop the frame loop or the other listeners.
          console.error(err);
        }
      }
    }
  }

  /**
   * Run an engine action against the state, deliver its events, bump the version.
   * On failure plays the gentle `deny` cue unless `quiet` is set. Returns the result unchanged.
   */
  act<R extends ActionResult>(fn: (s: GameState) => R, opts: { quiet?: boolean } = {}): R {
    const r = fn(this.s);
    this.emit(G.drainEvents(this.s));
    this.bump();
    if (!r.ok && !opts.quiet) this.audio?.cue('deny');
    return r;
  }

  /** Swap in a whole new state (load, erase, debug jump). */
  replaceState(next: GameState): void {
    this.s = next;
    this.bump();
  }

  #ceremonyTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Begin a full-window ceremony. Call it BEFORE the engine action that resets the run
   * (ringOut / rest / descend / playFirstSound), so the bridges stop driving the plate first.
   * The Ceremonies component plays it and calls endCeremony(); a safety timer ends it anyway.
   */
  startCeremony(kind: CeremonyKind, data?: Record<string, unknown>, safetyMs = kind === 'finale' ? 15 * 60_000 : 20_000): void {
    this.ui.ceremony = { kind, startedAt: performance.now(), data };
    if (this.#ceremonyTimer) clearTimeout(this.#ceremonyTimer);
    this.#ceremonyTimer = setTimeout(() => this.endCeremony(), safetyMs);
  }

  /** End the current ceremony; the bridges resync the plate and audio to the game state. */
  endCeremony(): void {
    if (this.#ceremonyTimer) clearTimeout(this.#ceremonyTimer);
    this.#ceremonyTimer = null;
    this.ui.ceremony = null;
    this.bump();
  }
}

export const game = new GameHandle();
export type { GameHandle };
