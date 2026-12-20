// Nodal engine: public API. See docs/ENGINE_API.md.

export * from './types';
export { newGame, cloneState } from './state';
export { tick, advanceBow, bowTarget, ringDownTau, MAX_TICK_SECONDS } from './tick';
export {
  buyVoice, buyMode, tune, applyAutoTune, buyUpgrade, upgradeStatus, ringOut, rest, descend, playFirstSound,
  placeStation, setStationTarget, setBow, setAuto, markSeen, type BuyAmount,
} from './actions';
export {
  production, multipliers, voiceView, visibleVoices, voiceLevel, currentFigure, modeView, figureBook, seenFigures,
  chordForAudio, palette, chordView, upgradesView, prestigeView, fundamentalHz, audioRootHz, depthView,
  milestoneMultiplier, movementMultiplier, octaveDepth, endingView,
  stationsView, stationQualityAt, bowView, goals, nextGoal, logProgress, isNew, chordName, ratioName,
  type VoiceView, type ModeView, type FigureBookEntry, type AudioVoice, type RatioView, type ChordListEntry,
  type ChordView, type UpgradeView, type PrestigeView, type DepthView, type EndingView, type StationView,
  type StationsView, type BowView, type Goal,
} from './selectors';
export {
  computeRates, globalMultiplier, voiceCost, maxAffordable, modeCost, ringOutGain, reachableDepth, depthThreshold,
  type Rates, type MultBreakdown,
} from './economy';
export { canRest, endingReady, availablePhenomena } from './core';
export { getMods, price, type Mods } from './economy';
export { drainEvents } from './events';
export { serialize, deserialize, exportSave, importSave, migrate, type LoadResult } from './save';
export { applyOffline, offlineSecondsSince, type OfflineReport } from './offline';
export { format, formatInt, formatRate, formatDuration, formatClock, formatHz } from './format';
export {
  figureFor, figureList, figureKey, parseFigureKey, figureAmplitude, figureIntensity, antinodeSpots, shapeForMovement,
  besselJ, besselZeros, circleRadial,
} from './figures';
export { debugGrant, debugJumpTo, debugJumpMinutes, JUMP_POINTS, UNSEEN_KEPT_AFTER_JUMP, type JumpPoint, type Grant } from './debug';
export {
  VOICES, VOICE_BY_ID, CHORDS, UPGRADES, PHENOMENA, RATIO_NAMES, MILESTONES, MILESTONE_MULT, OFFLINE, AUTOSAVE_MS,
  DESCENT, MIDDLE_C_HZ, SERIES_ON_ROOT, SAVE_VERSION, REST, MOVEMENT_MULT, MODE_MULT, CODA_MULT, MAX_NUMBER,
} from './config';
