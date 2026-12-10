// Words for the voice list (DESIGN 8.1). One short, true sentence per voice, shown only while
// the voice is new; the engine's longer flavour text lives in its config for other places.

import type { VoiceId } from '../../game';

export const FLAVOR: Record<VoiceId, string> = {
  fork: 'John Shore, a trumpeter, invented it in 1711.',
  glass: 'Franklin built an instrument from glasses in 1761.',
  string: 'Halve the string and it sounds an octave higher.',
  bowl: 'Two partials, slightly apart, beat against each other.',
  pipe: 'A 32-foot pipe sounds 16 Hz, more felt than heard.',
  bell: 'Its hum sounds an octave below its strike.',
  choir: 'Many voices, never quite in tune, sound like one.',
  nave: 'A long nave keeps a note alive for seconds.',
  whale: 'Blue whales call at 10 to 40 Hz, heard hundreds of kilometres away.',
  storm: 'Thunder carries infrasound below hearing.',
  earth: 'The planet rings at a few millihertz, all the time.',
  sun: 'Its surface rises and falls every five minutes.',
  pulsar: 'Some spin 700 times a second, each turn a tick.',
  perseus: 'A B-flat 57 octaves below middle C.',
  first: 'The sound of the young universe, still in the sky.',
};

/** The silhouette's name slot: the real frequency, never the name (DESIGN 5.7). */
export const TEASER: Record<VoiceId, string> = {
  fork: 'A sound near 440 Hz',
  glass: 'A sound near 900 Hz',
  string: 'A sound near 196 Hz',
  bowl: 'A sound near 220 Hz',
  pipe: 'A sound near 32 Hz',
  bell: 'A sound near 110 Hz',
  choir: 'Many sounds near 220 Hz',
  nave: 'A sound that stays in the room',
  whale: 'A sound near 20 Hz',
  storm: 'A sound below hearing',
  earth: 'A sound near 5 mHz',
  sun: 'A sound near 3 mHz',
  pulsar: 'A tick, many times a second',
  perseus: 'A sound near 10⁻¹⁵ Hz',
  first: 'The oldest sound there is',
};

/** One row per movement not yet reached (DESIGN 5.7, locked movement). */
export const MOVEMENTS: Record<2 | 3, { title: string; line: string }> = {
  2: { title: 'The Earth', line: 'Five voices, from 40 Hz to a few millihertz.' },
  3: { title: 'The sky', line: 'Four voices, from the Sun to the first sound.' },
};

/** The singular, lower-case name used in sentences: "Buy 1 wine glass". */
export function lowerName(name: string): string {
  if (/^The /.test(name) || /B-flat/.test(name)) return name.replace(/^The /, 'the ');
  return name.charAt(0).toLowerCase() + name.slice(1);
}
