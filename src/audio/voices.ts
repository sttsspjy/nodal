// The fifteen drone timbres. Each builder returns a Voice: a small subgraph
// whose oscillators/filters track the voice pitch, plus optional JS-scheduled
// events (breathing, strikes, moans, ticks) driven by the engine's look-ahead
// scheduler. A Voice exists only while its level is above zero; the engine
// stops and disconnects it after it fades out, so silent voices cost nothing.
import type { RecipeKey } from './recipes';
import type { VoiceId } from './types';
import { foldInto, glide, krate } from './util';

export interface ShotOptions {
  pan?: number;
  group?: string;
  max?: number;
}

/** Shared resources the engine hands to every voice. */
export interface Kit {
  readonly ctx: BaseAudioContext;
  rand(): number;
  readonly white: AudioBuffer;
  readonly brown: AudioBuffer;
  /** Global slow-down factor for LFOs and event intervals (1 at home, smaller as the root descends). */
  motion: number;
  /** Cached PeriodicWave with the given sine-harmonic amplitudes (1st, 2nd, ...). Not normalised. */
  wave(key: string, harmonics: readonly number[]): PeriodicWave;
  /** Play a modal one-shot at hz into dest. */
  shot(key: RecipeKey, hz: number, dest: AudioNode, when: number, gain: number, o?: ShotOptions): void;
}

type FreqSpec = number | { mul: number; add?: number; max?: number };

interface Track {
  p: AudioParam;
  mul: number;
  add: number;
  max: number;
}

interface Timer {
  next: number;
  delay: number;
  interval: () => number;
  fire: (t: number) => void;
}

export class Voice {
  readonly out: GainNode;
  pitch: number;
  /** Register base (root folded into this voice's register); pitch = base * ratio. */
  base: number;
  onChord?: (pcs: readonly number[], base: number, t: number, tau: number) => void;
  private nodes: AudioNode[] = [];
  private srcs: { node: AudioScheduledSourceNode; offset: number }[] = [];
  private tracks: Track[] = [];
  private lfos: { o: OscillatorNode; rate: number }[] = [];
  private timers: Timer[] = [];
  private started = false;

  constructor(readonly kit: Kit, pitch: number, base: number, outGain: number) {
    this.pitch = pitch;
    this.base = base;
    this.out = this.reg(kit.ctx.createGain());
    this.out.gain.value = outGain;
  }

  get ctx(): BaseAudioContext {
    return this.kit.ctx;
  }

  get nodeCount(): number {
    return this.nodes.length;
  }

  reg<T extends AudioNode>(n: T): T {
    this.nodes.push(n);
    return n;
  }

  gain(v: number, to?: AudioNode): GainNode {
    const g = this.reg(this.ctx.createGain());
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  /** Oscillator whose frequency tracks the voice pitch: f = pitch * mul + add * motion. */
  osc(type: OscillatorType | PeriodicWave, mul: number, add = 0): OscillatorNode {
    const o = this.oscFixed(type, Math.max(0, this.pitch * mul + add * this.kit.motion));
    this.tracks.push({ p: o.frequency, mul, add, max: this.ctx.sampleRate * 0.45 });
    return o;
  }

  /** Oscillator not tied to the pitch tracker. */
  oscFixed(type: OscillatorType | PeriodicWave, hz: number): OscillatorNode {
    const o = this.reg(this.ctx.createOscillator());
    if (type instanceof PeriodicWave) o.setPeriodicWave(type);
    else o.type = type;
    krate(o.frequency, o.detune);
    o.frequency.value = hz;
    this.srcs.push({ node: o, offset: 0 });
    return o;
  }

  filter(type: BiquadFilterType, f: FreqSpec, q: number, gainDb = 0): BiquadFilterNode {
    const b = this.reg(this.ctx.createBiquadFilter());
    b.type = type;
    krate(b.frequency, b.Q, b.gain);
    b.Q.value = q;
    b.gain.value = gainDb;
    if (typeof f === 'number') b.frequency.value = f;
    else {
      const max = Math.min(f.max ?? 1e9, this.ctx.sampleRate * 0.45);
      const add = f.add ?? 0;
      b.frequency.value = Math.min(max, this.pitch * f.mul + add);
      this.tracks.push({ p: b.frequency, mul: f.mul, add: 0, max });
    }
    return b;
  }

  /** Sine (or other) LFO added onto an AudioParam. Rate scales with the global motion factor. */
  lfo(rate: number, depth: number, target: AudioParam, type: OscillatorType = 'sine'): OscillatorNode {
    const o = this.oscFixed(type, rate * this.kit.motion);
    const g = this.gain(depth);
    o.connect(g);
    g.connect(target);
    this.lfos.push({ o, rate });
    return o;
  }

  /** Looping noise source starting at a random offset. */
  noise(buf: AudioBuffer, rate = 1): AudioBufferSourceNode {
    const s = this.reg(this.ctx.createBufferSource());
    s.buffer = buf;
    s.loop = true;
    s.playbackRate.value = rate;
    this.srcs.push({ node: s, offset: this.kit.rand() * buf.duration });
    return s;
  }

  /** A recurring event. interval() is in seconds at motion 1; the first event fires `delay` after start. */
  every(interval: () => number, fire: (t: number) => void, delay = 0): void {
    this.timers.push({ next: 0, delay, interval, fire });
  }

  start(t: number): void {
    if (this.started) return;
    this.started = true;
    for (const s of this.srcs) {
      if (s.node instanceof AudioBufferSourceNode) s.node.start(t, s.offset);
      else s.node.start(t);
    }
    for (const tm of this.timers) tm.next = t + tm.delay;
  }

  stop(t: number): void {
    for (const s of this.srcs) {
      try {
        s.node.stop(t);
      } catch {
        /* already stopped */
      }
    }
    this.timers.length = 0;
  }

  dispose(): void {
    for (const n of this.nodes) n.disconnect();
    this.nodes.length = 0;
    this.srcs.length = 0;
    this.tracks.length = 0;
    this.lfos.length = 0;
  }

  setPitch(hz: number, t: number, tau: number): void {
    this.pitch = hz;
    const m = this.kit.motion;
    for (const tr of this.tracks) glide(tr.p, Math.min(tr.max, Math.max(0, hz * tr.mul + tr.add * m)), t, tau);
  }

  /** Re-apply the global motion factor (LFO rates, beat offsets). */
  setMotion(t: number): void {
    const m = this.kit.motion;
    for (const l of this.lfos) glide(l.o.frequency, l.rate * m, t, 0.8);
    for (const tr of this.tracks) if (tr.add !== 0) glide(tr.p, Math.min(tr.max, Math.max(0, this.pitch * tr.mul + tr.add * m)), t, 0.8);
  }

  schedule(from: number, to: number): void {
    const m = Math.max(0.05, this.kit.motion);
    for (const tm of this.timers) {
      if (tm.next < from) tm.next = from + 0.005;
      let guard = 0;
      while (tm.next < to && guard++ < 64) {
        tm.fire(tm.next);
        tm.next += Math.max(0.05, tm.interval() / m);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Timbres. Each aims for roughly -20 dBFS RMS at level 1 before the engine's
// per-voice trim (measured and balanced by tools/audio-check.mjs).

function fork(k: Kit, pitch: number, base: number): Voice {
  // Nearly pure sine (a whisper of 2nd harmonic) plus the fork's clang mode at
  // ~6.27x, which flares briefly whenever the tine is "re-excited" and dies fast.
  const v = new Voice(k, pitch, base, 0.2);
  const body = v.gain(0, v.out);
  v.osc(k.wave('fork', [1, 0.016]), 1).connect(body);
  const clang = v.gain(0, v.out);
  v.osc('sine', 6.27).connect(clang);
  v.every(() => 8 + 5 * k.rand(), (T) => {
    body.gain.setTargetAtTime(1, T, 0.3);
    body.gain.setTargetAtTime(0.6, T + 1.1, 4.5);
    clang.gain.setTargetAtTime(0.05, T, 0.03);
    clang.gain.setTargetAtTime(0, T + 0.15, 0.6);
  });
  return v;
}

function glass(k: Kit, pitch: number, base: number): Voice {
  // Rubbed wine glass: a sine whose (2,0) mode is split into a slow-beating
  // doublet, and faint inharmonic (3,0)/(4,0) modes that shimmer in and out.
  const v = new Voice(k, pitch, base, 0.17);
  const swell = v.gain(1, v.out);
  v.lfo(0.071, 0.12, swell.gain);
  v.osc('sine', 1).connect(v.gain(0.55, swell));
  v.osc('sine', 1, 0.19).connect(v.gain(0.2, swell));
  const shimmer = v.gain(1, swell);
  v.lfo(0.23, 0.6, shimmer.gain);
  v.osc('sine', 2.61, 0.31).connect(v.gain(0.06, shimmer));
  v.osc('sine', 4.94, -0.42).connect(v.gain(0.02, shimmer));
  return v;
}

function string(k: Kit, pitch: number, base: number): Voice {
  // Bowed monochord: band-limited saw through a gentle tracking low-pass,
  // slow vibrato, a breath of bow noise and the small dip of each bow change.
  const v = new Voice(k, pitch, base, 0.2);
  const stroke = v.gain(1, v.out);
  const lp = v.filter('lowpass', { mul: 4.5, max: 4000 }, 0.5);
  const lp2 = v.filter('lowpass', { mul: 8, max: 3200 }, 0.5);
  lp.connect(lp2);
  lp2.connect(stroke);
  const saw = v.osc('sawtooth', 1);
  saw.connect(lp);
  v.lfo(1.05, 3.2, saw.detune);
  v.lfo(0.37, 2.2, saw.detune);
  const bp = v.filter('bandpass', { mul: 3, max: 3000 }, 2.2);
  v.noise(k.white).connect(bp);
  bp.connect(v.gain(0.03, lp));
  v.every(() => 3.5 + 2.5 * k.rand(), (T) => {
    stroke.gain.setTargetAtTime(0.74, T, 0.035);
    stroke.gain.setTargetAtTime(1, T + 0.11, 0.16);
  }, 2);
  return v;
}

function bowl(k: Kit, pitch: number, base: number): Voice {
  // Singing bowl: inharmonic modes (1, 2.71, 5.15) each split into beating
  // doublets, plus the slow wobble of the rubbing stick going round.
  const v = new Voice(k, pitch, base, 0.2);
  const wob = v.gain(1, v.out);
  v.lfo(0.55, 0.14, wob.gain);
  v.osc('sine', 1).connect(v.gain(0.5, wob));
  v.osc('sine', 1, 1.15).connect(v.gain(0.22, wob));
  v.osc('sine', 2.71).connect(v.gain(0.18, wob));
  v.osc('sine', 2.71, 1.9).connect(v.gain(0.09, wob));
  v.osc('sine', 5.15, 0.6).connect(v.gain(0.05, wob));
  return v;
}

function pipe(k: Kit, pitch: number, base: number): Voice {
  // Open flue pipe (principal): strong fundamental, a short harmonic series,
  // breath noise around the 3rd harmonic, a chiff at the onset, wind wobble.
  const v = new Voice(k, pitch, base, 0.15);
  const o = v.osc(k.wave('pipe', [1, 0.42, 0.2, 0.11, 0.05, 0.03, 0.015]), 1);
  v.lfo(0.29, 1.1, o.detune);
  o.connect(v.out);
  const bp = v.filter('bandpass', { mul: 3, max: 4000 }, 1.4);
  const breath = v.gain(0, v.out);
  v.noise(k.white).connect(bp);
  bp.connect(breath);
  let first = true;
  v.every(() => 1e6, (T) => {
    if (!first) return;
    first = false;
    breath.gain.setTargetAtTime(0.22, T, 0.015);
    breath.gain.setTargetAtTime(0.035, T + 0.07, 0.12);
  });
  return v;
}

function bell(k: Kit, pitch: number, base: number): Voice {
  // Bronze bell: the lingering hum note (octave below) and prime as a drone,
  // with a soft strike of the full bell spectrum every 7-12 s.
  const v = new Voice(k, pitch, base, 0.2);
  const hum = v.gain(1, v.out);
  v.lfo(0.05, 0.2, hum.gain);
  v.osc('sine', 0.5).connect(v.gain(0.35, hum));
  v.osc('sine', 1, 0.08).connect(v.gain(0.14, hum));
  v.osc('sine', 2, -0.13).connect(v.gain(0.1, hum));
  v.every(() => 7 + 5 * k.rand(), (T) => {
    k.shot('bellSoft', v.pitch, v.out, T, 0.5 + 0.25 * k.rand(), { group: 'bell', max: 3 });
  }, 0.35);
  return v;
}

const VOWELS: readonly (readonly [number, number, number])[] = [
  [730, 1090, 2440], // ah
  [570, 840, 2410], // oh
  [300, 870, 2240], // oo
  [660, 1150, 2500], // ah (brighter)
];

function choir(k: Kit, pitch: number, base: number): Voice {
  // Small choir: three detuned saws (two at pitch, one an octave up) with
  // independent slow pitch drift, through a parallel F1/F2/F3 formant bank
  // that morphs slowly between ah, oh and oo.
  const v = new Voice(k, pitch, base, 0.9);
  const sum = v.gain(1);
  const hp = v.filter('highpass', 150, 0.7);
  const lp = v.filter('lowpass', 3000, 0.5);
  sum.connect(lp);
  lp.connect(hp);
  const s1 = v.osc('sawtooth', 1);
  s1.detune.value = -7;
  s1.connect(v.gain(0.5, sum));
  v.lfo(0.23, 6, s1.detune);
  const s2 = v.osc('sawtooth', 1);
  s2.detune.value = 6;
  s2.connect(v.gain(0.5, sum));
  v.lfo(0.31, 5, s2.detune);
  const s3 = v.osc('sawtooth', 2);
  s3.detune.value = 3;
  s3.connect(v.gain(0.2, sum));
  v.lfo(0.19, 4, s3.detune);
  const phrase = v.gain(1, v.out);
  v.lfo(0.09, 0.14, phrase.gain);
  const f1 = v.filter('bandpass', VOWELS[0][0], 6);
  const f2 = v.filter('bandpass', VOWELS[0][1], 9);
  const f3 = v.filter('bandpass', VOWELS[0][2], 12);
  hp.connect(f1);
  hp.connect(f2);
  hp.connect(f3);
  f1.connect(v.gain(1, phrase));
  f2.connect(v.gain(0.6, phrase));
  f3.connect(v.gain(0.3, phrase));
  let i = 0;
  v.every(() => 9 + 6 * k.rand(), (T) => {
    const w = VOWELS[++i % VOWELS.length];
    f1.frequency.setTargetAtTime(w[0], T, 1.3);
    f2.frequency.setTargetAtTime(w[1], T, 1.3);
    f3.frequency.setTargetAtTime(w[2], T, 1.3);
  }, 6);
  return v;
}

function nave(k: Kit, pitch: number, base: number): Voice {
  // Not a note: the engine opens the cathedral reverb with this voice's level
  // and tunes the hall's strongest room mode to its pitch. The voice itself is
  // only the air of the space: dark noise resonating at that mode, sent 100%
  // wet into the cathedral so it is heard as the room, never as a source.
  const v = new Voice(k, pitch, base, 0.9);
  const src = v.noise(k.brown, 0.97);
  const mode = v.filter('bandpass', { mul: 2 }, 7);
  const lp = v.filter('lowpass', 900, 0.5);
  const breathe = v.gain(1, v.out);
  v.lfo(0.043, 0.3, breathe.gain);
  src.connect(mode);
  mode.connect(lp);
  lp.connect(breathe);
  return v;
}

function whale(k: Kit, pitch: number, base: number): Voice {
  // Humpback-style moans: a scoop up from below to the voice's pitch, a long
  // held tone, then a slow fall (a fourth, or an octave dive), slowly drifting
  // across the stereo field. Two units alternate so moans can overlap.
  const v = new Voice(k, pitch, base, 0.32);
  const pan = v.reg(k.ctx.createStereoPanner());
  krate(pan.pan);
  pan.connect(v.out);
  v.lfo(0.027, 0.55, pan.pan);
  const w = k.wave('whale', [1, 0.38, 0.16, 0.07, 0.03]);
  const units = [0, 1].map(() => {
    const o = v.oscFixed(w, pitch);
    const lp = v.filter('lowpass', pitch * 2, 1.6);
    const g = v.gain(0);
    o.connect(lp);
    lp.connect(g);
    g.connect(pan);
    return { o, lp, g, freeAt: 0 };
  });
  let turn = 0;
  v.every(() => 2.8 + 4 * k.rand(), (T) => {
    const u = units[turn++ % 2];
    if (T < u.freeAt) return;
    const D = (3.6 + 2.6 * k.rand()) / Math.max(0.3, k.motion);
    const p = v.pitch * (k.rand() < 0.2 ? 2 : 1);
    const end = p * (k.rand() < 0.55 ? 0.75 : 0.5);
    const f = u.o.frequency;
    f.cancelScheduledValues(T);
    f.setValueAtTime(p * 0.84, T);
    f.exponentialRampToValueAtTime(p, T + 0.22 * D);
    f.exponentialRampToValueAtTime(p * 1.004, T + 0.66 * D);
    f.exponentialRampToValueAtTime(end, T + D);
    u.g.gain.setTargetAtTime(1, T, 0.1 * D);
    u.g.gain.setTargetAtTime(0, T + 0.62 * D, 0.11 * D);
    u.lp.frequency.setTargetAtTime(p * 3.2, T, 0.15 * D);
    u.lp.frequency.setTargetAtTime(p * 1.1, T + 0.55 * D, 0.2 * D);
    u.freeAt = T + D + 0.6 * D;
  }, 0.2);
  return v;
}

function storm(k: Kit, pitch: number, base: number): Voice {
  // Distant thunderhead: stereo brown noise, low-passed, slowly swelling, with
  // a roll every 9-21 s that opens the filter; a resonant band at the voice
  // pitch gives the rumble a faint note inside the chord.
  const v = new Voice(k, pitch, base, 0.55);
  const src = v.noise(k.brown);
  const hp = v.filter('highpass', 55, 0.6);
  const hp2 = v.filter('highpass', 48, 0.6); // 24 dB/oct: keep the rumble out of the sub-bass mud
  hp.connect(hp2);
  const lp = v.filter('lowpass', 180, 0.6);
  const dark = v.filter('lowpass', 320, 0.5);
  dark.connect(v.out);
  const swell = v.gain(0.4, dark);
  v.lfo(0.061, 0.15, swell.gain);
  src.connect(hp);
  hp2.connect(lp);
  lp.connect(swell);
  const growl = v.filter('bandpass', { mul: 1 }, 9);
  src.connect(growl);
  growl.connect(v.gain(1.1, dark));
  v.every(() => 9 + 12 * k.rand(), (T) => {
    const s = 0.6 + 0.5 * k.rand();
    swell.gain.setTargetAtTime(0.4 + 0.7 * s, T, 0.5);
    swell.gain.setTargetAtTime(0.4, T + 1.8, 2.2);
    lp.frequency.setTargetAtTime(180 + 420 * s, T, 0.35);
    lp.frequency.setTargetAtTime(180, T + 1.4, 1.8);
  }, 2.5);
  return v;
}

function earth(k: Kit, pitch: number, base: number): Voice {
  // The Earth's hum: a sub sine with two faint harmonics (so small speakers
  // still imply it), breathing on a ~30 s cycle. Felt more than heard.
  const v = new Voice(k, pitch, base, 0.15);
  const amp = v.gain(0.8, v.out);
  v.lfo(0.031, 0.2, amp.gain);
  v.osc(k.wave('earth', [1, 0.3, 0.08]), 1).connect(amp);
  return v;
}

function sun(k: Kit, pitch: number, base: number): Voice {
  // The Sun: a cluster of near-unison sines whose slow beating churns like
  // convection, an octave above and a warm triangle an octave below.
  const v = new Voice(k, pitch, base, 0.13);
  const glow = v.gain(1, v.out);
  v.lfo(0.033, 0.18, glow.gain);
  const cluster: [number, number][] = [[-0.41, 0.35], [-0.15, 0.6], [0, 0.75], [0.19, 0.55], [0.47, 0.3]];
  for (const [hz, a] of cluster) v.osc('sine', 1, hz).connect(v.gain(a, glow));
  v.osc('sine', 2, 0.23).connect(v.gain(0.16, glow));
  v.osc(k.wave('sunlow', [1, 0, 0.1]), 0.5).connect(v.gain(0.22, glow));
  return v;
}

function pulsar(k: Kit, pitch: number, base: number): Voice {
  // Pulsar: soft ticks whose rate is the voice pitch folded down by octaves
  // into 1.4-2.8 Hz (so the tempo is literally a subharmonic of the chord),
  // every fourth tick accented.
  const v = new Voice(k, pitch, base, 0.5);
  let beat = 0;
  v.every(() => 1 / foldInto(v.pitch, 1.4), (T) => {
    k.shot('tick', v.pitch * 2, v.out, T, beat % 4 === 0 ? 0.9 : 0.55, { group: 'pulsar', max: 4 });
    beat++;
  }, 0.1);
  return v;
}

function perseus(k: Kit, pitch: number, base: number): Voice {
  // Perseus: a deep drone doubled at the octave (and faintly two octaves up),
  // with a filtered saw so laptop speakers still carry its upper harmonics.
  const v = new Voice(k, pitch, base, 0.2);
  const amp = v.gain(1, v.out);
  v.lfo(0.045, 0.12, amp.gain);
  v.osc('sine', 1).connect(v.gain(0.65, amp));
  v.osc('sine', 2, 0.05).connect(v.gain(0.45, amp));
  v.osc('sine', 4, -0.07).connect(v.gain(0.06, amp));
  const lp = v.filter('lowpass', 330, 0.8);
  v.lfo(0.045, 120, lp.frequency);
  v.osc('sawtooth', 2).connect(lp);
  lp.connect(v.gain(0.1, amp));
  return v;
}

function first(k: Kit, pitch: number, base: number): Voice {
  // The first sound: every tone of the current chord at once, each spanning
  // three octaves, under a slow vast swell that opens and closes a low-pass.
  const v = new Voice(k, pitch, base, 0.2);
  const lp = v.filter('lowpass', 500, 0.7);
  const swell = v.gain(0.4, v.out);
  lp.connect(swell);
  const w = k.wave('first', [1, 0.5, 0, 0.25]);
  const tones = [0, 1, 2, 3, 4, 5].map((i) => {
    const o = v.oscFixed(w, base);
    const g = v.gain(0);
    const p = v.reg(k.ctx.createStereoPanner());
    p.pan.value = (i % 2 === 0 ? -1 : 1) * (0.15 + 0.1 * i);
    o.connect(g);
    g.connect(p);
    p.connect(lp);
    return { o, g };
  });
  const sub = v.oscFixed('sine', base / 2);
  sub.connect(v.gain(0.22, lp));
  v.onChord = (pcs, b, t, tau) => {
    const n = Math.min(pcs.length, tones.length);
    const a = 1 / Math.sqrt(Math.max(1, n));
    tones.forEach((u, i) => {
      if (i < n) {
        glide(u.o.frequency, b * pcs[i], t, tau);
        glide(u.g.gain, a, t, 0.8);
      } else glide(u.g.gain, 0, t, 0.8);
    });
    glide(sub.frequency, b / 2, t, tau);
  };
  v.every(() => 18 + 8 * k.rand(), (T) => {
    swell.gain.setTargetAtTime(1, T, 3);
    lp.frequency.setTargetAtTime(2400, T, 3.5);
    swell.gain.setTargetAtTime(0.38, T + 9, 4);
    lp.frequency.setTargetAtTime(480, T + 9, 4.5);
  }, 0.5);
  return v;
}

export interface VoiceDef {
  /** The voice's register: its base is the root folded into [lo, 2 lo). */
  lo: number;
  pan: number;
  /** Per-voice loudness trim in dB (balanced by measurement). */
  trim: number;
  /** Weight in the low-end (mud) manager. */
  low: number;
  /** Weight in chord-size loudness normalisation. */
  mass: number;
  /** Strike pitch multiplier relative to the voice pitch, and strike gain. */
  strikeMul: number;
  strikeGain: number;
  build(k: Kit, pitch: number, base: number): Voice;
}

// Registers at the home root of 110 Hz: earth/perseus 55, pipe/first/storm 110,
// string/bowl/bell/choir/whale 220, fork/sun/pulsar 440, glass 880.
export const VOICE_DEFS: Record<VoiceId, VoiceDef> = {
  fork: { lo: 400, pan: 0, trim: -5.7, low: 0, mass: 1, strikeMul: 1, strikeGain: 0.19, build: fork },
  glass: { lo: 800, pan: 0.32, trim: 1.2, low: 0, mass: 1, strikeMul: 1, strikeGain: 0.18, build: glass },
  string: { lo: 200, pan: -0.28, trim: -1.6, low: 0.2, mass: 1, strikeMul: 1, strikeGain: 0.3, build: string },
  bowl: { lo: 200, pan: 0.2, trim: 1.9, low: 0.2, mass: 1, strikeMul: 1, strikeGain: 0.35, build: bowl },
  pipe: { lo: 100, pan: -0.1, trim: 1.5, low: 0.8, mass: 1, strikeMul: 1, strikeGain: 0.52, build: pipe },
  bell: { lo: 200, pan: 0.24, trim: 4.5, low: 0.4, mass: 1, strikeMul: 1, strikeGain: 0.42, build: bell },
  choir: { lo: 200, pan: -0.18, trim: -3.0, low: 0.2, mass: 1, strikeMul: 1, strikeGain: 0.37, build: choir },
  nave: { lo: 100, pan: 0, trim: 3.0, low: 0, mass: 0, strikeMul: 1, strikeGain: 0.6, build: nave },
  whale: { lo: 150, pan: 0, trim: -10.0, low: 0.3, mass: 0.8, strikeMul: 1, strikeGain: 0.3, build: whale },
  storm: { lo: 100, pan: 0, trim: 0.5, low: 1, mass: 0.8, strikeMul: 1, strikeGain: 0.47, build: storm },
  earth: { lo: 40, pan: 0, trim: 0.0, low: 1, mass: 0.8, strikeMul: 1, strikeGain: 0.43, build: earth },
  sun: { lo: 300, pan: 0.12, trim: -0.7, low: 0, mass: 1, strikeMul: 1, strikeGain: 0.33, build: sun },
  pulsar: { lo: 400, pan: -0.4, trim: 2.0, low: 0, mass: 0.4, strikeMul: 2, strikeGain: 0.56, build: pulsar },
  perseus: { lo: 50, pan: 0, trim: 1.0, low: 1, mass: 0.9, strikeMul: 1, strikeGain: 0.36, build: perseus },
  first: { lo: 100, pan: 0, trim: 0.9, low: 0.6, mass: 1, strikeMul: 1, strikeGain: 0.41, build: first },
};
