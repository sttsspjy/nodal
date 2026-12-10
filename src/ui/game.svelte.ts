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
  });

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
    for (const e of events) for (const l of this.#listeners) l(e);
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
  startCeremony(kind: CeremonyKind, data?: Record<string, unknown>, safetyMs = kind === 'finale' ? 90_000 : 20_000): void {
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
