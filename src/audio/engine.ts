// The Nodal audio engine: drone voices, bowed plate, cues, master chain.
// Web Audio API only, everything synthesised. See docs/AUDIO_API.md.
import { RECIPES, STRIKE_RECIPE, type RecipeKey } from './recipes';
import { brownNoise, makeImpulse, renderModal, softClipCurve, whiteNoise } from './synth';
import type { AudioEngine, AudioEngineOptions, AudioStats, CueKind, VoiceId, VoiceSetting } from './types';
import { VOICE_IDS } from './types';
import { clamp, dbToGain, foldInto, glide, krate, levelGain, mulberry32, pingpong, pitchClasses, refold, smoothstep } from './util';
import { VOICE_DEFS, Voice, type Kit, type ShotOptions, type VoiceDef } from './voices';

/** The fundamental the registers are designed around (A2). */
export const HOME_ROOT = 110;
/** B-flat 1 (58.27 Hz) — handy if the game wants Perseus' literal B-flat as the root. */
export const B_FLAT_HZ = 58.27047;

/** Sample rate of the context the engine creates (see AudioEngineOptions.sampleRate). */
export const DEFAULT_RATE = 32000;

/** Output trim after the bus compressor (balances its automatic make-up gain). Set by measurement. */
const OUT_TRIM_DB = 0;

interface Want {
  ratio: number;
  level: number;
}

interface EngineState {
  enabled: boolean;
  volume: number;
  root: number;
  bow: number;
}

interface Slot {
  id: VoiceId;
  def: VoiceDef;
  ratio: number;
  level: number;
  state: 'off' | 'on' | 'releasing';
  releaseEnd: number;
  base: number | undefined;
  voice: Voice | null;
  lvl: GainNode | null;
  fold: GainNode | null;
  pan: StereoPannerNode | null;
}

interface Shot {
  src: AudioBufferSourceNode;
  g: GainNode;
  p: StereoPannerNode | null;
  group: string;
  start: number;
  end: number;
  stolen: boolean;
}

const isRealtime = (c: BaseAudioContext): c is AudioContext =>
  typeof AudioContext !== 'undefined' && c instanceof AudioContext;

/** Polyphony-managed one-shot player (voice stealing per group and globally). */
class Shots {
  private live: Shot[] = [];
  constructor(private ctx: BaseAudioContext) {}

  get count(): number {
    return this.live.length;
  }

  play(buffer: AudioBuffer, rate: number, dest: AudioNode, when: number, gain: number, group: string, max: number, pan: number): void {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const same = this.live.filter((s) => s.group === group && !s.stolen && s.end > now);
    if (same.length >= max) this.steal(same[0], now, when);
    const alive = this.live.filter((s) => !s.stolen && s.end > now);
    if (alive.length >= 40) this.steal(alive[0], now, when);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    let p: StereoPannerNode | null = null;
    if (pan) {
      p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      p.connect(dest);
    } else g.connect(dest);
    const start = Math.max(when, now);
    src.start(start);
    const shot: Shot = { src, g, p, group, start, end: start + buffer.duration / rate, stolen: false };
    src.onended = () => {
      src.disconnect();
      g.disconnect();
      p?.disconnect();
      const i = this.live.indexOf(shot);
      if (i >= 0) this.live.splice(i, 1);
    };
    this.live.push(shot);
  }

  private steal(s: Shot, now: number, when: number): void {
    s.stolen = true;
    const t = Math.max(now, Math.min(when, s.end), s.start);
    s.g.gain.setTargetAtTime(0, t, 0.012);
    try {
      s.src.stop(t + 0.1);
    } catch {
      /* already stopped */
    }
    s.end = Math.min(s.end, t + 0.1);
  }

  gc(now: number): void {
    // onended does the real cleanup; this only bounds the list if events are delayed
    if (this.live.length > 64) this.live = this.live.filter((s) => s.end + 1 > now);
  }
}

interface BowRes {
  f: number;
  q: number;
  gain: number;
}

/**
 * The bowed plate: looping noise with a slow random "rosin" roughness (stick-slip
 * grain), low-passed by pressure (brightness), exciting a bank of high-Q
 * band-pass resonators tuned to the chord's partials. Q is derived from a
 * target ring time per partial, so releasing the bow lets the plate ring down.
 */
class Bow {
  user = 0;
  auto = 0;
  autoTau = 0.06;
  private alive = false;
  private applied = 0;
  private releaseAt = -1e9;
  private nodes: AudioNode[] = [];
  private srcs: AudioBufferSourceNode[] = [];
  private lp: BiquadFilterNode | null = null;
  private exc: GainNode | null = null;
  private scratch: GainNode | null = null;
  private res: { f: BiquadFilterNode; g: GainNode }[] = [];

  constructor(private eng: Graph) {}

  get active(): boolean {
    return this.alive;
  }

  get nodeCount(): number {
    return this.nodes.length;
  }

  private build(t: number): void {
    const ctx = this.eng.ctx;
    const reg = <T extends AudioNode>(n: T): T => {
      this.nodes.push(n);
      return n;
    };
    const white = this.eng.kit.white;
    const src = reg(ctx.createBufferSource());
    src.buffer = white;
    src.loop = true;
    const jit = reg(ctx.createBufferSource());
    jit.buffer = white;
    jit.loop = true;
    jit.playbackRate.value = 0.0009; // ~43 Hz random wander: bow grain
    const lp = reg(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    krate(lp.frequency, lp.Q);
    lp.Q.value = 0.6;
    lp.frequency.value = 600;
    const am = reg(ctx.createGain());
    am.gain.value = 1;
    const jitG = reg(ctx.createGain());
    jitG.gain.value = 0.55;
    const exc = reg(ctx.createGain());
    exc.gain.value = 0;
    const out = reg(ctx.createGain());
    out.gain.value = 1;
    src.connect(lp);
    lp.connect(am);
    jit.connect(jitG);
    jitG.connect(am.gain);
    am.connect(exc);
    for (let i = 0; i < 14; i++) {
      const f = reg(ctx.createBiquadFilter());
      f.type = 'bandpass';
      krate(f.frequency, f.Q);
      f.frequency.value = 440;
      f.Q.value = 100;
      const g = reg(ctx.createGain());
      g.gain.value = 0;
      exc.connect(f);
      f.connect(g);
      g.connect(out);
      this.res.push({ f, g });
    }
    const hp = reg(ctx.createBiquadFilter());
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    hp.Q.value = 0.7;
    const scratch = reg(ctx.createGain());
    scratch.gain.value = 0;
    am.connect(hp);
    hp.connect(scratch);
    scratch.connect(out);
    out.connect(this.eng.bowBus);
    const r = this.eng.kit.rand();
    src.start(t, r * white.duration);
    jit.start(t, (1 - r) * white.duration);
    this.srcs = [src, jit];
    this.lp = lp;
    this.exc = exc;
    this.scratch = scratch;
    this.alive = true;
    this.applied = 0;
    this.retune(t, 0.001);
  }

  private teardown(t: number): void {
    for (const s of this.srcs) {
      try {
        s.stop(t);
      } catch {
        /* ok */
      }
    }
    for (const n of this.nodes) n.disconnect();
    this.nodes = [];
    this.srcs = [];
    this.res = [];
    this.lp = this.exc = this.scratch = null;
    this.alive = false;
  }

  retune(t: number, tau: number): void {
    if (!this.alive) return;
    const plan = this.eng.bowPlan();
    this.res.forEach((r, i) => {
      const p = plan[i];
      if (p) {
        glide(r.f.frequency, p.f, t, tau);
        glide(r.f.Q, p.q, t, tau);
        glide(r.g.gain, p.gain, t, 0.08);
      } else glide(r.g.gain, 0, t, 0.08);
    });
  }

  update(t: number): void {
    const p = clamp(Math.max(this.user, this.auto), 0, 1);
    if (p > 0 && !this.alive) this.build(t);
    if (!this.alive || !this.exc || !this.lp || !this.scratch) return;
    if (Math.abs(p - this.applied) < 0.004 && !(p === 0 && this.applied !== 0)) return;
    const rising = p > this.applied;
    this.applied = p;
    this.eng.bowPressure(p, t);
    const tau = this.auto > this.user ? this.autoTau : rising ? 0.06 : 0.03;
    glide(this.exc.gain, Math.pow(p, 1.25), t, tau);
    glide(this.lp.frequency, 420 * Math.pow(2, 3.8 * p), t, Math.max(0.05, tau));
    glide(this.scratch.gain, 0.012 * p * p, t, Math.max(0.04, tau));
    this.releaseAt = p === 0 ? t : Infinity;
  }

  idle(t: number): void {
    if (this.alive && this.applied === 0 && t > this.releaseAt + 7) this.teardown(t);
  }
}

class Graph {
  readonly ctx: BaseAudioContext;
  readonly kit: Kit;
  readonly rand: () => number;
  readonly droneBus: GainNode;
  readonly bowBus: GainNode;
  readonly cueBus: GainNode;
  readonly preSafety: GainNode;
  readonly output: GainNode;
  readonly enable: GainNode;
  private readonly vol: GainNode;
  private readonly duck: GainNode;
  private readonly bowDuck: GainNode;
  private droneNorm = 1;
  private readonly dry: GainNode;
  private readonly mix: GainNode;
  private readonly roomRet: GainNode;
  private readonly naveIn: GainNode;
  private readonly droneNave: GainNode;
  private readonly droneNaveBoost: GainNode;
  private readonly bowNave: GainNode;
  private readonly cueNave: GainNode;
  private readonly cueNaveBoost: GainNode;
  private readonly lowShelf: BiquadFilterNode;
  private readonly highShelf: BiquadFilterNode;
  private naveConv: ConvolverNode | null = null;
  private navePeak: BiquadFilterNode | null = null;
  private naveRet: GainNode | null = null;
  private naveConnected = false;
  private naveKeepUntil = 0;
  private naveAmt = 0;
  private naveIR: AudioBuffer | null = null;
  private readonly slots = new Map<VoiceId, Slot>();
  private readonly waves = new Map<string, PeriodicWave>();
  private readonly modals = new Map<string, AudioBuffer>();
  private readonly shots: Shots;
  readonly bow: Bow;
  private readonly lookahead: number;
  private root = HOME_ROOT;
  private depth = 0;
  private pcs: number[] = [1];
  private ground: { o: OscillatorNode; lfo: OscillatorNode; lfoG: GainNode; throbAll: GainNode; g: GainNode; nodes: AudioNode[] } | null = null;
  private groundOffAt = Infinity;
  private buyLast = -1e9;
  private buyIdx = 0;
  private buyTimes: number[] = [];
  private denyLast = -1e9;
  private autoBow: { t0: number; rise: number; hold: number; fall: number; peak: number } | null = null;
  private masterNodes = 0;
  /** Last target per mix param, so per-frame setVoices() calls do not churn automation. */
  private readonly targets = new Map<AudioParam, number>();
  private lastRootGlide = { hz: NaN, ms: NaN };

  constructor(ctx: BaseAudioContext, opts: AudioEngineOptions, private st: EngineState, private want: Map<VoiceId, Want>) {
    this.ctx = ctx;
    this.rand = mulberry32(opts.seed ?? 0x5eed);
    this.lookahead = opts.lookahead ?? 0.3;
    const white = whiteNoise(ctx, 9.7, this.rand, 1);
    const brown = brownNoise(ctx, 7.3, this.rand, 2);
    this.shots = new Shots(ctx);
    const kit: Kit = {
      ctx,
      white,
      brown,
      motion: 1,
      rand: () => this.rand(),
      wave: (key, h) => this.wave(key, h),
      shot: (key, hz, dest, when, gain, o) => this.shot(key, hz, dest, when, gain, o),
    };
    this.kit = kit;

    let count = 0;
    const G = (v: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      count++;
      return g;
    };
    const BQ = (type: BiquadFilterType, f: number, q: number, gain = 0): BiquadFilterNode => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.gain.value = gain;
      count++;
      return b;
    };

    // Buses and sends.
    this.droneBus = G(1);
    this.duck = G(1);
    this.bowBus = G(1);
    this.cueBus = G(1);
    this.dry = G(1);
    const roomIn = G(1);
    this.naveIn = G(1);
    this.bowDuck = G(1);
    this.droneBus.connect(this.bowDuck);
    this.bowDuck.connect(this.duck);
    this.duck.connect(this.dry);
    this.duck.connect(G(0.22)).connect(roomIn);
    this.droneNave = G(0);
    this.droneNaveBoost = G(0);
    this.duck.connect(this.droneNave).connect(this.naveIn);
    this.duck.connect(this.droneNaveBoost).connect(this.naveIn);
    this.bowBus.connect(G(0.85)).connect(this.dry);
    this.bowBus.connect(G(0.45)).connect(roomIn);
    this.bowNave = G(0);
    this.bowBus.connect(this.bowNave).connect(this.naveIn);
    this.cueBus.connect(this.dry);
    this.cueBus.connect(G(0.35)).connect(roomIn);
    this.cueNave = G(0);
    this.cueNaveBoost = G(0);
    this.cueBus.connect(this.cueNave).connect(this.naveIn);
    this.cueBus.connect(this.cueNaveBoost).connect(this.naveIn);

    // Small room, always on.
    // Mono input, stereo (decorrelated) impulse: the width comes from the IR.
    const roomConv = ctx.createConvolver();
    count++;
    roomConv.normalize = false;
    roomConv.channelCount = 1;
    roomConv.channelCountMode = 'explicit';
    roomConv.buffer = makeImpulse(ctx, { seconds: 2.4, t60Low: 2.1, t60High: 0.8, crossover: 1500, predelay: 0.012, early: 0.06, rise: 0.012 }, this.rand);
    this.roomRet = G(0.5);
    roomIn.connect(roomConv);
    roomConv.connect(this.roomRet);

    // Master: mix -> HPF -> low shelf (mud manager) -> high shelf (anti-fatigue)
    // -> bus compressor -> trim -> [preSafety] -> limiter -> soft ceiling -> volume -> enable -> out
    const mix = G(1);
    this.mix = mix;
    this.dry.connect(mix);
    this.roomRet.connect(mix);
    const hpf = BQ('highpass', 24, 0.7);
    this.lowShelf = BQ('lowshelf', 160, 0.7, 0);
    this.highShelf = BQ('highshelf', 6000, 0.7, -1.5);
    const comp = ctx.createDynamicsCompressor();
    count++;
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 2;
    comp.attack.value = 0.02;
    comp.release.value = 0.3;
    const trim = G(dbToGain(OUT_TRIM_DB));
    this.preSafety = G(1);
    const limiter = ctx.createDynamicsCompressor();
    count++;
    limiter.threshold.value = -4;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    const limTrim = G(dbToGain(-2.3)); // cancels the limiter's own make-up gain below threshold
    const clip = ctx.createWaveShaper();
    count++;
    clip.curve = softClipCurve(0.6, 0.87);
    clip.oversample = 'none';
    this.vol = G(volumeGain(st.volume));
    this.enable = G(st.enabled ? 1 : 0);
    this.output = this.enable;
    mix.connect(hpf).connect(this.lowShelf).connect(this.highShelf).connect(comp).connect(trim).connect(this.preSafety);
    this.preSafety.connect(limiter).connect(limTrim).connect(clip).connect(this.vol).connect(this.enable);
    this.enable.connect(opts.destination ?? ctx.destination);
    this.masterNodes = count;

    this.bow = new Bow(this);
    for (const id of VOICE_IDS) {
      this.slots.set(id, {
        id, def: VOICE_DEFS[id], ratio: 1, level: 0, state: 'off', releaseEnd: 0, base: undefined,
        voice: null, lvl: null, fold: null, pan: null,
      });
    }
    this.setFundamental(st.root, 0);
    this.applyVoices();
    if (st.bow > 0) this.setBow(st.bow);
    if (isRealtime(ctx)) {
      // Pre-render the cathedral impulse off the critical path.
      setTimeout(() => this.getNaveIR(), 2500);
    }
  }

  now(): number {
    return this.ctx.currentTime;
  }

  // ---- shared resources ---------------------------------------------------

  private wave(key: string, h: readonly number[]): PeriodicWave {
    let w = this.waves.get(key);
    if (!w) {
      const real = new Float32Array(h.length + 1);
      const imag = new Float32Array(h.length + 1);
      h.forEach((a, i) => (imag[i + 1] = a));
      w = this.ctx.createPeriodicWave(real, imag, { disableNormalization: true });
      this.waves.set(key, w);
    }
    return w;
  }

  /** Buffers are rendered per octave at the octave's top pitch so playback always slows down (no aliasing). */
  private modal(key: RecipeKey, hz: number): { buffer: AudioBuffer; rate: number } {
    const ref = Math.pow(2, Math.ceil(Math.log2(Math.max(1, hz))));
    const k = `${key}@${ref}`;
    let b = this.modals.get(k);
    if (!b) {
      b = renderModal(this.ctx, RECIPES[key], ref, this.rand, 0.72);
      this.modals.set(k, b);
    }
    return { buffer: b, rate: hz / ref };
  }

  shot(key: RecipeKey, hz: number, dest: AudioNode, when: number, gain: number, o: ShotOptions = {}): void {
    if (!(hz > 0) || gain <= 0) return;
    const { buffer, rate } = this.modal(key, hz);
    this.shots.play(buffer, rate, dest, when, gain, o.group ?? key, o.max ?? 6, o.pan ?? 0);
  }

  /** See AudioEngine.warmSteps. Cached work is skipped, so calling it again is cheap. */
  warmSteps(): (() => void)[] {
    const steps: (() => void)[] = [];
    if (!this.naveIR) steps.push(() => void this.getNaveIR());
    if (!this.naveConv) steps.push(() => this.buildNave());
    const hi = foldInto(this.root, 520);
    const mid = hi / 2;
    const want: [RecipeKey, number, number][] = [
      ['glassbell', mid * 0.5, mid * 4],
      ['bell', foldInto(this.root, 160), foldInto(this.root, 160) * 2],
      ['swell', mid / 4, (mid / 2) * 2],
    ];
    for (const [key, lo, top] of want) {
      for (let ref = Math.pow(2, Math.ceil(Math.log2(Math.max(1, lo)))); ref < top * 2; ref *= 2) {
        const k = `${key}@${ref}`;
        if (this.modals.has(k)) continue;
        steps.push(() => {
          if (!this.modals.has(k)) this.modals.set(k, renderModal(this.ctx, RECIPES[key], ref, this.rand, 0.72));
        });
      }
    }
    return steps;
  }

  private getNaveIR(): AudioBuffer {
    if (!this.naveIR) {
      this.naveIR = makeImpulse(this.ctx, { seconds: 7, t60Low: 6.8, t60High: 2.4, crossover: 900, predelay: 0.045, early: 0.12, rise: 0.06, channels: 1 }, this.rand);
    }
    return this.naveIR;
  }

  private ensureNave(t: number, keep: number): void {
    this.naveKeepUntil = Math.max(this.naveKeepUntil, t + keep);
    this.buildNave();
    if (!this.naveConnected) {
      this.naveIn.connect(this.naveConv!);
      this.naveConnected = true;
    }
  }

  /** The cathedral reverb's nodes (not yet fed: ensureNave connects its input). */
  private buildNave(): void {
    if (!this.naveConv) {
      const ctx = this.ctx;
      // The cathedral is the most expensive node in the engine, so it is a
      // mono convolution (half the cost of a stereo one), only connected while
      // needed, and widened afterwards: L = wet, R = wet delayed 13 ms through
      // an all-pass, which decorrelates the diffuse tail cheaply.
      const conv = ctx.createConvolver();
      conv.normalize = false;
      conv.channelCount = 1;
      conv.channelCountMode = 'explicit';
      conv.buffer = this.getNaveIR();
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      krate(peak.frequency, peak.Q, peak.gain);
      peak.Q.value = 4;
      peak.gain.value = 0;
      peak.frequency.value = 110;
      const ret = ctx.createGain();
      ret.gain.value = 0.62;
      const dly = ctx.createDelay(0.05);
      dly.delayTime.value = 0.0131;
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = 650;
      ap.Q.value = 0.5;
      const merge = ctx.createChannelMerger(2);
      conv.connect(peak);
      peak.connect(ret);
      ret.connect(merge, 0, 0);
      ret.connect(dly);
      dly.connect(ap);
      ap.connect(merge, 0, 1);
      merge.connect(this.mix);
      this.naveConv = conv;
      this.navePeak = peak;
      this.naveRet = ret;
    }
  }

  // ---- voices --------------------------------------------------------------

  private voiceGain(s: Slot, level: number): number {
    return levelGain(level) * dbToGain(s.def.trim);
  }

  private startVoice(s: Slot, t: number, level: number): void {
    const ctx = this.ctx;
    s.base = refold(s.base, this.root, s.def.lo);
    const v = s.def.build(this.kit, s.base * s.ratio, s.base);
    const lvl = ctx.createGain();
    lvl.gain.value = 0;
    const fold = ctx.createGain();
    fold.gain.value = 1;
    const pan = ctx.createStereoPanner();
    pan.pan.value = s.def.pan;
    v.out.connect(lvl);
    lvl.connect(fold);
    fold.connect(pan);
    if (s.id === 'nave') {
      this.ensureNave(t, 12);
      pan.connect(this.naveIn); // the nave is heard only as the space
    } else pan.connect(this.droneBus);
    v.start(t);
    lvl.gain.setTargetAtTime(this.voiceGain(s, level), t, 0.6);
    s.voice = v;
    s.lvl = lvl;
    s.fold = fold;
    s.pan = pan;
    s.state = 'on';
    v.schedule(t, t + this.lookahead);
  }

  private stopVoice(s: Slot, t: number): void {
    if (s.voice) {
      s.voice.stop(t);
      s.voice.dispose();
    }
    s.lvl?.disconnect();
    s.fold?.disconnect();
    s.pan?.disconnect();
    s.voice = null;
    s.lvl = s.fold = null;
    s.pan = null;
    s.state = 'off';
  }

  applyVoices(): void {
    const t = this.now();
    let chordDirty = false;
    for (const s of this.slots.values()) {
      const w = this.want.get(s.id);
      if (!w) continue;
      if (Math.abs(w.ratio - s.ratio) > 1e-6) {
        s.ratio = w.ratio;
        if (w.level > 0.0005 || s.level > 0.0005) chordDirty = true;
        if (s.voice && s.base !== undefined) s.voice.setPitch(s.base * s.ratio, t, 0.07);
      }
      const level = w.level;
      if (level > 0.0005) {
        if (s.level <= 0.0005) chordDirty = true;
        if (s.state === 'off') this.startVoice(s, t, level);
        else if (s.state === 'releasing') {
          s.state = 'on';
          if (s.lvl) glide(s.lvl.gain, this.voiceGain(s, level), t, 0.3);
        } else if (Math.abs(level - s.level) > 0.002 && s.lvl) glide(s.lvl.gain, this.voiceGain(s, level), t, 0.35);
      } else if (s.state === 'on') {
        chordDirty = true;
        if (s.lvl) glide(s.lvl.gain, 0, t, 0.45);
        s.state = 'releasing';
        s.releaseEnd = t + 0.45 * 12;
      }
      s.level = level;
    }
    if (chordDirty) this.chordChanged(t, 0.07);
    this.updateMix(t);
  }

  setFundamental(hz: number, glideMs: number): void {
    if (hz === this.lastRootGlide.hz && glideMs === this.lastRootGlide.ms) return; // per-frame repeats
    this.lastRootGlide = { hz, ms: glideMs };
    const t = this.now();
    const tau = Math.max(0.005, glideMs / 1000 / 4);
    this.root = clamp(hz, 0.01, 4000);
    this.depth = Math.max(0, Math.log2(HOME_ROOT / this.root));
    const m = clamp(Math.pow(2, -0.32 * this.depth), 0.3, 1);
    const motionChanged = Math.abs(m - this.kit.motion) > 1e-3;
    this.kit.motion = m;
    for (const s of this.slots.values()) {
      const nb = refold(s.base, this.root, s.def.lo);
      const jump = s.base !== undefined && Math.abs(Math.log2(nb / s.base)) > 0.75;
      s.base = nb;
      const v = s.voice;
      if (!v) continue;
      v.base = nb;
      if (jump && s.fold) {
        // an octave fold: dip, move while quiet, come back
        glide(s.fold.gain, 0, t, 0.025);
        s.fold.gain.setTargetAtTime(1, t + 0.1, 0.06);
        v.setPitch(nb * s.ratio, t + 0.09, 0.005);
      } else v.setPitch(nb * s.ratio, t, tau);
      if (motionChanged) v.setMotion(t);
    }
    this.chordChanged(t, tau);
    this.updateGround(t, tau);
    this.updateMix(t);
  }

  private chordWeights(): { pc: number; w: number }[] {
    const m = new Map<number, { pc: number; w: number }>();
    for (const s of this.slots.values()) {
      if (s.level <= 0.0005) continue;
      const pc = pitchClasses([s.ratio])[0];
      if (pc === undefined) continue;
      const key = Math.round(pc * 1e4);
      const e = m.get(key);
      if (e) e.w += levelGain(s.level);
      else m.set(key, { pc, w: levelGain(s.level) });
    }
    return [...m.values()].sort((a, b) => a.pc - b.pc);
  }

  private chordChanged(t: number, tau: number): void {
    const w = this.chordWeights();
    this.pcs = w.length ? w.map((x) => x.pc) : [1];
    const f = this.slots.get('first');
    if (f?.voice?.onChord && f.base !== undefined) f.voice.onChord(this.pcs, f.base, t, tau);
    this.bow.retune(t, Math.max(0.02, tau));
  }

  bowPlan(): BowRes[] {
    const sr = this.ctx.sampleRate;
    const base = foldInto(this.root, 400);
    let w = this.chordWeights();
    if (!w.length) w = [{ pc: 1, w: 1 }, { pc: 1.5, w: 0.6 }];
    const tones = [...w].sort((a, b) => b.w - a.w).slice(0, 4).map((x) => x.pc).sort((a, b) => a - b);
    const target = 0.085 / Math.pow(tones.length, 0.25);
    const plan: BowRes[] = [];
    const add = (f: number, a: number, t60: number): void => {
      if (f >= sr * 0.45 || f < 20) return;
      const q = (Math.PI * f * t60) / 6.91;
      const rms = Math.sqrt(6.91 / (3 * t60 * sr));
      plan.push({ f, q, gain: (a * target) / rms });
    };
    tones.forEach((pc, i) => {
      const f = base * pc;
      const wt = i === 0 ? 1 : 0.75;
      add(f * 0.9996, 0.55 * wt, 2.6);
      add(f * 1.0004, 0.5 * wt, 2.4);
      add(f * 2, 0.3 * wt, 1.6);
      if (i === 0) add(f * 3, 0.1, 0.9);
    });
    add((base * tones[0]) / 2, 0.3, 3.0);
    return plan.slice(0, 14);
  }

  private updateGround(t: number, tau: number): void {
    const ctx = this.ctx;
    const d = this.depth;
    if (d > 0.03) {
      if (!this.ground) {
        const o = ctx.createOscillator();
        krate(o.frequency);
        o.frequency.value = Math.max(20, this.root);
        const am = ctx.createGain();
        am.gain.value = 1;
        const lfo = ctx.createOscillator();
        krate(lfo.frequency);
        lfo.frequency.value = 1;
        const lfoG = ctx.createGain();
        lfoG.gain.value = 0;
        const throbAll = ctx.createGain();
        throbAll.gain.value = 0;
        const g = ctx.createGain();
        g.gain.value = 0;
        o.connect(am);
        am.connect(g);
        g.connect(this.duck);
        lfo.connect(lfoG);
        lfoG.connect(am.gain);
        lfo.connect(throbAll);
        throbAll.connect(this.duck.gain);
        o.start(t);
        lfo.start(t);
        this.ground = { o, lfo, lfoG, throbAll, g, nodes: [o, am, lfo, lfoG, throbAll, g] };
      }
      const gr = this.ground;
      const hz = this.root >= 38 ? this.root : foldInto(this.root, 38);
      glide(gr.o.frequency, hz, t, tau);
      glide(gr.g.gain, 0.04 * smoothstep(0, 1.5, d), t, 0.8);
      glide(gr.lfo.frequency, clamp(this.root / 16, 0.06, 3), t, 0.5);
      const throb = smoothstep(50, 22, this.root);
      glide(gr.lfoG.gain, 0.6 * throb, t, 0.5);
      glide(gr.throbAll.gain, 0.07 * throb, t, 0.5);
      this.groundOffAt = Infinity;
    } else if (this.ground) {
      glide(this.ground.g.gain, 0, t, 0.5);
      glide(this.ground.throbAll.gain, 0, t, 0.3);
      if (this.groundOffAt === Infinity) this.groundOffAt = t + 5;
    }
  }

  private set(p: AudioParam, v: number, t: number, tau: number): void {
    const last = this.targets.get(p);
    if (last !== undefined && Math.abs(last - v) <= 1e-4 * Math.max(1, Math.abs(v))) return;
    this.targets.set(p, v);
    glide(p, v, t, tau);
  }

  private updateMix(t: number): void {
    let P = 0;
    let low = 0;
    for (const s of this.slots.values()) {
      const g = levelGain(s.level);
      P += Math.pow(g * s.def.mass, 2);
      low += g * s.def.low;
    }
    this.droneNorm = Math.pow(Math.max(1, P), -0.33);
    this.set(this.droneBus.gain, this.droneNorm, t, 0.5);
    // a dense chord masks the bow and cues: lift them a little as the chord grows
    this.set(this.bowBus.gain, clamp(Math.pow(1 / this.droneNorm, 0.5), 1, 1.6), t, 0.5);
    this.set(this.cueBus.gain, clamp(Math.pow(1 / this.droneNorm, 0.3), 1, 1.35), t, 0.5);
    this.set(this.lowShelf.gain, -clamp(2.2 * (low - 0.8), 0, 5), t, 0.5);
    this.set(this.highShelf.gain, -1.5 - 1.0 * Math.min(this.depth, 3), t, 0.8);
    const nave = this.slots.get('nave');
    const nl = nave ? levelGain(nave.level) : 0;
    const amt = Math.max(nl, 0.22 * smoothstep(0, 3, this.depth));
    this.naveAmt = amt;
    if (amt > 0.002) this.ensureNave(t, 10);
    this.set(this.droneNave.gain, amt * 0.75, t, 0.6);
    this.set(this.bowNave.gain, amt * 0.8, t, 0.6);
    this.set(this.cueNave.gain, amt * 0.6, t, 0.6);
    this.set(this.dry.gain, 1 - 0.2 * nl, t, 0.6);
    this.set(this.roomRet.gain, 0.5 * (1 - 0.35 * nl), t, 0.6);
    if (this.navePeak && nave && nave.base !== undefined) {
      this.set(this.navePeak.frequency, nave.base * nave.ratio, t, 0.3);
      this.set(this.navePeak.gain, 5 * nl, t, 0.6);
    }
  }

  // ---- interaction ----------------------------------------------------------

  /** While bowing, the hum steps back a little so the plate can sing over it. */
  bowPressure(p: number, t: number): void {
    glide(this.bowDuck.gain, dbToGain(-3 * p), t, p > 0 ? 0.2 : 0.6);
  }

  setBow(p: number): void {
    this.bow.user = clamp(p, 0, 1);
    this.bow.update(this.now());
  }

  strike(id: VoiceId, velocity: number): void {
    const s = this.slots.get(id);
    if (!s) return;
    const t = this.now() + 0.004;
    const base = s.base ?? foldInto(this.root, s.def.lo);
    const hz = base * s.ratio * s.def.strikeMul;
    const g = clamp(velocity, 0, 1) * s.def.strikeGain;
    this.shot(STRIKE_RECIPE[id], hz, this.cueBus, t, g, { pan: s.def.pan, group: 'strike', max: 8 });
    if (id === 'nave') {
      this.ensureNave(t, 12);
      this.shot('s_nave', hz, this.naveIn, t, g * 1.5, { group: 'strike', max: 8 });
    }
  }

  private noteLast = -1;

  /**
   * One tuned note at `ratio` over the root, folded into the cue register (around 440-880 Hz at
   * the home root). 'pluck' is a short string-like ping for tuning previews (coalesced to one per
   * 40 ms, so a drag across frets stays light); 'bell' is a glass bell for a single event.
   */
  note(ratio: number, opts: { kind?: 'pluck' | 'bell'; velocity?: number } = {}): void {
    if (!(ratio > 0) || !Number.isFinite(ratio)) return;
    const t = this.now() + 0.004;
    const kind = opts.kind ?? 'pluck';
    if (kind === 'pluck') {
      if (t - this.noteLast < 0.04) return;
      this.noteLast = t;
    }
    const mid = foldInto(this.root, 520) / 2;
    let r = ratio;
    while (r >= 4) r /= 2;
    while (r < 1) r *= 2;
    const v = clamp(opts.velocity ?? 0.8, 0, 1);
    if (kind === 'pluck') this.shot('ping3', mid * r, this.cueBus, t, 0.2 * v, { group: 'note', max: 4 });
    else this.shot('glassbell', mid * r, this.cueBus, t, 0.22 * v, { group: 'note', max: 6 });
  }

  private duckDrone(db: number, hold: number, t: number): void {
    glide(this.duck.gain, dbToGain(-db), t, 0.15);
    this.duck.gain.setTargetAtTime(1, t + hold, 0.8);
  }

  private naveBoost(amount: number, dur: number, t: number): void {
    this.ensureNave(t, dur + 12);
    glide(this.droneNaveBoost.gain, amount * 0.6, t, 0.3);
    this.droneNaveBoost.gain.setTargetAtTime(0, t + dur, 1.5);
    glide(this.cueNaveBoost.gain, amount, t, 0.05);
    this.cueNaveBoost.gain.setTargetAtTime(0, t + dur, 1.5);
  }

  cue(kind: CueKind): void {
    const t = this.now() + 0.004;
    const pcs = this.pcs.length ? this.pcs : [1];
    const n = pcs.length;
    const r = this.rand;
    const hi = foldInto(this.root, 520); // 880 at the home root
    const mid = hi / 2; // 440
    const C = this.cueBus;
    switch (kind) {
      case 'buy': {
        if (t - this.buyLast < 0.03) return; // coalesce bursts within one frame or two
        this.buyTimes = this.buyTimes.filter((x) => t - x < 1.2);
        const recent = this.buyTimes.length;
        this.buyTimes.push(t);
        this.buyIdx = t - this.buyLast > 1.1 ? 0 : this.buyIdx + 1;
        this.buyLast = t;
        // rapid buys climb the chord (and back down) instead of repeating one note
        const pos = pingpong(this.buyIdx, n + 1);
        const hz = pos === n ? hi * 2 : hi * pcs[pos];
        const gain = (0.24 / (1 + 0.3 * recent)) * (0.92 + 0.16 * r());
        const key = (['ping1', 'ping2', 'ping3'] as const)[this.buyIdx % 3];
        this.shot(key, hz, C, t, gain, { group: 'buy', max: 5, pan: ((this.buyIdx % 3) - 1) * 0.14 });
        break;
      }
      case 'deny': {
        if (t - this.denyLast < 0.25) return;
        this.denyLast = t;
        const hz = foldInto(this.root, 180) * pcs[0];
        this.shot('tok', hz, C, t, 0.34, { group: 'deny', max: 2 });
        this.shot('tok', hz, C, t + 0.105, 0.2, { group: 'deny', max: 2 });
        break;
      }
      case 'mode': {
        const pick = n <= 3 ? pcs : [pcs[0], pcs[Math.floor(n / 2)], pcs[n - 1]];
        const notes = [...pick, 2];
        notes.forEach((pc, i) => {
          this.shot('glassbell', mid * pc, C, t + i * 0.075, 0.22 * (1 - i * 0.08), {
            group: 'mode', max: 10, pan: -0.3 + (0.6 * i) / Math.max(1, notes.length - 1),
          });
        });
        this.shot('swell', (mid / 2) * pcs[0], C, t, 0.16, { group: 'mode', max: 10 });
        this.duckDrone(2, 1.2, t);
        break;
      }
      case 'unlock': {
        const notes = [pcs[0], pcs[n - 1], 2 * pcs[0]];
        notes.forEach((pc, i) => this.shot('glassbell', mid * pc, C, t + i * 0.12, [0.2, 0.2, 0.24][i], { group: 'unlock', max: 6, pan: (i - 1) * 0.25 }));
        this.shot('ping2', hi * 2 * pcs[0], C, t + 0.24, 0.05, { group: 'unlock', max: 6 });
        this.duckDrone(1.5, 0.8, t);
        break;
      }
      case 'chord': {
        const notes = [...pcs, ...pcs.map((x) => x * 2)].slice(0, 10);
        notes.forEach((pc, i) => this.shot('glassbell', mid * pc, C, t + i * 0.085, 0.17 * (1 - i * 0.04), {
          group: 'chord', max: 12, pan: -0.4 + (0.8 * i) / Math.max(1, notes.length - 1),
        }));
        this.shot('swell', (mid / 2) * pcs[0], C, t, 0.14, { group: 'chord', max: 12 });
        this.duckDrone(2, 2, t);
        break;
      }
      case 'prestige': {
        this.shot('bell', foldInto(this.root, 160) * pcs[0], C, t, 0.5, { group: 'prestige', max: 16 });
        const notes = [...pcs.map((x) => x * 4), ...pcs.map((x) => x * 2), ...pcs].reverse().slice(0, 12);
        notes.forEach((pc, i) => this.shot('glassbell', mid * pc * 0.5, C, t + 0.3 + i * 0.16, 0.12 * (1 - i * 0.04), {
          group: 'prestige', max: 16, pan: 0.4 - (0.8 * i) / Math.max(1, notes.length - 1),
        }));
        this.shot('swell', (mid / 4) * pcs[0], C, t, 0.2, { group: 'prestige', max: 16 });
        this.naveBoost(0.9, 6, t);
        this.duckDrone(4, 3, t);
        break;
      }
      case 'finale': {
        const notes: number[] = [];
        for (const oct of [0.5, 1, 2, 4]) for (const pc of pcs) if (notes.length < 16) notes.push(pc * oct);
        notes.forEach((pc, i) => this.shot('glassbell', mid * pc * 0.5, C, t + 0.6 + i * 0.2, 0.14 * (1 - i * 0.03), {
          group: 'finale', max: 24, pan: Math.sin(i * 1.7) * 0.5,
        }));
        this.shot('bell', foldInto(this.root, 100) * pcs[0], C, t, 0.45, { group: 'finale', max: 24 });
        pcs.slice(0, 6).forEach((pc, i) => this.shot('swell', (mid / 2) * pc, C, t + 1 + i * 0.4, 0.1, { group: 'finale', max: 24 }));
        this.autoBow = { t0: t + 1, rise: 3, hold: 3, fall: 3, peak: 0.5 };
        this.naveBoost(1, 10, t);
        this.duckDrone(4, 9, t);
        break;
      }
    }
  }

  private autoBowAt(t: number): number {
    const a = this.autoBow;
    if (!a) return 0;
    const x = t - a.t0;
    if (x < 0) return 0;
    if (x < a.rise) return a.peak * (x / a.rise);
    if (x < a.rise + a.hold) return a.peak;
    if (x < a.rise + a.hold + a.fall) return a.peak * (1 - (x - a.rise - a.hold) / a.fall);
    this.autoBow = null;
    return 0;
  }

  // ---- scheduler -------------------------------------------------------------

  tick(): void {
    const t = this.now();
    const to = t + this.lookahead;
    for (const s of this.slots.values()) {
      if (s.state === 'releasing' && t >= s.releaseEnd) this.stopVoice(s, t);
      else if (s.voice) s.voice.schedule(t, to);
    }
    this.bow.auto = this.autoBowAt(t);
    this.bow.autoTau = 0.25;
    this.bow.update(t);
    this.bow.idle(t);
    if (this.naveConnected && this.naveConv && this.naveAmt < 0.002 && t > this.naveKeepUntil) {
      this.naveIn.disconnect(this.naveConv);
      this.naveConnected = false;
    }
    if (this.ground && t > this.groundOffAt) {
      for (const n of this.ground.nodes) n.disconnect();
      this.ground.o.stop(t);
      this.ground.lfo.stop(t);
      this.ground = null;
      this.groundOffAt = Infinity;
    }
    this.shots.gc(t);
  }

  setVolume(v: number): void {
    glide(this.vol.gain, volumeGain(v), this.now(), 0.05);
  }

  stats(): AudioStats {
    let nodes = this.masterNodes + this.bow.nodeCount + this.shots.count * 2.5;
    let active = 0;
    for (const s of this.slots.values()) {
      if (s.voice) {
        active++;
        nodes += s.voice.nodeCount + 3;
      }
    }
    if (this.ground) nodes += this.ground.nodes.length;
    if (this.naveConnected) nodes += 3;
    const c = this.ctx;
    return {
      state: isRealtime(c) ? c.state : (c as OfflineAudioContext).state,
      sampleRate: c.sampleRate,
      activeVoices: active,
      nodes: Math.round(nodes),
      oneShots: this.shots.count,
      bowActive: this.bow.active,
      naveActive: this.naveConnected,
      groundActive: !!this.ground,
      root: this.root,
      depth: this.depth,
      baseLatency: isRealtime(c) ? c.baseLatency : 0,
    };
  }
}

const volumeGain = (v: number): number => {
  const x = clamp(v, 0, 1);
  return x * x;
};

function sanitizeRatio(r: number): number {
  return Number.isFinite(r) && r > 0 ? clamp(r, 1 / 16, 16) : 1;
}

export function createAudio(opts: AudioEngineOptions = {}): AudioEngine {
  const want = new Map<VoiceId, Want>();
  for (const id of VOICE_IDS) want.set(id, { ratio: 1, level: 0 });
  const st: EngineState = { enabled: true, volume: clamp(opts.volume ?? 0.8, 0, 1), root: HOME_ROOT, bow: 0 };
  let ctx: BaseAudioContext | null = opts.context ?? null;
  const ownsContext = !opts.context;
  let g: Graph | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let disposed = false;
  let suspendTimer: ReturnType<typeof setTimeout> | null = null;

  const ensure = (): Graph | null => {
    if (g || disposed || !ctx) return g;
    g = new Graph(ctx, opts, st, want);
    if (!opts.manualTick) {
      timer = setInterval(() => g?.tick(), 40);
      g.tick();
    }
    return g;
  };
  if (opts.context) ensure();

  const engine: AudioEngine = {
    async unlock() {
      if (disposed) return;
      if (!ctx) {
        const w = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const AC = w.AudioContext ?? w.webkitAudioContext;
        if (!AC) return;
        const latencyHint = opts.latencyHint ?? 'interactive';
        try {
          ctx = new AC({ latencyHint, sampleRate: opts.sampleRate ?? DEFAULT_RATE });
        } catch {
          ctx = new AC({ latencyHint });
        }
      }
      const c = ctx;
      ensure();
      if (isRealtime(c) && st.enabled && c.state !== 'running') {
        const p = c.resume(); // must start synchronously inside the gesture
        try {
          // iOS: a silent buffer started inside the gesture unlocks output
          const b = c.createBuffer(1, 1, c.sampleRate);
          const s = c.createBufferSource();
          s.buffer = b;
          s.connect(c.destination);
          s.start();
        } catch {
          /* ignore */
        }
        await p.catch(() => undefined);
      }
    },
    setEnabled(on: boolean) {
      st.enabled = !!on;
      const c = ctx;
      if (!g || !c) return;
      glide(g.enable.gain, on ? 1 : 0, g.now(), 0.08);
      if (suspendTimer) clearTimeout(suspendTimer);
      suspendTimer = null;
      if (isRealtime(c)) {
        if (on) void c.resume().catch(() => undefined);
        else
          suspendTimer = setTimeout(() => {
            if (!st.enabled && c.state === 'running') void c.suspend().catch(() => undefined);
          }, 600);
      }
    },
    setVolume(v: number) {
      st.volume = clamp(Number.isFinite(v) ? v : 0, 0, 1);
      g?.setVolume(st.volume);
    },
    setFundamental(hz: number, glideMs = 800) {
      if (!Number.isFinite(hz) || hz <= 0) return;
      st.root = hz;
      g?.setFundamental(hz, Math.max(0, glideMs));
    },
    setVoices(list: readonly VoiceSetting[]) {
      const seen = new Set<VoiceId>();
      for (const v of list) {
        const w = want.get(v.id);
        if (!w) continue;
        seen.add(v.id);
        w.ratio = sanitizeRatio(v.ratio);
        w.level = clamp(Number.isFinite(v.level) ? v.level : 0, 0, 1);
      }
      for (const [id, w] of want) if (!seen.has(id)) w.level = 0;
      g?.applyVoices();
    },
    bow(pressure: number) {
      st.bow = clamp(Number.isFinite(pressure) ? pressure : 0, 0, 1);
      g?.setBow(st.bow);
    },
    strike(id: VoiceId, velocity = 0.8) {
      g?.strike(id, velocity);
    },
    cue(kind: CueKind) {
      g?.cue(kind);
    },
    note(ratio: number, opts?: { kind?: 'pluck' | 'bell'; velocity?: number }) {
      g?.note(ratio, opts);
    },
    warmSteps() {
      return g ? g.warmSteps() : [];
    },
    get enabled() {
      return st.enabled;
    },
    get volume() {
      return st.volume;
    },
    async dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      if (suspendTimer) clearTimeout(suspendTimer);
      timer = null;
      const c = ctx;
      g = null;
      if (c && ownsContext && isRealtime(c)) await c.close().catch(() => undefined);
    },
    debug: {
      get context() {
        return ctx;
      },
      tick() {
        g?.tick();
      },
      stats(): AudioStats {
        if (g) return g.stats();
        return {
          state: 'none', sampleRate: 0, activeVoices: 0, nodes: 0, oneShots: 0, bowActive: false, naveActive: false,
          groundActive: false, root: st.root, depth: Math.max(0, Math.log2(HOME_ROOT / st.root)), baseLatency: 0,
        };
      },
      get preSafety() {
        return g?.preSafety ?? null;
      },
      get output() {
        return g?.output ?? null;
      },
    },
  };
  return engine;
}
