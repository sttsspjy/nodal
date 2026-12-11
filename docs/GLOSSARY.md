# Nodal: player words (redesign 2026-12-11)

What the player reads. Code keeps the engine's internal names (voices, overtones, modes,
movements); `src/ui/copy.ts` maps them to these words. Test for every label: would a
12-year-old know what it means and what pressing it does?

## Core

| Engine / yesterday | Player sees |
| --- | --- |
| Resonance (currency) | **Notes** (yellow note icon) |
| "+775M per second" | "+775M / sec" |
| Overtones (prestige currency) | **Gems** (purple gem icon) |
| Let it ring out (prestige) | **Start over with a bonus** (button: "Start over") |
| Bow the plate, "Hold on the plate to bow it" | **Hold to play** (Space works too) |
| Bow arm 30 / 45 / 60 % | **Auto-play** 30% / 45% / 60% |
| Voices, "6 of 15 voices heard" | **Instruments** (the Shop tab) |
| Mode, "Find mode (1, 2)", figure | **New pattern** ("All notes ×2") |
| Figure book | **Patterns** tab ("12 of 48 found") |
| Milestone ×2 at 25 owned | "25 owned: ×2" chip, toast "Tuning fork ×2!" |
| Movement I / II / III | **Stage 1: Workshop**, **Stage 2: Earth**, **Stage 3: Space** |
| Rest, "Movement II. The Earth, adagio" | **Go to Stage 2: Earth** |
| Descend, "octaves below middle C" | **Go deeper**, **Depth 16** |
| Sound the first note | **Play the final chord** |
| Free play / coda | Free play |
| ff, mf, pp (share of the hum), Hz, ratios 3/2, "60:72:75:80" | removed |
| Flavour text (1711, Franklin, Sabine, Chandra…) | removed |

## Instruments

| Engine | Player sees |
| --- | --- |
| Tuning fork | Tuning fork |
| Wine glass | Wine glass |
| Monochord | Harp |
| Singing bowl | Singing bowl |
| Organ pipe | Organ |
| Bronze bell | Big bell |
| Choir | Choir |
| Cathedral nave | Cathedral |
| Whale song | Whale |
| Thunderhead | Thunderstorm |
| The Earth's hum | Earth |
| The Sun | Sun |
| Pulsar | Pulsar |
| Perseus B-flat | Black hole |
| The first sound | Big Bang |

## Stage 2: mics

| Engine | Player sees |
| --- | --- |
| Listening station | **Mic** ("Drag mics onto the bright spots") |
| Station quality, "hears nearly everything" | Great spot / Good spot / Weak spot / Dead spot |
| Phenomenon | Sound to record |
| Evensong | Choir singing |
| Impulse response | Church echo |
| Whale song | Whale song |
| Infrasound | Storm rumble |
| The hum | Earth hum |
| Recordings | Recordings |

## Chords

Notes are shown as the nearest piano key over C (G, E, B♭…), each with its own colour.

| Engine | Player sees |
| --- | --- |
| Tuning (panel) | **Chords** tab |
| Consonance multiplier | Harmony bonus |
| Octave | Octave |
| Perfect fifth | Power chord |
| Perfect fourth | Fourth |
| Open fifth | Open chord |
| Suspended fourth | Sus chord |
| Major triad | Major chord |
| Minor triad | Minor chord |
| Major sixth chord | Sixth chord |
| Harmonic seventh | Barbershop chord |
| Septimal minor triad | Blue minor |
| Septimal diminished | Spooky chord |
| Major seventh | Major 7th |
| Minor seventh | Minor 7th |
| Stacked fourths | Stacked fourths |
| Pentatonic | Five-note scale |
| Harmonic ninth | 9th chord |
| Neutral triad | In-between chord |
| Otonal hexad | Big bright chord |
| Tridecimal sixth | Odd sixth chord |
| The harmonic series | Full harmony |

## Upgrades (engine: the harmonic tree, bought with gems)

| Engine | Player sees | What it says |
| --- | --- | --- |
| Second harmonic | Double up | Everything makes 2× more notes. |
| Bow arm | Auto-play | Plays the plate for you at 30% power. |
| Third harmonic | Stronger patterns | Notes ×1.5, and each new pattern gives ×2.25. |
| Workshop hands | Auto-buy: Workshop | Buys Workshop instruments for you. |
| Rosin | Longer ring | The plate keeps ringing 60% longer. |
| Fourth harmonic | Triple up | Everything makes 3× more notes. |
| Sympathetic strings | Away bonus | Earn the full amount while you are away. |
| Mode finder | Auto-buy: Patterns | Buys the next pattern as soon as you can. |
| Fifth harmonic | New notes: E and A | 4 new notes for chords. |
| Koenig's workshop | Workshop ×5 | Workshop instruments make 5× more. |
| Tuning hand | Auto-tune | Picks the best chord for you, all the time. |
| Sixth harmonic | Patterns ×2.5 | Each new pattern gives ×2.5. |
| Steadier arm | Auto-play 45% | |
| Rich overtones | More gems | 50% more gems when you start over. |
| Seventh harmonic | New notes: B♭ and more | |
| Seismic array | Smart mics | Mics move to the best spots on their own. |
| Eighth harmonic | Bigger chords | Chords give 50% more. |
| Field crew | Auto-buy: Earth | |
| Another station | Extra mic | |
| Ninth harmonic | New notes: D and more | |
| Sound archive | Better recordings | |
| Tenth harmonic | Bigger milestones | Milestones give ×2.5 instead of ×2. |
| Concert arm | Auto-play 60% | |
| The listening Earth | Earth ×5 | |
| Eleventh harmonic | New notes: in-betweens | |
| Observatory | Auto-buy: Space | |
| Twelfth harmonic | Stronger playing | Holding adds 50% more. |
| Long sustain | Longest ring | |
| Thirteenth harmonic | New notes: 3 more | |
| Helioseismology | Space ×5 | |
| Fourteenth harmonic | Deeper dives | Each level of depth counts for more. |
| Fifteenth harmonic | New notes: the last 3 | |
| Sixteenth harmonic | Quadruple up | Everything makes 4× more notes. |

## Numbers

- Big number: 12,345 below a million, then 478.6M, 12.35B, 1.235T, 100.0Qa.
- Everywhere else: 9, 0.6, 340, 7.56K, 1.6M, 100Qa, then the usual idle-game names:
  Sx, Sp, Oc, No, Dc, Ud, Dd, Td, Qad, Qid, Sxd, Spd, Ocd, Nod, Vg (only past 10^65: 1.23e66).
- Where there is room (the score, the rate under it, the away card) the name is spelled out past a
  trillion: "1.426 quintillion", "+5.91 septendecillion / sec".
- Times: 45s, 3m 12s, 2h 5m.
- Multipliers: ×2, ×1.25, ×12.3K.
