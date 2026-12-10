// Save / load. deserialize() never throws: garbage in → fresh game + error message.

import { CHORD_BY_ID, MAX_NUMBER, SAVE_VERSION, UPGRADE_BY_ID } from './config';
import { checkUnlocks, refreshStations } from './core';
import { parseFigureKey } from './figures';
import { parseRatio, ratioKey } from './ratio';
import { newGame } from './state';
import type { FeatureId, GameState, Movement, PhenomenonId, StationState } from './types';
import { AUTO_KEYS, PHENOMENON_IDS, VOICE_IDS } from './types';

const FEATURES: FeatureId[] = ['bow', 'modes', 'tuning', 'ringOut', 'overtones', 'stations', 'descent', 'freePlay'];

export interface SaveEnvelope {
  format: 'nodal';
  version: number;
  savedAtMs: number;
  state: Omit<GameState, 'events'>;
}

/** Serialize to a JSON string. Pass Date.now() as nowMs so offline time can be computed on load. */
export function serialize(state: GameState, nowMs?: number): string {
  const { events: _events, ...rest } = state;
  const savedAtMs = Number.isFinite(nowMs) ? (nowMs as number) : state.savedAtMs;
  const env: SaveEnvelope = { format: 'nodal', version: SAVE_VERSION, savedAtMs, state: { ...rest, savedAtMs } };
  return JSON.stringify(env);
}

/** Base64 text for export/import by copy-paste. */
export function exportSave(state: GameState, nowMs?: number): string {
  return 'NODAL1:' + toBase64(serialize(state, nowMs));
}

export interface LoadResult {
  state: GameState;
  /** null when the save loaded cleanly. */
  error: string | null;
  /** Save version before migration, when a migration ran. */
  migratedFrom: number | null;
}

/** Parse a save produced by serialize() or exportSave(). Never throws. */
export function deserialize(text: string): LoadResult {
  try {
    if (typeof text !== 'string' || text.trim() === '') return fresh('Empty save.');
    let raw = text.trim();
    if (raw.startsWith('NODAL1:')) raw = fromBase64(raw.slice(7));
    else if (!raw.startsWith('{')) {
      try {
        raw = fromBase64(raw);
      } catch {
        return fresh('Not a Nodal save.');
      }
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fresh('The save is not valid JSON.');
    }
    if (!isObj(parsed) || parsed.format !== 'nodal' || !isObj(parsed.state)) return fresh('Not a Nodal save.');
    const version = num(parsed.version, 0);
    if (version > SAVE_VERSION) return fresh(`The save comes from a newer version (${version}).`);
    let s: Record<string, unknown> = parsed.state as Record<string, unknown>;
    let migratedFrom: number | null = null;
    if (version < SAVE_VERSION) {
      migratedFrom = version;
      s = migrate(s, version);
    }
    const state = sanitize(s);
    state.savedAtMs = num(parsed.savedAtMs, state.savedAtMs);
    return { state, error: null, migratedFrom };
  } catch (e) {
    return fresh(`Could not read the save (${e instanceof Error ? e.message : 'unknown error'}).`);
  }
}

export const importSave = deserialize;

function fresh(error: string): LoadResult {
  return { state: newGame(), error, migratedFrom: null };
}

// ---------------------------------------------------------------------------
// Migrations: MIGRATIONS[v] turns a version-v state into version v+1.

export const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // 0 → 1: pre-release saves had no version; nothing structural changed.
  0: (s) => ({ ...s }),
};

export function migrate(s: Record<string, unknown>, from: number): Record<string, unknown> {
  let cur = s;
  for (let v = Math.max(0, from); v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (m) cur = m(cur);
  }
  return cur;
}

// ---------------------------------------------------------------------------
// Sanitising

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function num(x: unknown, dflt: number, min = -MAX_NUMBER, max = MAX_NUMBER): number {
  const v = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN;
  if (!Number.isFinite(v)) return dflt;
  return Math.max(min, Math.min(max, v));
}

function int(x: unknown, dflt: number, min: number, max: number): number {
  return Math.floor(num(x, dflt, min, max));
}

function bool(x: unknown, dflt: boolean): boolean {
  return typeof x === 'boolean' ? x : dflt;
}

function strArr(x: unknown, max = 1000): string[] {
  if (!Array.isArray(x)) return [];
  return x.filter((v): v is string => typeof v === 'string' && v.length < 64).slice(0, max);
}

function sanitize(s: Record<string, unknown>): GameState {
  const g = newGame(int(s.rng, 0x5eed1, 0, 0xffffffff));
  g.rng = int(s.rng, g.rng, 0, 0xffffffff) >>> 0;
  g.time = num(s.time, 0, 0);
  g.runTime = num(s.runTime, 0, 0);
  const mv = int(s.movement, 1, 1, 3);
  g.movement = mv as Movement;
  g.resonance = num(s.resonance, 0, 0);
  g.runEarned = num(s.runEarned, 0, 0);
  g.totalEarned = num(s.totalEarned, 0, 0);

  const ratios = strArr(s.ratios, 200)
    .map((r) => parseRatio(r))
    .filter((q): q is NonNullable<typeof q> => !!q && q.n / q.d >= 1 && q.n / q.d <= 2)
    .map(ratioKey);
  g.ratios = ['1/1', ...ratios.filter((r, i) => r !== '1/1' && ratios.indexOf(r) === i)];

  const voices = isObj(s.voices) ? s.voices : {};
  for (const id of VOICE_IDS) {
    const v = isObj(voices[id]) ? (voices[id] as Record<string, unknown>) : {};
    const ratio = typeof v.ratio === 'string' && g.ratios.includes(v.ratio) ? v.ratio : '1/1';
    g.voices[id] = { owned: int(v.owned, 0, 0, 1e7), revealed: id === 'fork' || bool(v.revealed, false), ratio };
  }

  g.mode = int(s.mode, 0, 0, 5000);
  const bm = Array.isArray(s.bestMode) ? s.bestMode : [];
  g.bestMode = [int(bm[0], 0, 0, 5000), int(bm[1], -1, -1, 5000), int(bm[2], -1, -1, 5000)];
  g.bestMode[mv - 1] = Math.max(g.bestMode[mv - 1], g.mode);
  const figs = strArr(s.figures, 5000).filter((k) => !!parseFigureKey(k));
  g.figures = [...new Set([...g.figures, ...figs])];
  g.features = [...new Set(['bow' as FeatureId, ...strArr(s.features).filter((f): f is FeatureId => (FEATURES as string[]).includes(f))])];
  g.chords = [...new Set(strArr(s.chords).filter((c) => !!CHORD_BY_ID[c]))];
  g.overtones = num(s.overtones, 0, 0);
  g.overtonesEarned = num(s.overtonesEarned, g.overtones, 0);
  g.upgrades = [...new Set(strArr(s.upgrades).filter((u) => !!UPGRADE_BY_ID[u]))];

  const bow = isObj(s.bow) ? s.bow : {};
  g.bow = { pressure: 0, amp: num(bow.amp, 0, 0, 1.5), vel: num(bow.vel, 0, -100, 100) };

  const auto = isObj(s.auto) ? s.auto : {};
  for (const k of AUTO_KEYS) g.auto[k] = bool(auto[k], true);
  g.autoClock = num(s.autoClock, 0, 0, 10);

  const caps = isObj(s.captures) ? s.captures : {};
  for (const p of PHENOMENON_IDS) g.captures[p] = int(caps[p], 0, 0, 1e9);
  g.recordings = num(s.recordings, 0, 0);
  const stations = Array.isArray(s.stations) ? s.stations.slice(0, 8) : [];
  g.stations = stations.filter(isObj).map((st): StationState => {
    const x = num(st.x, 0, -1, 1);
    const y = num(st.y, 0, -1, 1);
    const r = Math.hypot(x, y);
    const target = (PHENOMENON_IDS as readonly string[]).includes(st.target as string) ? (st.target as PhenomenonId) : 'evensong';
    return {
      x: r > 0.98 ? (x * 0.98) / r : x,
      y: r > 0.98 ? (y * 0.98) / r : y,
      placed: bool(st.placed, true),
      target,
      progress: num(st.progress, 0, 0, 0.999999),
      quality: num(st.quality, 0.5, 0, 1),
    };
  });

  g.depth = int(s.depth, 0, 0, 2000);
  g.maxDepth = Math.max(g.depth, int(s.maxDepth, 0, 0, 2000));
  g.ended = bool(s.ended, false);
  g.endedAt = num(s.endedAt, -1, -1);
  const flags = isObj(s.flags) ? s.flags : {};
  g.flags = {};
  for (const [k, v] of Object.entries(flags)) if (typeof v === 'boolean' && k.length < 64) g.flags[k] = v;
  g.unseen = strArr(s.unseen, 200);
  const st = isObj(s.stats) ? s.stats : {};
  const mAt = Array.isArray(st.movementAt) ? st.movementAt : [];
  g.stats = {
    ringOuts: int(st.ringOuts, 0, 0, 1e9),
    rests: int(st.rests, 0, 0, 1e9),
    descents: int(st.descents, 0, 0, 1e9),
    purchases: int(st.purchases, 0, 0, 1e12),
    manualPurchases: int(st.manualPurchases, 0, 0, 1e12),
    bowSeconds: num(st.bowSeconds, 0, 0),
    movementAt: [0, num(mAt[1], -1, -1), num(mAt[2], -1, -1)],
    firstRingOutAt: num(st.firstRingOutAt, -1, -1),
    bestRunEarned: num(st.bestRunEarned, 0, 0),
    longestRun: num(st.longestRun, 0, 0),
  };
  g.savedAtMs = num(s.savedAtMs, 0, 0);
  g.events = [];
  if (g.movement === 3) for (const station of g.stations) station.quality = 1;
  refreshStations(g);
  checkUnlocks(g);
  g.events = [];
  return g;
}

// ---------------------------------------------------------------------------
// base64 (ASCII payloads only; saves are plain ASCII JSON)

function toBase64(s: string): string {
  const b = (globalThis as { btoa?: (s: string) => string }).btoa;
  if (b) return b(s);
  throw new Error('btoa unavailable');
}

function fromBase64(s: string): string {
  const a = (globalThis as { atob?: (s: string) => string }).atob;
  if (a) return a(s.replace(/\s+/g, ''));
  throw new Error('atob unavailable');
}
