// Offline render harness for the audio engine. Renders scripted scenarios with
// an OfflineAudioContext through the *same* engine code the game uses, and
// exposes the result to tools/audio-check.mjs (headless Edge via playwright-core).
import { createAudio, DEFAULT_RATE, type AudioEngine, type VoiceId, type VoiceSetting } from '../src/audio';

type Step = (e: AudioEngine) => void;
interface Scenario {
  dur: number;
  about: string;
  events: [number, Step][];
  marks?: [number, number, string][];
  /** Scheduler tick interval in audio seconds (default 0.2). Larger = fewer suspends, for CPU benchmarks. */
  tickEvery?: number;
}

// Render at the rate the engine uses in the browser; ?sr=48000 to compare.
const SR = Number(new URLSearchParams(location.search).get('sr')) || DEFAULT_RATE;
const R = { u: 1, M2: 9 / 8, m3: 6 / 5, M3: 5 / 4, P4: 4 / 3, P5: 3 / 2, m6: 8 / 5, M6: 5 / 3, h7: 7 / 4, M7: 15 / 8, P8: 2 };

const MOVEMENT1: VoiceSetting[] = [
  { id: 'fork', ratio: R.u, level: 0.7 },
  { id: 'glass', ratio: R.M3, level: 0.55 },
  { id: 'string', ratio: R.P5, level: 0.6 },
  { id: 'bowl', ratio: R.P8, level: 0.5 },
  { id: 'pipe', ratio: R.u, level: 0.55 },
  { id: 'bell', ratio: R.P5, level: 0.5 },
];

const ALL15: VoiceSetting[] = [
  { id: 'fork', ratio: R.u, level: 0.8 },
  { id: 'glass', ratio: R.M3, level: 0.8 },
  { id: 'string', ratio: R.P5, level: 0.8 },
  { id: 'bowl', ratio: R.P8, level: 0.8 },
  { id: 'pipe', ratio: R.u, level: 0.8 },
  { id: 'bell', ratio: R.P5, level: 0.8 },
  { id: 'choir', ratio: R.M3, level: 0.8 },
  { id: 'nave', ratio: R.u, level: 0.8 },
  { id: 'whale', ratio: R.P5, level: 0.8 },
  { id: 'storm', ratio: R.u, level: 0.8 },
  { id: 'earth', ratio: R.u, level: 0.8 },
  { id: 'sun', ratio: R.M3, level: 0.8 },
  { id: 'pulsar', ratio: R.u, level: 0.8 },
  { id: 'perseus', ratio: R.u, level: 0.8 },
  { id: 'first', ratio: R.h7, level: 0.8 },
];

const EARTH_CHORD: VoiceSetting[] = [
  { id: 'fork', ratio: R.u, level: 0.7 },
  { id: 'string', ratio: R.P5, level: 0.6 },
  { id: 'bell', ratio: R.M3, level: 0.5 },
  { id: 'choir', ratio: R.u, level: 0.7 },
  { id: 'nave', ratio: R.u, level: 0.6 },
  { id: 'whale', ratio: R.P5, level: 0.6 },
  { id: 'earth', ratio: R.u, level: 0.7 },
];

const IDS: VoiceId[] = ['fork', 'glass', 'string', 'bowl', 'pipe', 'bell', 'choir', 'nave', 'whale', 'storm', 'earth', 'sun', 'pulsar', 'perseus', 'first'];

function staggered(list: VoiceSetting[], every: number, from = 0): [number, Step][] {
  return list.map((_, i) => [from + i * every, (e: AudioEngine) => e.setVoices(list.slice(0, i + 1))] as [number, Step]);
}

function ramp(t0: number, t1: number, p0: number, p1: number, f: (e: AudioEngine, v: number) => void, dt = 0.05): [number, Step][] {
  const out: [number, Step][] = [];
  for (let t = t0; t <= t1 + 1e-9; t += dt) {
    const v = p0 + ((p1 - p0) * (t - t0)) / (t1 - t0);
    out.push([t, (e) => f(e, v)]);
  }
  return out;
}

const SCENARIOS: Record<string, Scenario> = {
  fork: {
    dur: 24,
    about: 'minute 1: a single tuning fork fades in, one strike at 12 s, fades out at 18 s (release + teardown)',
    events: [
      [0, (e) => e.setVoices([{ id: 'fork', ratio: 1, level: 0.6 }])],
      [12, (e) => e.strike('fork', 0.8)],
      [18, (e) => e.setVoices([])],
    ],
  },
  movement1: {
    dur: 30,
    about: 'six workshop voices enter every 2 s; glass retuned 5/4 -> 6/5 at 16 s; string up at 20 s; pipe out at 24 s',
    events: [
      ...staggered(MOVEMENT1, 2),
      [16, (e) => e.setVoices(MOVEMENT1.map((v) => (v.id === 'glass' ? { ...v, ratio: R.m3 } : v)))],
      [20, (e) => e.setVoices(MOVEMENT1.map((v) => (v.id === 'glass' ? { ...v, ratio: R.m3 } : v.id === 'string' ? { ...v, level: 0.9 } : v)))],
      [24, (e) => e.setVoices(MOVEMENT1.filter((v) => v.id !== 'pipe').map((v) => (v.id === 'glass' ? { ...v, ratio: R.m3 } : v.id === 'string' ? { ...v, level: 0.9 } : v)))],
    ],
  },
  all15: {
    dur: 30,
    about: 'all fifteen voices enter 0.25 s apart at level 0.8 and hold',
    events: staggered(ALL15, 0.25),
  },
  bow: {
    dur: 24,
    about: 'fork + string; bow 0->0.8 at 2-3 s, held to 6 s, released; varying pressure 10-17 s, released, ring-down',
    events: [
      [0, (e) => e.setVoices([{ id: 'fork', ratio: 1, level: 0.6 }, { id: 'string', ratio: R.P5, level: 0.5 }])],
      ...ramp(2, 3, 0, 0.8, (e, v) => e.bow(v)),
      [6, (e) => e.bow(0)],
      ...ramp(10, 17, 0, 1, (e, v) => e.bow(0.6 + 0.4 * Math.sin(v * Math.PI * 5))),
      [17.02, (e) => e.bow(0)],
    ],
  },
  buys: {
    dur: 26,
    about: 'movement I chord; 20 buys in 2 s at 3-5 s; mode 7 s; unlock 10 s; chord 13 s; deny x3 16 s; prestige 18 s',
    events: [
      [0, (e) => e.setVoices(MOVEMENT1)],
      ...Array.from({ length: 20 }, (_, i) => [3 + i * 0.1, (e: AudioEngine) => e.cue('buy')] as [number, Step]),
      [7, (e) => e.cue('mode')],
      [10, (e) => e.cue('unlock')],
      [13, (e) => e.cue('chord')],
      [16, (e) => e.cue('deny')],
      [16.15, (e) => e.cue('deny')],
      [16.5, (e) => e.cue('deny')],
      [18, (e) => e.cue('prestige')],
    ],
    marks: [[0.5, 2.9, 'drone'], [3, 5.5, 'buy x20'], [7, 9, 'mode'], [10, 12, 'unlock'], [13, 15.5, 'chord'], [16, 17, 'deny'], [18, 24, 'prestige']],
  },
  finale: {
    dur: 28,
    about: 'all fifteen voices, then the finale cue at 6 s (auto-bow swell, rolled 3-octave chord, cathedral bloom), bow by hand at 20-23 s',
    events: [
      [0, (e) => e.setVoices(ALL15)],
      [6, (e) => e.cue('finale')],
      ...ramp(20, 21, 0, 1, (e, v) => e.bow(v)),
      [23, (e) => e.bow(0)],
    ],
  },
  descent: {
    dur: 32,
    about: 'Earth chord; root 110 -> 55 (4 s) -> 27.5 (9 s) -> 13.75 (14 s) -> 6.875 (18 s) -> 1.72 (22 s), then up to 98 Hz (27 s)',
    events: [
      [0, (e) => e.setVoices(EARTH_CHORD)],
      [4, (e) => e.setFundamental(55, 3000)],
      [9, (e) => e.setFundamental(27.5, 3000)],
      [14, (e) => e.setFundamental(13.75, 3000)],
      [18, (e) => e.setFundamental(6.875, 3000)],
      [22, (e) => e.setFundamental(1.71875, 3000)],
      [27, (e) => e.setFundamental(98, 2000)],
    ],
  },
  toggle: {
    dur: 20,
    about: 'click hunt: voices switched on/off and retuned every 0.3 s for 14 s, buys interleaved',
    events: Array.from({ length: 47 }, (_, i) => [i * 0.3, (e: AudioEngine) => {
      const ratios = [1, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 3 / 2, 8 / 5, 5 / 3, 7 / 4, 15 / 8, 2];
      const list: VoiceSetting[] = [];
      IDS.forEach((id, j) => {
        if ((i + j) % 3 !== 0) list.push({ id, ratio: ratios[(i * 3 + j) % ratios.length], level: 0.3 + ((i + j) % 5) * 0.15 });
      });
      e.setVoices(list);
      if (i % 2 === 0) e.cue('buy');
    }] as [number, Step]),
  },
  singles: {
    dur: 15 * 6,
    about: 'each voice alone at level 1 for 4 s (segments for level calibration)',
    events: IDS.flatMap((id, i) => [
      [i * 6, (e: AudioEngine) => e.setVoices([{ id, ratio: 1, level: 1 }])],
      [i * 6 + 4, (e: AudioEngine) => e.setVoices([])],
    ] as [number, Step][]),
    marks: IDS.map((id, i) => [i * 6 + 1.5, i * 6 + 4, id] as [number, number, string]),
  },
  idle: {
    dur: 10,
    about: 'benchmark: no voices (master chain + room reverb only), 1 s ticks',
    events: [],
    tickEvery: 1,
  },
  bench_fork: {
    dur: 10,
    about: 'benchmark: single fork, 1 s ticks',
    events: [[0, (e) => e.setVoices([{ id: 'fork', ratio: 1, level: 0.6 }])]],
    tickEvery: 1,
  },
  bench_all15: {
    dur: 10,
    about: 'benchmark: all fifteen voices + cathedral, 1 s ticks',
    events: [[0, (e) => e.setVoices(ALL15)]],
    tickEvery: 1,
  },
  bench_bow: {
    dur: 10,
    about: 'benchmark: all fifteen voices + cathedral + bowing, 1 s ticks',
    events: [[0, (e) => { e.setVoices(ALL15); e.bow(0.7); }]],
    tickEvery: 1,
  },
  strikes: {
    dur: 17,
    about: 'one strike per voice per second over silence',
    events: IDS.map((id, i) => [0.5 + i, (e: AudioEngine) => e.strike(id, 0.9)] as [number, Step]),
    marks: IDS.map((id, i) => [0.5 + i, 1.5 + i, id] as [number, number, string]),
  },
};

interface RenderMeta {
  name: string;
  about: string;
  sampleRate: number;
  seconds: number;
  wallMs: number;
  realtimeFactor: number;
  preSafetyPeak: number;
  preSafetyPeakAt: number;
  maxNodes: number;
  maxOneShots: number;
  marks: [number, number, string][];
}

const store = new Map<string, Float32Array[]>();

async function render(name: string): Promise<RenderMeta> {
  const sc = SCENARIOS[name];
  if (!sc) throw new Error(`no scenario ${name}`);
  const length = Math.round(sc.dur * SR);
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length, sampleRate: SR });
  const every = sc.tickEvery ?? 0.2;
  const eng = createAudio({ context: ctx, manualTick: true, seed: 7, lookahead: every + 0.25, volume: 1 });
  await eng.unlock();
  // pre-safety peak meter: two analysers polled at every tick (window > tick interval, so nothing is missed)
  const split = ctx.createChannelSplitter(2);
  const anL = ctx.createAnalyser();
  const anR = ctx.createAnalyser();
  anL.fftSize = anR.fftSize = every > 0.3 ? 32768 : 16384;
  const sink = ctx.createGain();
  sink.gain.value = 0;
  eng.debug.preSafety?.connect(split);
  split.connect(anL, 0);
  split.connect(anR, 1);
  anL.connect(sink);
  anR.connect(sink);
  sink.connect(ctx.destination);
  const tmp = new Float32Array(anL.fftSize);
  let peak = 0;
  let peakAt = 0;
  let maxNodes = 0;
  let maxShots = 0;
  const poll = (t: number) => {
    for (const an of [anL, anR]) {
      an.getFloatTimeDomainData(tmp);
      for (let i = 0; i < tmp.length; i++) {
        const a = Math.abs(tmp[i]);
        if (a > peak) {
          peak = a;
          peakAt = t - (tmp.length - i) / SR;
        }
      }
    }
    const s = eng.debug.stats();
    maxNodes = Math.max(maxNodes, s.nodes);
    maxShots = Math.max(maxShots, s.oneShots);
  };

  const q = (t: number) => (Math.round((t * SR) / 128) * 128) / SR;
  const byTime = new Map<number, Step[]>();
  const at = (t: number, f: Step | null) => {
    const k = q(t);
    if (!byTime.has(k)) byTime.set(k, []);
    if (f) byTime.get(k)!.push(f);
  };
  for (const [t, f] of sc.events) at(t, f);
  for (let t = 0; t < sc.dur; t += every) at(t, null);
  const times = [...byTime.keys()].sort((a, b) => a - b);
  for (const t of times) {
    const steps = byTime.get(t)!;
    if (t <= 0) {
      for (const f of steps) f(eng);
      eng.debug.tick();
      continue;
    }
    if (t >= sc.dur) continue;
    void ctx.suspend(t).then(() => {
      for (const f of steps) f(eng);
      eng.debug.tick();
      poll(t);
      void ctx.resume();
    });
  }
  const t0 = performance.now();
  const buf = await ctx.startRendering();
  const wallMs = performance.now() - t0;
  store.set(name, [buf.getChannelData(0), buf.getChannelData(1)]);
  return {
    name, about: sc.about, sampleRate: SR, seconds: sc.dur, wallMs, realtimeFactor: sc.dur / (wallMs / 1000),
    preSafetyPeak: peak, preSafetyPeakAt: peakAt, maxNodes, maxOneShots: maxShots, marks: sc.marks ?? [],
  };
}

/** base64 of a slice of a rendered channel (Float32 little-endian). */
function chunk(name: string, ch: number, offset: number, count: number): string {
  const d = store.get(name)?.[ch];
  if (!d) return '';
  const part = d.subarray(offset, Math.min(d.length, offset + count));
  const bytes = new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(s);
}

declare global {
  interface Window {
    __audio: {
      scenarios: () => string[];
      render: (name: string) => Promise<RenderMeta>;
      chunk: typeof chunk;
      length: (name: string) => number;
      drop: (name: string) => void;
    };
  }
}

window.__audio = {
  scenarios: () => Object.keys(SCENARIOS),
  render,
  chunk,
  length: (name) => store.get(name)?.[0]?.length ?? 0,
  drop: (name) => void store.delete(name),
};

const el = document.getElementById('status');
if (el) el.textContent = `ready: ${Object.keys(SCENARIOS).join(', ')}`;
