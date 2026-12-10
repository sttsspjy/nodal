// Nodal engine: core types. Pure data, no DOM.

export const VOICE_IDS = [
  'fork', 'glass', 'string', 'bowl', 'pipe', 'bell',
  'choir', 'nave', 'whale', 'storm', 'earth',
  'sun', 'pulsar', 'perseus', 'first',
] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

export type Movement = 1 | 2 | 3;
export type Shape = 'square' | 'circle' | 'sphere';

/**
 * A Chladni figure, in the same convention as docs/PLATE_API.md (pass it straight
 * to plate.setFigure).
 * - square: (m, n) with m < n; variant 0 = difference, 1 = sum of the two cos·cos terms.
 * - circle: m = nodal circles counting the rim (≥ 1), n = nodal diameters.
 * - sphere: l = degree, m = order (0..l). `n` mirrors `l` (the plate reads the degree from n).
 */
export interface Figure {
  shape: Shape;
  m: number;
  n: number;
  variant?: number;
  l?: number;
}

export const PHENOMENON_IDS = ['evensong', 'impulse', 'whalesong', 'infrasound', 'hum'] as const;
export type PhenomenonId = (typeof PHENOMENON_IDS)[number];

/** Automation toggles. A toggle only acts if the matching upgrade is owned. */
export const AUTO_KEYS = ['workshop', 'earth', 'sky', 'modes', 'tune', 'array'] as const;
export type AutoKey = (typeof AUTO_KEYS)[number];

export interface VoiceState {
  owned: number;
  /** Ever revealed (persists across resets). */
  revealed: boolean;
  /** Just-intonation ratio id, e.g. '3/2'. '1/1' = the fundamental. */
  ratio: string;
}

export interface StationState {
  /** Plate coordinates, -1..1, inside the unit circle. */
  x: number;
  y: number;
  placed: boolean;
  target: PhenomenonId;
  /** 0..1 progress toward the next capture. */
  progress: number;
  /** 0..1 placement quality, cached (recomputed when placed or the Earth figure changes). */
  quality: number;
}

export interface BowState {
  /** Manual bow pressure requested by the player, 0..1. */
  pressure: number;
  /** Plate amplitude (0..~1.1). Production while bowing scales with amp². */
  amp: number;
  /** d(amp)/dt. */
  vel: number;
}

export interface GameStats {
  ringOuts: number;
  rests: number;
  descents: number;
  purchases: number;
  manualPurchases: number;
  bowSeconds: number;
  /** Game time when each movement was entered: [0, t2, t3]. -1 = not yet. */
  movementAt: [number, number, number];
  firstRingOutAt: number;
  bestRunEarned: number;
  longestRun: number;
}

export type GameEvent =
  | { type: 'voiceRevealed'; t: number; id: VoiceId }
  | { type: 'voiceBought'; t: number; id: VoiceId; count: number; owned: number; auto: boolean }
  | { type: 'milestone'; t: number; id: VoiceId; owned: number; mult: number }
  | { type: 'modeReached'; t: number; mode: number; figure: Figure; firstTime: boolean; auto: boolean }
  | { type: 'featureUnlocked'; t: number; feature: FeatureId }
  | { type: 'ratioUnlocked'; t: number; ratio: string }
  | { type: 'chordDiscovered'; t: number; id: string; name: string }
  | { type: 'upgradeBought'; t: number; id: string; name: string }
  | { type: 'ringOutReady'; t: number }
  | { type: 'prestige'; t: number; kind: 'ringOut' | 'rest' | 'descend'; overtones: number; runTime: number }
  | { type: 'movementChanged'; t: number; movement: Movement }
  | { type: 'restReady'; t: number }
  | { type: 'stationCapture'; t: number; station: number; phenomenon: PhenomenonId; firstTime: boolean; detail: string; recordings: number }
  | { type: 'stationsAdded'; t: number; count: number }
  | { type: 'descended'; t: number; from: number; to: number }
  | { type: 'descentReady'; t: number }
  | { type: 'endingReady'; t: number }
  | { type: 'ending'; t: number };

export type GameEventType = GameEvent['type'];

export type FeatureId = 'bow' | 'modes' | 'tuning' | 'ringOut' | 'overtones' | 'stations' | 'descent' | 'freePlay';

export interface GameState {
  version: number;
  /** Seeded RNG state (uint32). Only cosmetic choices use it. */
  rng: number;
  /** Total simulated game seconds. */
  time: number;
  /** Seconds since the last reset (ring out / rest / descent). */
  runTime: number;
  movement: Movement;
  resonance: number;
  /** Resonance earned during the current run (drives overtone gain and depth). */
  runEarned: number;
  totalEarned: number;
  voices: Record<VoiceId, VoiceState>;
  /** Current mode index within this run (0 = the first figure of the movement). */
  mode: number;
  /** Highest mode index ever reached, per movement (index 0 = Movement I). */
  bestMode: [number, number, number];
  /** Figure book: figure keys in the order first seen (see figureKey()). */
  figures: string[];
  features: FeatureId[];
  /** Unlocked ratio ids, in unlock order. */
  ratios: string[];
  /** Discovered named chord ids. */
  chords: string[];
  overtones: number;
  overtonesEarned: number;
  upgrades: string[];
  bow: BowState;
  auto: Record<AutoKey, boolean>;
  /** Seconds accumulated toward the next automation pass. */
  autoClock: number;
  stations: StationState[];
  recordings: number;
  captures: Record<PhenomenonId, number>;
  /** Octaves descended below middle C (Movement III). */
  depth: number;
  maxDepth: number;
  ended: boolean;
  endedAt: number;
  /** One-shot flags (per run flags are cleared on reset). */
  flags: Record<string, boolean>;
  /** Keys of newly revealed things the UI has not acknowledged (see markSeen). */
  unseen: string[];
  stats: GameStats;
  /** Transient. Drained by the UI with drainEvents(). Not saved. */
  events: GameEvent[];
  /** Wall-clock ms of the last serialize() that passed nowMs (for offline progress). */
  savedAtMs: number;
}

export type ActionResult =
  | { ok: true; detail?: string }
  | { ok: false; reason: FailReason; message: string };

export type FailReason =
  | 'unknown-id'
  | 'locked'
  | 'cannot-afford'
  | 'already-owned'
  | 'requirements'
  | 'not-available'
  | 'invalid-argument'
  | 'ended';
