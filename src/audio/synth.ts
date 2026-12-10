// Procedural sample generation: noise loops, modal (sum of decaying sines)
// one-shots, and reverb impulse responses. Everything is computed in JS at
// the context's sample rate; there are no sample files.

export interface ModalPartial {
  /** Frequency ratio to the reference pitch. */
  r: number;
  /** Amplitude. */
  a: number;
  /** Exponential decay time constant, seconds. */
  tau: number;
  /** If set, the partial is a beating doublet split by this many Hz. */
  beat?: number;
}

export interface ModalRecipe {
  partials: ModalPartial[];
  /** Raised-cosine attack, seconds. */
  attack: number;
  /** Optional noise transient (mallet / breath). lp = one-pole low-pass Hz. */
  noise?: { a: number; tau: number; lp: number };
  /** Optional one-pole low-pass over the whole sound (soft mallet), Hz at the reference pitch. */
  lp?: number;
}

export function whiteNoise(ctx: BaseAudioContext, seconds: number, rand: () => number, channels = 1): AudioBuffer {
  const n = Math.ceil(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(channels, n, ctx.sampleRate);
  for (let c = 0; c < channels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = rand() * 2 - 1;
  }
  return buf;
}

/** Leaky-integrated ("red/brown") noise, stereo-decorrelated, with a seamless loop point. */
export function brownNoise(ctx: BaseAudioContext, seconds: number, rand: () => number, channels = 2): AudioBuffer {
  const sr = ctx.sampleRate;
  const n = Math.ceil(seconds * sr);
  const m = Math.ceil(0.4 * sr);
  const buf = ctx.createBuffer(channels, n, sr);
  const leak = Math.exp((-2 * Math.PI * 20) / sr); // ~20 Hz corner: flat below, -6 dB/oct above
  const tmp = new Float32Array(n + m);
  for (let c = 0; c < channels; c++) {
    let y = 0;
    let mean = 0;
    for (let i = 0; i < n + m; i++) {
      y = leak * y + (1 - leak) * (rand() * 2 - 1);
      tmp[i] = y;
      mean += y;
    }
    mean /= n + m;
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = tmp[i] - mean;
    // crossfade the overhang into the head so the loop is continuous
    for (let i = 0; i < m; i++) {
      const w = i / m;
      d[i] = (tmp[i] - mean) * Math.sqrt(w) + (tmp[n + i] - mean) * Math.sqrt(1 - w);
    }
    let pk = 0;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
    const s = pk > 0 ? 0.9 / pk : 1;
    for (let i = 0; i < n; i++) d[i] *= s;
  }
  return buf;
}

/** Render a modal recipe at refHz into a mono buffer (peak-normalised to 0.95). */
export function renderModal(ctx: BaseAudioContext, rec: ModalRecipe, refHz: number, rand: () => number, tauScale = 1): AudioBuffer {
  const sr = ctx.sampleRate;
  let maxTau = 0;
  for (const p of rec.partials) maxTau = Math.max(maxTau, p.tau * tauScale);
  if (rec.noise) maxTau = Math.max(maxTau, rec.noise.tau);
  const dur = Math.min(12, rec.attack + maxTau * 7 + 0.06);
  const n = Math.max(64, Math.ceil(dur * sr));
  const buf = ctx.createBuffer(1, n, sr);
  const out = buf.getChannelData(0);
  // Partials stop at 0.3 sr: one-shots are played back at rate <= 1 with linear
  // interpolation, and keeping the top octave empty keeps its images inaudible.
  const nyq = sr * 0.3;
  for (const p of rec.partials) {
    const f0 = p.r * refHz;
    const comps: [number, number][] = p.beat
      ? [[f0 - p.beat / 2, p.a * 0.55], [f0 + p.beat / 2, p.a * 0.45]]
      : [[f0, p.a]];
    const tau = p.tau * tauScale;
    for (const [f, a] of comps) {
      if (!(f > 0) || f >= nyq) continue;
      const w = (2 * Math.PI * f) / sr;
      const cw = Math.cos(w);
      const sw = Math.sin(w);
      const ph = rand() * 2 * Math.PI;
      let x = Math.cos(ph);
      let y = Math.sin(ph);
      const dec = Math.exp(-1 / (tau * sr));
      let env = a;
      const len = Math.min(n, Math.ceil((rec.attack + tau * 7.5) * sr));
      for (let i = 0; i < len; i++) {
        out[i] += y * env;
        const nx = x * cw - y * sw;
        y = x * sw + y * cw;
        x = nx;
        env *= dec;
      }
    }
  }
  if (rec.noise) {
    const { a, tau, lp } = rec.noise;
    const k = 1 - Math.exp((-2 * Math.PI * lp) / sr);
    const dec = Math.exp(-1 / (tau * sr));
    let env = a;
    let z = 0;
    const len = Math.min(n, Math.ceil(tau * 9 * sr));
    for (let i = 0; i < len; i++) {
      z += k * (rand() * 2 - 1 - z);
      out[i] += z * env * 2.5;
      env *= dec;
    }
  }
  if (rec.lp) {
    const k = 1 - Math.exp((-2 * Math.PI * rec.lp) / sr);
    let z = 0;
    for (let i = 0; i < n; i++) {
      z += k * (out[i] - z);
      out[i] = z;
    }
  }
  const A = Math.max(1, Math.round(rec.attack * sr));
  for (let i = 0; i < Math.min(A, n); i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / A);
  const F = Math.min(Math.round(0.05 * sr), n >> 2);
  for (let i = 0; i < F; i++) out[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / F);
  let pk = 0;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
  const s = pk > 0 ? 0.95 / pk : 1;
  for (let i = 0; i < n; i++) out[i] *= s;
  return buf;
}

export interface ImpulseOptions {
  seconds: number;
  /** Decay time (-60 dB) of the low band. */
  t60Low: number;
  /** Decay time of the high band (air absorption: shorter). */
  t60High: number;
  /** Crossover between the two bands, Hz. */
  crossover: number;
  predelay: number;
  /** Window for the sparse early reflections, seconds. */
  early: number;
  /** Build-up time constant of the diffuse tail, seconds. */
  rise: number;
  /** 1 (mono) or 2 (stereo, decorrelated). Default 2. */
  channels?: number;
}

/**
 * Stereo reverb impulse: decorrelated noise split into two complementary bands
 * that decay at different rates (so the tail darkens like a real room), a soft
 * build-up, a handful of early reflections, and a pre-delay. Normalised to unit
 * energy per channel so the return gain sets the wet level directly.
 */
export function makeImpulse(ctx: BaseAudioContext, o: ImpulseOptions, rand: () => number): AudioBuffer {
  const sr = ctx.sampleRate;
  const pd = Math.round(o.predelay * sr);
  const len = Math.ceil(o.seconds * sr);
  const n = pd + len;
  const chans = o.channels ?? 2;
  const buf = ctx.createBuffer(chans, n, sr);
  const aLP = 1 - Math.exp((-2 * Math.PI * o.crossover) / sr);
  const kL = Math.exp(-6.91 / (o.t60Low * sr));
  const kH = Math.exp(-6.91 / (o.t60High * sr));
  const kR = Math.exp(-1 / (o.rise * sr));
  let energy = 0;
  for (let c = 0; c < chans; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    let eL = 1;
    let eH = 1;
    let r = 1;
    for (let i = 0; i < len; i++) {
      const w = rand() * 2 - 1;
      lp += aLP * (w - lp);
      const hi = w - lp;
      d[pd + i] = (lp * eL + hi * eH) * (1 - r);
      eL *= kL;
      eH *= kH;
      r *= kR;
    }
    const nEarly = 9;
    for (let j = 0; j < nEarly; j++) {
      const t = pd + Math.floor(rand() * o.early * sr);
      const amp = 0.55 * (1 - j / (nEarly + 2)) * (rand() < 0.5 ? -1 : 1);
      if (t < n) d[t] += amp;
    }
    const F = Math.round(0.08 * len);
    for (let i = 0; i < F; i++) d[n - 1 - i] *= i / F;
    for (let i = 0; i < n; i++) energy += d[i] * d[i];
  }
  const s = energy > 0 ? Math.sqrt(chans / energy) : 1;
  for (let c = 0; c < chans; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] *= s;
  }
  return buf;
}

/** A soft ceiling: linear below `knee`, tanh-shaped approach to `ceiling` above. */
export function softClipCurve(knee: number, ceiling: number, size = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(size * 4));
  const span = ceiling - knee;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const y = ax <= knee ? ax : knee + span * Math.tanh((ax - knee) / span);
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}
