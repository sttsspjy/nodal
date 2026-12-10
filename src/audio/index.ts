// Public entry of the Nodal audio engine. See docs/AUDIO_API.md.
export { createAudio, HOME_ROOT, B_FLAT_HZ, DEFAULT_RATE } from './engine';
export { VOICE_IDS, CUE_KINDS } from './types';
export type {
  AudioEngine, AudioEngineOptions, AudioStats, AudioDebug, CueKind, VoiceId, VoiceSetting,
} from './types';
