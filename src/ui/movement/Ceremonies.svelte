<script lang="ts">
  // The orchestrated moments (DESIGN 6.3, 13.4-13.6): letting it ring out, the Rest between
  // movements, a descent, and the first sound. Mounted by the shell at the app root, above
  // everything; it plays whatever `game.ui.ceremony` names and always ends with endCeremony().
  //
  // Division of labour with the shell: the shell makes the score inert, keeps the Depth tab in
  // view during a descent and shades the room from `roomDim`. This layer does the rest.
  //
  // How it draws: one fixed layer over the window. A veil in the room's colour (darkened with the
  // room) dims everything except holes: always the plate; during a descent also the Depth tab's
  // sounding line and readout, the subject. The score steps back to ink-3 (a ring-out, a descent)
  // or out altogether (a Rest, the finale) without the shell having to know. The words of the
  // moment are set on top: the overtones gained in the readout's place, a movement's title card,
  // the finale's chord and lines. The light changes here too, on the ceremony's own clock
  // (`setLook` + the plate palette at 5.0 s of a Rest, from 20 s of the finale).
  //
  // The bridges stand back during every ceremony but the finale; there they keep running, so the
  // finale re-asserts its chord and drive after them every frame. Nothing here needs a plate or
  // an audio engine to finish: with neither, the words still play and the ceremony still ends.
  import { onMount, tick, untrack } from 'svelte';
  import * as G from '../../game';
  import { game, type Ceremony, type CeremonyKind } from '../game.svelte';
  import { onFrame, frameRates } from '../loop';
  import { setLook, type Look } from '../motion/look';
  import { setPlateLook } from '../bridge/plate';
  import { SpringValue } from '../motion/spring';
  import { count } from '../format';
  import { descentShow } from './shared.svelte';
  import { PASSING, octavesLabel } from './copy';
  import {
    Timeline, highestFirst, ringingOut, idleDrive, clamp01, smooth, plateBox, columnBox, readoutBox,
    MOVEMENT_CARD, FINALE_COPY, type Box, type Voice,
  } from './ceremony';

  // ---- What was sounding just before the ceremony (the engine has reset the run by the time the
  // ceremony starts, so this is sampled continuously while none is playing). ----------------------
  let snapChord: Voice[] = [];
  let snapTotal = 0;
  let lastPrestige: { overtones: number; at: number } | null = null;
  let lastDescended: { from: number; to: number; at: number } | null = null;

  // ---- The layer (template state). -----------------------------------------------------------------
  let kind = $state<CeremonyKind | null>(null);
  let leaving = $state(false);
  let label = $state('');
  let reduced = $state(false);
  let phone = $state(false);
  let vw = $state(1440);
  let vh = $state(900);
  let plateAt = $state<Box | null>(null);
  let col = $state<Box>({ x: 0, y: 0, w: 0, h: 0 });
  let canSkip = $state(false);
  let veilA = $state(0);
  let veilMs = $state(400);
  let holes = $state<{ x: number; y: number; w: number; h: number; r: number }[]>([]);
  /** Phone: the tab bar's strip, which the ceremony takes over (the Skip sits there). */
  let band = $state<Box | null>(null);
  /** The veil darkens with the room, so the room's dimming reads through it. */
  const veilFill = $derived(`color-mix(in srgb, var(--room), #000 ${(Math.max(0, -game.ui.roomDim) * 100).toFixed(1)}%)`);

  type Gain = { box: Box; font: number; dock: boolean; on: boolean; html: string };
  let gain = $state<Gain | null>(null);
  let card = $state<{ numeral: string; title: string; tempo: string; line: string } | null>(null);
  let cardStep = $state(0);
  let fin = $state({ entered: -1, title: false, p1: false, p2: false, button: false });

  let root: HTMLDivElement | undefined = $state();
  let keepBtn: HTMLButtonElement | undefined = $state();

  // ---- The run (not reactive). ---------------------------------------------------------------------
  let current: { kind: CeremonyKind; startedAt: number } | null = null;
  let tl: Timeline | null = null;
  let finish: (() => void) | null = null;
  let offFrame: (() => void) | null = null;
  let ended = false;
  let prevFocus: Element | null = null;
  let plateHit = false;
  let rollSpring: SpringValue | null = null;
  let hidden: Animation[] = [];
  let timers: number[] = [];
  let measureTick = 0;
  let holeKind: 'plate' | 'descend' = 'plate';
  /** 0 = the workshop's square plate, 1 = a disc or sphere; a Rest morphs between them. */
  let holeRound = 1;

  const plate = () => game.plate;
  const audio = () => game.audio;

  function later(ms: number, fn: () => void) {
    timers.push(window.setTimeout(fn, ms));
  }

  // ---------------------------------------------------------------------------------------------
  // Begin, end, leave

  $effect(() => {
    const c = game.ui.ceremony;
    const at = c?.startedAt;
    untrack(() => {
      if (c && at !== current?.startedAt) begin(c);
      // ended by someone else (the safety timer); our own endGame() lets the coda play out
      else if (!c && current && !leaving && !ended) external();
    });
  });

  function begin(c: Ceremony) {
    if (current) abort();
    current = { kind: c.kind, startedAt: c.startedAt };
    ended = false;
    leaving = false;
    canSkip = false;
    reduced = game.ui.reducedMotion;
    phone = game.ui.phone || window.innerWidth <= 640;
    gain = null;
    card = null;
    cardStep = 0;
    fin = { entered: -1, title: false, p1: false, p2: false, button: false };
    plateHit = false;
    holeKind = 'plate';
    // The plate that is on screen now: during a Rest the engine has already moved on, so the
    // workshop's square is still showing when the Earth begins.
    holeRound = c.kind === 'rest' ? (game.s.movement === 2 ? 0 : 1) : game.s.movement === 1 ? 0 : 1;
    prevFocus = document.activeElement;
    kind = c.kind;
    tl = new Timeline(c.startedAt);
    const data = (c.data ?? {}) as Record<string, unknown>;
    if (c.kind === 'ringOut') ringOut(data);
    else if (c.kind === 'rest') rest();
    else if (c.kind === 'descend') descend(data);
    else finale();
    tl.every(() => {
      if (++measureTick % 20 === 0) measure();
    });
    tl.start();
    measure();
    void tick().then(() => {
      measure();
      root?.focus({ preventScroll: true });
    });
  }

  /** End the game's side of the ceremony once (the bridges then resync plate and audio). */
  function endGame() {
    if (ended) return;
    ended = true;
    const c = game.ui.ceremony;
    if (c && c.startedAt === current?.startedAt) game.endCeremony();
  }

  /** Lift the words, then remove the layer. */
  function leave(ms: number) {
    if (leaving || !current) return;
    leaving = true;
    canSkip = false;
    tl?.stop();
    offFrame?.();
    offFrame = null;
    veilMs = ms;
    veilA = 0;
    if (gain) gain = { ...gain, on: false };
    showReadout(Math.min(ms, 600));
    if (cardStep > 0) cardStep = 3;
    fin = { ...fin, title: false, p1: false, p2: false, button: false, entered: kind === 'finale' ? -1 : fin.entered };
    descentShow.active = false;
    game.ui.captionOverride = null;
    game.ui.roomDim = 0;
    const token = current;
    later(ms + 60, () => {
      if (current === token) cleanup();
    });
  }

  function cleanup() {
    tl?.stop();
    tl = null;
    rollSpring?.stop();
    rollSpring = null;
    for (const t of timers) clearTimeout(t);
    timers = [];
    for (const a of hidden) a.cancel();
    hidden = [];
    current = null;
    finish = null;
    kind = null;
    leaving = false;
    gain = null;
    card = null;
    holes = [];
    band = null;
    veilA = 0;
    const back = prevFocus as HTMLElement | null;
    prevFocus = null;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (lost && back && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }

  /** Jump to the end: the essentials of what was still to come, then lift. */
  function skip() {
    if (!canSkip || leaving || !tl) return;
    tl.clearCues();
    try {
      finish?.();
    } catch (e) {
      console.error(e);
    }
    endGame();
    leave(reduced ? 300 : 500);
  }

  /** The game ended the ceremony (the safety timer, or the shell). */
  function external() {
    try {
      finish?.();
    } catch (e) {
      console.error(e);
    }
    ended = true;
    leave(reduced ? 300 : 700);
  }

  /** A new ceremony while one plays: the old one jumps to its end at once. */
  function abort() {
    try {
      finish?.();
    } catch (e) {
      console.error(e);
    }
    tl?.stop();
    offFrame?.();
    offFrame = null;
    descentShow.active = false;
    game.ui.captionOverride = null;
    game.ui.roomDim = 0;
    cleanup();
  }

  // ---------------------------------------------------------------------------------------------
  // Shared pieces

  function veilTo(a: number, ms: number) {
    veilMs = ms;
    // two frames: the layer must be painted at 0 before the transition can run
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!leaving) veilA = a;
      }),
    );
  }

  function holeFor(el: Element | null, padX: number, padY: number, r: number) {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    if (b.width < 2 || b.height < 2 || b.bottom < 0 || b.top > vh) return null;
    return { x: b.left - padX, y: b.top - padY, w: b.width + 2 * padX, h: b.height + 2 * padY, r };
  }

  function measure() {
    if (!kind) return;
    vw = window.innerWidth;
    vh = window.innerHeight;
    const pb = plateBox(game.plate);
    plateAt = pb;
    col = columnBox(pb, phone);
    const hs: { x: number; y: number; w: number; h: number; r: number }[] = [];
    if (pb) {
      const pad = pb.w < 120 ? 3 : 6;
      const w = pb.w + 2 * pad;
      // square (the machined corner) → disc, through the superellipse the plate itself morphs by
      hs.push({ x: pb.x - pad, y: pb.y - pad, w, h: pb.h + 2 * pad, r: 3 + pad + (w / 2 - 3 - pad) * holeRound });
    }
    if (holeKind === 'descend') {
      // the subject: the Depth tab's depth and sounding line, the readout, and the caption
      // while it names a landmark
      for (const el of document.querySelectorAll('[data-cer-hole]')) {
        const h = holeFor(el, 14, 8, 12);
        if (h) hs.push(h);
      }
      const ro = holeFor(document.querySelector('[data-anchor="readout"]'), 14, 8, 12);
      if (ro) hs.push(ro);
      if (game.ui.captionOverride) {
        const cap = holeFor(document.querySelector('.stage .caption .cap-override'), 12, 8, 12);
        if (cap) hs.push(cap);
      }
    }
    holes = hs;
    const tb = phone ? document.querySelector('.tabbar')?.getBoundingClientRect() : null;
    band = tb && tb.height > 0 && tb.top < vh ? { x: tb.left, y: tb.top, w: tb.width, h: tb.height } : null;
  }

  /** The movement's light changes: tokens and plate palette together (DESIGN 2.3, 13.5, 13.6). */
  function changeLight(look: Look, ms: number) {
    if (reduced || ms <= 0) {
      // Reduced motion: the light changes inside a 400 ms dip of the whole page.
      document.querySelector<HTMLElement>('.app')?.animate([{ opacity: 1 }, { opacity: 0.15, offset: 0.5 }, { opacity: 1 }], {
        duration: 400,
        easing: 'ease-in-out',
      });
      later(200, () => {
        setLook(look, 0);
        setPlateLook(look, 0);
      });
      return;
    }
    setLook(look, ms);
    setPlateLook(look, ms);
  }

  /** The readout (or, on a phone with the plate docked, the dock's readout) steps aside. */
  function hideReadout(dock: boolean) {
    const sel = dock ? '.dockbar > *' : '[data-anchor="readout"] > *';
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      hidden.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 0 : 240, fill: 'forwards' }));
    }
  }
  function showReadout(ms: number) {
    const list = hidden;
    hidden = [];
    for (const a of list) {
      const el = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null;
      a.cancel();
      if (el && ms > 0 && !reduced) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'linear' });
    }
  }

  /** "+14 overtones" in bronze, in the readout's place, rolling up with the number spring. */
  function showGain(n: number) {
    const rb = readoutBox();
    const box = rb?.box ?? { x: phone ? 16 : col.x, y: phone ? 18 : 120, w: 320, h: 80 };
    const font = rb?.font ?? (phone ? 42 : 72);
    const dock = rb?.dock ?? false;
    hideReadout(dock);
    gain = { box, font, dock, on: false, html: '+' + count(reduced ? n : 0) };
    requestAnimationFrame(() => {
      if (gain) gain = { ...gain, on: true };
    });
    if (reduced || n <= 0) return;
    rollSpring?.stop();
    rollSpring = new SpringValue(0, 'number', (v) => {
      if (gain) gain = { ...gain, html: '+' + count(Math.round(v)) };
    }, 0.5);
    rollSpring.always = true;
    later(200, () => rollSpring?.to(n));
  }

  function overtonesFrom(data: Record<string, unknown>): number {
    const d = Number(data.overtones ?? data.gain);
    if (Number.isFinite(d) && d >= 0) return Math.floor(d);
    if (lastPrestige && performance.now() - lastPrestige.at < 3000) return lastPrestige.overtones;
    return 0;
  }

  function scrollHome() {
    if (!phone || window.scrollY < 4) return;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  // ---------------------------------------------------------------------------------------------
  // 1. Let it ring out (DESIGN 6.3.3): about 10 s, skippable after 1.2 s.

  function ringOut(data: Record<string, unknown>) {
    const n = overtonesFrom(data);
    const ordered = highestFirst(snapChord);
    const d0 = idleDrive(snapTotal);
    label = 'Letting it ring out';
    game.announce('Letting it ring out.');
    veilTo(0.58, reduced ? 200 : 400);
    // On a phone the plate comes back to full size: its sweep is half the moment.
    scrollHome();
    let swept = false;
    let silent = false;
    let told = false;
    const sweep = () => {
      if (swept) return;
      swept = true;
      plate()?.setFigure(G.currentFigure(game.s), { ms: 2400 });
      plate()?.kick(0.2);
      plate()?.setDrive(idleDrive(frameRates().total));
      game.ui.roomDim = 0;
    };
    const tell = () => {
      if (told) return;
      told = true;
      game.announce(`Rang out. ${n.toLocaleString('en-US')} overtone${n === 1 ? '' : 's'}.`);
    };
    tl!.every((t) => {
      // Highest voices first, the hum last. The sand stays in its figure: nothing moves it.
      if (t < 6.2) audio()?.setVoices(ringingOut(ordered, t, 0, 3, 0.8));
      else if (!silent) {
        silent = true;
        audio()?.setVoices([]);
      }
      if (!swept) plate()?.setDrive(d0 * Math.exp(-t / 1.8));
    });
    tl!.at(1.2, () => (canSkip = true));
    tl!.at(3.0, () => (game.ui.roomDim = -0.12));
    // 6.0-7.2: a real rest. Nothing moves.
    tl!.at(7.2, () => {
      showGain(n);
      tell();
    });
    tl!.at(8.0, sweep);
    tl!.at(9.6, endGame);
    tl!.at(10.0, () => leave(reduced ? 400 : 900));
    finish = () => {
      audio()?.setVoices([]);
      sweep();
      tell();
    };
  }

  // ---------------------------------------------------------------------------------------------
  // 2. The Rest between movements (DESIGN 13.5): about 14 s.

  function rest() {
    const mv = (game.s.movement === 3 ? 3 : 2) as 2 | 3;
    const def = MOVEMENT_CARD[mv];
    const ordered = highestFirst(snapChord);
    const d0 = idleDrive(snapTotal);
    label = mv === 2 ? 'The workshop rests' : 'The Earth rests';
    game.announce(def.rested);
    // The whole column fades out, not to ink-3: the movement is over.
    veilTo(1, reduced ? 400 : 600);
    scrollHome();
    let morphed = false;
    let morphAt = 0;
    let silent = false;
    const morph = (ms: number) => {
      if (morphed) return;
      morphed = true;
      morphAt = tl?.t ?? 5;
      plate()?.setFigure(G.currentFigure(game.s), { ms: 2400 });
      plate()?.setDrive(0.3);
      changeLight(def.look, ms);
      if (reduced || ms <= 0) {
        holeRound = 1;
        measure();
      }
    };
    tl!.every((t) => {
      if (t < 4.2) audio()?.setVoices(ringingOut(ordered, t, 0, 2.2, 0.7));
      else if (!silent) {
        silent = true;
        audio()?.setVoices([]);
      }
      if (!morphed) plate()?.setDrive(d0 * Math.exp(-t / 1.8));
      else if (holeRound < 1) {
        // the hole in the veil rounds with the plate: square → superellipse → disc
        holeRound = smooth((t - morphAt) / 2.4);
        measure();
      }
    });
    tl!.at(5.0, () => morph(2400));
    tl!.at(7.4, () => {
      card = def;
      cardStep = 1;
      audio()?.cue('unlock');
    });
    tl!.at(8.4, () => (cardStep = 2));
    // The skip appears only once the card has been read: this is the movement's opening.
    tl!.at(10.0, () => (canSkip = true));
    tl!.at(11.4, () => (cardStep = 3));
    tl!.at(12.4, () => {
      endGame();
      leave(reduced ? 400 : 1600);
    });
    finish = () => {
      audio()?.setVoices([]);
      morph(reduced ? 0 : 900);
    };
  }

  // ---------------------------------------------------------------------------------------------
  // 3. A descent (DESIGN 13.4): about 6-10 s, skippable after 1.2 s.

  function descend(data: Record<string, unknown>) {
    const n = overtonesFrom(data);
    let from = Number(data.from);
    let to = Number(data.to);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      const ev = lastDescended && performance.now() - lastDescended.at < 3000 ? lastDescended : null;
      const octs = Number(data.octaves);
      to = ev?.to ?? game.s.depth;
      from = ev?.from ?? (Number.isFinite(octs) ? to - octs : to);
    }
    from = Math.max(0, Math.floor(from));
    to = Math.max(from, Math.floor(to));
    const oct = to - from;
    const glide = Math.min(6, Math.max(0.9, 0.9 * oct));
    const step = oct > 0 ? glide / oct : glide;
    const glideEnd = 1.2 + glide;
    const d0 = idleDrive(snapTotal);

    label = `Descending ${oct} ${octavesLabel(oct)}`;
    game.announce(`Descending ${oct} ${octavesLabel(oct)}.`);
    descentShow.from = from;
    descentShow.to = to;
    descentShow.depth = from;
    descentShow.active = true;
    // The score fades to ink-3 except the subject (the shell switches to the Depth tab first).
    holeKind = 'descend';
    veilTo(0.58, reduced ? 200 : 400);
    later(140, measure);
    later(420, measure);
    // The voices ring out fast; then the floor of the sound drops an octave at a time.
    audio()?.setVoices([]);

    for (let k = 1; k <= oct; k++) {
      tl!.at(1.2 + (k - 1) * step, () => {
        audio()?.setFundamental(110 / Math.pow(2, from + k), step * 1000);
        game.ui.roomDim = -Math.min(0.15, 0.03 * k);
        if (!reduced) plate()?.kick(0.06);
      });
    }
    let landed = false;
    let swept = false;
    const passed = new Set<number>();
    let settle: SpringValue | null = null;
    const sweep = () => {
      if (swept) return;
      swept = true;
      plate()?.setFigure(G.currentFigure(game.s), { ms: 2400 });
      plate()?.setDrive(idleDrive(frameRates().total));
      game.ui.roomDim = 0;
    };
    tl!.every((t) => {
      if (!swept) plate()?.setDrive(d0 * Math.exp(-t / 0.6));
      const pos = from + oct * clamp01((t - 1.2) / glide);
      // Linear in octaves; reduced motion counts in whole octaves, one per step.
      if (!landed) descentShow.depth = reduced ? Math.floor(pos + 1e-6) : pos;
      for (const L of [16, 38, 57]) {
        if (from < L && L <= to && pos >= L && !passed.has(L)) {
          passed.add(L);
          audio()?.cue('unlock');
          game.ui.captionOverride = { title: PASSING[L], lamp: true };
          game.announce(PASSING[L]);
          later(60, measure);
        }
      }
    });
    tl!.at(1.2, () => (canSkip = true));
    tl!.at(glideEnd, () => {
      landed = true;
      if (reduced) {
        descentShow.depth = to;
        return;
      }
      // A spring only at the end: the dot arrives with the glide's speed and settles.
      settle = new SpringValue(descentShow.depth, 'snap', (v) => (descentShow.depth = v), 1e-3);
      settle.always = true;
      settle.to(to, { velocity: oct / glide });
    });
    // 0.8 s of silence, then the overtones, the sweep, and the voices on the new root.
    tl!.at(glideEnd + 0.8, () => {
      showGain(n);
      sweep();
      endGame();
      game.announce(`Descended to ${to} octaves below middle C. ${n.toLocaleString('en-US')} overtones.`);
    });
    tl!.at(glideEnd + 2.8, () => leave(reduced ? 400 : 900));
    finish = () => {
      settle?.stop();
      if (!landed) audio()?.setFundamental(110 / Math.pow(2, to), 600);
      descentShow.depth = to;
      sweep();
    };
  }

  // ---------------------------------------------------------------------------------------------
  // 4. The first sound (DESIGN 13.6): about 45 s, then as long as the player listens.

  const SERIES = [8, 9, 10, 11, 12, 13, 14, 15, 16];

  function finale() {
    label = FINALE_COPY.title;
    plateHit = true;
    veilTo(1, reduced ? 400 : 1200);
    scrollHome();
    audio()?.cue('finale');
    game.announce('The first sound.');

    const full = G.chordForAudio(game.s) as Voice[];
    const first: Voice = full.find((v) => v.id === 'first') ?? { id: 'first', ratio: 1, level: 0.9 };
    const others = highestFirst(full.filter((v) => v.id !== 'first'));
    // The voice sounding each harmonic of the first sound, if any (k/8 over 1/1).
    const series: (Voice | null)[] = SERIES.map((k) =>
      k === 8 ? first : (full.find((v) => v.id !== 'first' && Math.abs(v.ratio - k / 8) < 1e-6) ?? null),
    );
    let entered = 0;
    let figure: G.Figure | null = null;
    const d0 = idleDrive(snapTotal || frameRates().total);
    let modeSig = `${game.s.movement}:${game.s.mode}`;

    const voicesAt = (t: number): Voice[] => {
      if (t < 4) return [first, ...ringingOut(others, t, 0, 2.2, 0.6)];
      if (t < 20) return series.slice(0, Math.max(1, entered)).filter((v): v is Voice => !!v);
      return full;
    };
    const driveAt = (t: number) =>
      t < 4 ? 0.14 + (d0 - 0.14) * Math.exp(-t / 1.2) : t < 20 ? 0.2 : 0.05 + 0.15 * Math.exp(-(t - 20) / 3);

    // The bridges keep running through the finale, so the chord, the drive and the figure are
    // re-asserted after them every frame (each call is cheap when nothing changed).
    offFrame = onFrame(() => {
      if (!tl) return;
      const t = tl.t;
      audio()?.setVoices(voicesAt(t));
      plate()?.setDrive(driveAt(t));
      const sig = `${game.s.movement}:${game.s.mode}`;
      if (sig !== modeSig) {
        modeSig = sig;
        if (figure) later(0, () => figure && plate()?.setFigure(figure, { ms: 900 }));
      }
    });

    SERIES.forEach((k, i) => {
      tl!.at(4 + 1.8 * i, () => {
        // The sphere climbs one degree per entry: sectoral modes, clean meridians.
        figure = { shape: 'sphere', m: k, n: k };
        plate()?.setFigure(figure, { ms: 1800 });
        entered = i + 1;
        fin = { ...fin, entered: i };
      });
    });
    // 20-28 s: starlight warms to 3000 K, the colour of the lamp the game began with.
    let warmed = false;
    const warm = (ms: number) => {
      if (warmed) return;
      warmed = true;
      changeLight('finale', ms);
    };
    tl!.at(20, () => warm(8000));
    tl!.at(28, () => (fin = { ...fin, title: true }));
    tl!.at(32, () => (fin = { ...fin, p1: true }));
    tl!.at(36, () => (fin = { ...fin, p2: true }));
    tl!.at(40, () => {
      fin = { ...fin, button: true };
      void tick().then(() => keepBtn?.focus({ preventScroll: true }));
    });
    finish = () => {
      warm(reduced ? 0 : 1200);
      audio()?.setVoices(full);
      if (!figure) plate()?.setFigure({ shape: 'sphere', m: 16, n: 16 }, { ms: 1800 });
      plate()?.setDrive(idleDrive(frameRates().total));
    };
  }

  function keepListening() {
    if (leaving) return;
    tl?.clearCues();
    plate()?.setDrive(idleDrive(frameRates().total));
    endGame();
    game.announce('The music goes on.');
    leave(reduced ? 400 : 1200);
  }

  // ---------------------------------------------------------------------------------------------
  // Input: a tap, Space, Enter or Escape skips once allowed; focus stays in the layer.

  function onPointer(e: PointerEvent) {
    if (kind === 'finale' || leaving) return;
    e.preventDefault();
    skip();
  }

  onMount(() => {
    let n = 0;
    const offSnap = onFrame((f) => {
      if (game.ui.ceremony) return;
      if (n++ % 12 !== 0) return;
      snapChord = G.chordForAudio(game.s) as Voice[];
      snapTotal = f.rates.total;
    });
    snapChord = G.chordForAudio(game.s) as Voice[];
    const offEv = game.on((e) => {
      if (e.type === 'prestige') lastPrestige = { overtones: e.overtones, at: performance.now() };
      if (e.type === 'descended') lastDescended = { from: e.from, to: e.to, at: performance.now() };
    });
    const onKey = (e: KeyboardEvent) => {
      if (!kind || leaving) return;
      const onControl = root && e.target instanceof HTMLElement && root.contains(e.target) && e.target !== root;
      if (onControl && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return;
      if (kind === 'finale') {
        if (e.key === 'Escape' && fin.button) {
          e.preventDefault();
          keepListening();
        }
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) skip();
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      if (!kind || leaving || !root) return;
      if (e.target instanceof Node && !root.contains(e.target)) root.focus({ preventScroll: true });
    };
    const onResize = () => measure();
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, { passive: true });
    return () => {
      offSnap();
      offEv();
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize);
      if (current) abort();
    };
  });

  // ---- Template helpers ----
  const hitPath = $derived.by(() => {
    let d = `M0 0H${vw}V${vh}H0Z`;
    const p = plateAt;
    if (plateHit && p) d += `M${p.x} ${p.y}h${p.w}v${p.h}h${-p.w}Z`;
    return d;
  });
  const centreY = $derived(plateAt ? plateAt.y + plateAt.h / 2 : vh / 2);
  const blockW = $derived(phone ? col.w : Math.min(col.w, 560));
  const blockStyle = $derived(
    phone
      ? `left:${col.x}px;top:${col.y}px;width:${col.w}px;`
      : `left:${col.x}px;top:${centreY}px;width:${blockW}px;transform:translateY(-50%);`,
  );
  /**
   * Where "Skip" sits: in the gutter beside the plate's lower right corner on a desktop; on a
   * phone just under the plate, right-aligned (the caption's right side is empty there).
   */
  const skipStyle = $derived.by(() => {
    const p = plateAt;
    if (phone) {
      // in the tab bar's place, which the ceremony has taken over
      const b = band;
      return b
        ? `left:50%;top:${b.y + 10}px;transform:translateX(-50%);`
        : `left:50%;bottom:calc(10px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);`;
    }
    if (!p) return 'right:40px;bottom:20px;';
    const gap = col.x - (p.x + p.w);
    if (gap >= 48) return `left:${p.x + p.w + gap / 2}px;top:${p.y + p.h - 44}px;transform:translateX(-50%);`;
    return `right:${Math.max(6, vw - (p.x + p.w) - 8)}px;top:${Math.min(vh - 120, p.y + p.h + 2)}px;`;
  });
  // "8 : 9 : … : 16" fills the column at most, serif 40 on a desktop.
  const ratioSize = $derived(Math.max(18, Math.min(phone ? 30 : 40, (blockW - 4) / 15.2)));
</script>

{#if kind}
  <div
    class="cer"
    class:is-leaving={leaving}
    class:is-reduced={reduced}
    class:is-phone={phone}
    bind:this={root}
    role="dialog"
    aria-modal="true"
    aria-label={label}
    tabindex="-1"
  >
    <svg
      class="veil"
      width={vw}
      height={vh}
      viewBox="0 0 {vw} {vh}"
      style:opacity={veilA}
      style:transition-duration="{veilMs}ms"
      aria-hidden="true"
    >
      <defs>
        <!-- The holes' edges are feathered so the veil never draws a line of its own. -->
        <filter id="nd-cer-feather" filterUnits="userSpaceOnUse" x="0" y="0" width={vw} height={vh}>
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <mask id="nd-cer-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={vw} height={vh}>
          <rect width={vw} height={vh} fill="#fff" />
          <g filter="url(#nd-cer-feather)">
            {#each holes as h, i (i)}<rect x={h.x} y={h.y} width={h.w} height={h.h} rx={h.r} fill="#000" />{/each}
          </g>
        </mask>
      </defs>
      <rect class="veil-fill" width={vw} height={vh} mask="url(#nd-cer-mask)" style:fill={veilFill} />
    </svg>

    {#if band}
      <!-- Phone: the tab bar steps aside while the ceremony plays. -->
      <i class="band" style:left="{band.x}px" style:top="{band.y}px" style:width="{band.w}px" style:height="{band.h}px" style:background={veilFill} style:opacity={veilA > 0 ? 1 : 0}></i>
    {/if}

    <!-- Catches the tap that skips; in the finale the plate stays playable through it. -->
    <svg class="hit" width={vw} height={vh} aria-hidden="true">
      <!-- svelte-ignore a11y_no_static_element_interactions (Space, Enter, Escape and the Skip button do the same) -->
      <path d={hitPath} fill-rule="evenodd" onpointerdown={onPointer} />
    </svg>

    {#if gain}
      <div
        class="gain"
        class:is-on={gain.on}
        class:is-dock={gain.dock}
        style:left="{gain.box.x}px"
        style:top="{gain.box.y}px"
        style:width="{gain.box.w}px"
        style:--fs="{gain.font}px"
        aria-hidden="true"
      >
        <p class="gain-n num">{@html gain.html}</p>
        <p class="gain-u">overtones</p>
      </div>
    {/if}

    {#if card}
      <div class="card" class:s1={cardStep >= 1 && cardStep < 3} class:s2={cardStep === 2} style={blockStyle} aria-live="polite">
        <p class="card-num">{card.numeral}</p>
        <p class="card-title">{card.title}</p>
        <p class="card-tempo">{card.tempo}</p>
        <p class="card-line">{card.line}</p>
      </div>
    {/if}

    {#if kind === 'finale'}
      <div class="fin" style={blockStyle}>
        <p class="fin-ratio" style:font-size="{ratioSize}px" aria-label="8 : 9 : 10 : 11 : 12 : 13 : 14 : 15 : 16">
          {#each SERIES as k, i (k)}<span class="fin-k" class:is-in={fin.entered >= i} class:is-lit={fin.entered === i}
              >{#if i > 0}<span class="fin-colon">&#8201;:&#8201;</span>{/if}<span class="fin-n">{k}</span></span
            >{/each}
        </p>
        <div class="fin-words" aria-live="polite">
          <p class="fin-title" class:is-in={fin.title}>{FINALE_COPY.title} <span class="fin-tempo">{FINALE_COPY.tempo}</span></p>
          <p class="fin-p" class:is-in={fin.p1}>{FINALE_COPY.p1}</p>
          <p class="fin-p" class:is-in={fin.p2}>{FINALE_COPY.p2}</p>
        </div>
        <div class="fin-act" class:is-in={fin.button}>
          {#if fin.button}
            <button type="button" class="btn-lamp" bind:this={keepBtn} onclick={keepListening}>Keep listening</button>
          {/if}
        </div>
      </div>
    {/if}

    {#if canSkip}
      <!-- Beside the plate's lower corner, in the gutter, so it never lies over the score's words. -->
      <div class="skip-at" style={skipStyle}>
        <button type="button" class="skip text-btn" onclick={skip}>Skip</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .cer {
    position: fixed;
    inset: 0;
    z-index: var(--z-ceremony);
    pointer-events: none;
    outline: none;
  }
  .veil {
    position: absolute;
    inset: 0;
    transition-property: opacity;
    transition-timing-function: linear;
    will-change: opacity;
  }
  .veil-fill {
    /* the same curve as the shell's room shade, so the dimming reads through the veil */
    transition: fill 1500ms ease-in-out;
  }
  .band {
    position: absolute;
    transition: opacity 400ms linear, background-color 1500ms ease-in-out;
  }
  .hit {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .hit path {
    fill: transparent;
    pointer-events: fill;
  }
  .is-leaving .hit path {
    pointer-events: none;
  }

  /* ---- "+14 overtones" in the readout's place: the same size and line as the number ---- */
  .gain {
    position: absolute;
    opacity: 0;
    transition: opacity 320ms linear;
  }
  .gain.is-on {
    opacity: 1;
  }
  .is-leaving .gain {
    transition-duration: 600ms;
  }
  .gain-n {
    margin-left: -4px;
    font-size: var(--fs);
    font-weight: var(--w-light);
    line-height: var(--lh-tight);
    letter-spacing: var(--track-readout);
    color: var(--c-overtone);
    white-space: nowrap;
  }
  .gain-u {
    margin-top: 12px;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: var(--t-body);
    color: var(--c-text-muted);
  }
  .is-phone .gain {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }
  .is-phone .gain-n {
    margin-left: -2px;
  }
  .is-phone .gain-u {
    margin-top: 0;
    font-size: 14px;
  }
  .gain.is-dock {
    display: block;
  }
  .gain.is-dock .gain-n {
    margin-left: 0;
  }
  .gain.is-dock .gain-u {
    margin-top: 4px;
    font-size: 14px;
  }

  /* ---- The movement's title card, in the column's place ---- */
  .card {
    position: absolute;
  }
  .card > p {
    opacity: 0;
    transition: opacity var(--dur-reveal) linear;
  }
  .card.s1 > p:not(.card-line) {
    opacity: 1;
    transition-duration: 700ms;
  }
  .card.s1 .card-title {
    transition-delay: 120ms;
  }
  .card.s1 .card-tempo {
    transition-delay: 280ms;
  }
  .card.s2 .card-line {
    opacity: 1;
    transition-duration: 900ms;
  }
  .card-num {
    font-size: 15px;
    font-weight: var(--w-medium);
    letter-spacing: var(--track-small);
    color: var(--c-text-muted);
  }
  .card-title {
    margin-top: 10px;
    margin-left: -2px;
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: 3rem;
    line-height: 1.02;
  }
  .card-tempo {
    margin-top: 8px;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: var(--t-title);
    color: var(--c-text-muted);
  }
  .card-line {
    margin-top: 28px;
    max-width: 36ch;
    font-family: var(--font-serif);
    font-size: var(--t-name);
    line-height: var(--lh-serif);
  }
  .is-phone .card-title {
    font-size: 2.25rem;
  }
  .is-phone .card-line {
    margin-top: 18px;
    font-size: 16px;
  }

  /* ---- The first sound ---- */
  .fin {
    position: absolute;
  }
  .fin-ratio {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-variant-numeric: lining-nums;
    line-height: 1.1;
    white-space: nowrap;
  }
  .fin-k {
    opacity: 0;
    transition: opacity 900ms linear;
  }
  .fin-k.is-in {
    opacity: 1;
  }
  .fin-n {
    color: var(--c-text);
    transition: color 1600ms linear;
  }
  .fin-k.is-lit .fin-n {
    color: var(--lamp);
    transition-duration: 200ms;
  }
  .fin-colon {
    color: var(--c-text-muted);
  }
  .fin-words {
    margin-top: 34px;
  }
  .fin-title,
  .fin-p {
    opacity: 0;
    transition: opacity 600ms linear;
  }
  .fin-title.is-in,
  .fin-p.is-in {
    opacity: 1;
  }
  .fin-title {
    font-family: var(--font-serif);
    font-weight: var(--w-serif);
    font-size: var(--t-head);
    line-height: 1.2;
  }
  .fin-tempo {
    margin-left: 8px;
    font-style: italic;
    font-size: var(--t-body);
    color: var(--c-text-muted);
  }
  .fin-p {
    margin-top: 14px;
    max-width: 42ch;
    font-family: var(--font-serif);
    font-size: var(--t-name);
    line-height: var(--lh-serif);
  }
  .fin-act {
    margin-top: 30px;
    min-height: 48px;
    opacity: 0;
    transition: opacity 600ms linear;
  }
  .fin-act.is-in {
    opacity: 1;
  }
  .fin-act button {
    pointer-events: auto;
  }
  .is-phone .fin-words {
    margin-top: 22px;
  }
  .is-phone .fin-title {
    font-size: 21px;
  }
  .is-phone .fin-p {
    margin-top: 10px;
    font-size: 16px;
    line-height: 1.45;
  }
  .is-phone .fin-act {
    margin-top: 20px;
  }
  .is-phone .fin-act button {
    width: 100%;
  }

  /* Reduced motion: words appear without fades (they are content); the sound is unchanged. */
  .is-reduced .card > p,
  .is-reduced .fin-k,
  .is-reduced .fin-n,
  .is-reduced .fin-title,
  .is-reduced .fin-p,
  .is-reduced .fin-act,
  .is-reduced .gain {
    transition: none;
  }

  .skip-at {
    position: absolute;
    animation: nd-skip-in 600ms linear;
  }
  .skip {
    pointer-events: auto;
    min-height: var(--hit);
    padding: 0 8px;
  }
  .is-reduced .skip-at {
    animation: none;
  }
  @keyframes nd-skip-in {
    from {
      opacity: 0;
    }
  }
</style>
