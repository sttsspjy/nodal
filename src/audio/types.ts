// Public types of the Nodal audio engine. See docs/AUDIO_API.md.

export type VoiceId =
  | 'fork' | 'glass' | 'string' | 'bowl' | 'pipe' | 'bell'
  | 'choir' | 'nave' | 'whale' | 'storm' | 'earth'
  | 'sun' | 'pulsar' | 'perseus' | 'first';

export const VOICE_IDS: readonly VoiceId[] = [
  'fork', 'glass', 'string', 'bowl', 'pipe', 'bell',
  'choir', 'nave', 'whale', 'storm', 'earth',
  'sun', 'pulsar', 'perseus', 'first',
];

export type CueKind = 'buy' | 'mode' | 'unlock' | 'chord' | 'prestige' | 'deny' | 'finale';

export const CUE_KINDS: readonly CueKind[] = ['buy', 'mode', 'unlock', 'chord', 'prestige', 'deny', 'finale'];

/** One voice of the drone chord. `ratio` is relative to the fundamental, `level` is 0..1. */
export interface VoiceSetting {
  id: VoiceId;
  ratio: number;
  level: number;
}

export interface AudioEngineOptions {
  /**
   * Use this context instead of creating an AudioContext on unlock().
   * Pass an OfflineAudioContext to render the engine faster than real time.
   */
  context?: BaseAudioContext;
  /** Where the final output goes. Default: context.destination. */
  destination?: AudioNode;
  /**
   * If true the engine never starts its own timer: the caller must call
   * `debug.tick()` at least every `lookahead * 0.6` seconds of audio time
   * (the offline render harness does this from OfflineAudioContext.suspend()).
   */
  manualTick?: boolean;
  /** Scheduler look-ahead in seconds. Default 0.3 (real time). */
  lookahead?: number;
  /** Seed for the internal PRNG (variation is deterministic per seed). */
  seed?: number;
  /** Initial master volume 0..1 (perceptual, gain = v^2). Default 0.8 (-1.9 dB). */
  volume?: number;
  /** Passed to the AudioContext constructor when the engine creates it. */
  latencyHint?: AudioContextLatencyCategory | number;
  /**
   * Sample rate of the AudioContext the engine creates. Default 32000: the
   * drone deliberately has nothing above ~8 kHz, and every node (above all the
   * convolution reverbs) costs proportionally less at a lower rate; the browser
   * resamples to the device. Falls back to the device rate if refused.
   */
  sampleRate?: number;
}

export interface AudioStats {
  state: AudioContextState | 'none';
  sampleRate: number;
  /** Voices currently sounding or releasing (each costs CPU). */
  activeVoices: number;
  /** Approximate number of live AudioNodes the engine owns. */
  nodes: number;
  /** One-shot sounds (cues, strikes, bell/pulsar events) alive right now. */
  oneShots: number;
  bowActive: boolean;
  naveActive: boolean;
  groundActive: boolean;
  root: number;
  /** Octaves below the home fundamental (110 Hz); drives the "depth" layer. */
  depth: number;
  baseLatency: number;
}

export interface AudioDebug {
  readonly context: BaseAudioContext | null;
  /** Run the scheduler once (only needed with manualTick). */
  tick(): void;
  stats(): AudioStats;
  /** Signal after bus compression, before the safety limiter (stereo). */
  readonly preSafety: AudioNode | null;
  /** Final output, after volume (stereo). */
  readonly output: AudioNode | null;
}

export interface AudioEngine {
  /** Call from the first user gesture. Creates/resumes the AudioContext. Safe to call repeatedly. */
  unlock(): Promise<void>;
  /** Mute/unmute with a smooth fade; suspends the AudioContext while muted (real-time only). */
  setEnabled(on: boolean): void;
  /** Master volume 0..1 (perceptual, squared to gain), smooth ramp. */
  setVolume(v: number): void;
  /** The root the voice ratios are relative to. Default 110 Hz. */
  setFundamental(hz: number, glideMs?: number): void;
  /** The drone chord. Declarative: voices not listed fade to silence. */
  setVoices(v: readonly VoiceSetting[]): void;
  /** Continuous bow pressure 0..1; 0 = released (the plate rings down). */
  bow(pressure: number): void;
  /** Percussive accent in the voice's timbre, tuned to that voice's current pitch. */
  strike(id: VoiceId, velocity?: number): void;
  /** Short musical UI cue, in tune with the current chord. */
  cue(kind: CueKind): void;
  /**
   * One tuned note at `ratio` over the root (folded into the cue register). 'pluck' (default) is
   * a short string ping for tuning previews, coalesced to one per 40 ms; 'bell' is a glass bell,
   * e.g. an overtone rung bought: pass the harmonic number as the ratio.
   */
  note(ratio: number, opts?: { kind?: 'pluck' | 'bell'; velocity?: number }): void;
  /**
   * Prepare what the big cues (start over, a new stage) need: the cathedral reverb and their bell
   * sounds at the current root and chord. Returns one call per piece of work (a few ms each), for
   * the caller to run at idle; the cue itself then does not stall the frame it plays on.
   */
  warmSteps(): (() => void)[];
  readonly enabled: boolean;
  readonly volume: number;
  /** Release everything and close the context if the engine created it. */
  dispose(): Promise<void>;
  readonly debug: AudioDebug;
}
