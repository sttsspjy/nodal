import type { Figure, PlateShape } from './field';
import type { PlateColor, PlatePalette } from './palette';

export type { Figure, PlateShape, PlateColor, PlatePalette };

export interface ThumbnailOptions {
  /** Line colour. Default: the palette's sand colour. */
  color?: PlateColor;
  /** Line width in CSS px. Default: max(1, sizePx / 90). */
  lineWidth?: number;
  /** Opacity of the plate outline (square edge, rim, limb). 0 hides it. Default 0.32. */
  outline?: number;
  /** Device pixel ratio of the bitmap. Default: window.devicePixelRatio (max 3). */
  dpr?: number;
  /** Inner padding in CSS px. Default: 1.5 × lineWidth. */
  padding?: number;
  /** Marching-squares resolution (cells per side). Default: scales with size, 64..256. */
  resolution?: number;
}

export interface PlateLayout {
  /** Plate size as a fraction of min(canvas width, height). Default 0.86. */
  fit?: number;
  /** Plate centre as fractions of the canvas (0..1, y down). Default [0.5, 0.5]. */
  center?: readonly [number, number];
}

export interface PlateOptions extends PlateLayout {
  /**
   * Grain count, or 'auto' (default): starts at 131 072 on desktop, 65 536 on small
   * touch screens, steps down when frames run long and up when the GPU has room.
   * Explicit numbers are rounded to a multiple of 4096 and clamped to [16 384, maxGrains].
   */
  grains?: number | 'auto';
  /** Capacity of the grain buffers. Default 262 144. */
  maxGrains?: number;
  /** Palette overrides on top of the default (workshop) palette. */
  palette?: Partial<PlatePalette>;
  /** Initial figure. Default square (1, 2). */
  figure?: Figure;
  /** Start with the sand already drawn into the initial figure (default true). false = scattered sand that forms when the plate is driven. */
  settled?: boolean;
  /** Initial drive level 0..1. Default 0. */
  drive?: number;
  /** Cap on device pixel ratio. Default 2. */
  maxDpr?: number;
  /** Honour reduced motion. Default: the prefers-reduced-motion media query. */
  reducedMotion?: boolean;
  /** Show the centre clamp (bolt) on square and circular plates. Default true. */
  clamp?: boolean;
  /** Attach a ResizeObserver and a DPR listener to the canvas. Default true. */
  autoResize?: boolean;
  /** Stop rendering while the tab is hidden. Default true. */
  pauseWhenHidden?: boolean;
  /** Sphere orientation: pole tilt toward the viewer and roll, radians. */
  sphereTilt?: number;
  sphereRoll?: number;
  /** Sphere rotation speed, rad/s. Default 2π / 100 (one turn in 100 s). 0 in reduced motion. */
  sphereSpin?: number;
  /** Called after the GL context is lost / restored (the plate rebuilds itself). */
  onContextLost?: () => void;
  onContextRestored?: () => void;
  /** Called when the adaptive grain count changes. */
  onQualityChange?: (grains: number) => void;
}

export interface PlateStats {
  /** Frames per second over the last ~second. */
  fps: number;
  /** Mean interval between frames, ms. */
  frameMs: number;
  /** GPU time of the last measured frame, ms (null when timer queries are unavailable). */
  gpuMs: number | null;
  /** CPU time spent in the plate's frame callback, ms. */
  cpuMs: number;
  grains: number;
  /** Effective device pixel ratio. */
  dpr: number;
  /** Plate size in device pixels. */
  platePx: number;
  /** False on devices without float render targets (fallback path). */
  floatPipeline: boolean;
}

export interface SetFigureOptions {
  /**
   * Transition length in ms. Default 2200 (a shape change takes at least 1600).
   * Under reduced motion this is ignored: the sand fades out and back in (0.7 s) instead of migrating.
   */
  ms?: number;
}

export interface Plate {
  /** Morph to a figure: the field crossfades and the sand migrates. Interruptible. */
  setFigure(f: Figure, opts?: SetFigureOptions): void;
  /** Continuous vibration (the idle hum), 0..1. Smoothed over ~0.35 s. */
  setDrive(level: number): void;
  /**
   * Bow the plate: 0..1 intensity (0 releases; the plate rings down over ~0.4 s).
   * (x, y) in plate coords (see clientToPlate) is projected to the nearest rim point,
   * where the bow touches. Omitted: keep the previous contact point.
   */
  bow(level: number, x?: number, y?: number): void;
  /** Strike: grains jump. strength ~0..1.5. (x, y) in plate coords; omitted = a global kick. */
  kick(strength: number, x?: number, y?: number): void;
  /** Replace palette colours (partial). ms > 0 crossfades. */
  setPalette(p: Partial<PlatePalette>, opts?: { ms?: number }): void;
  setReducedMotion(on: boolean): void;
  /** Opacity of the bare metal, 0..1 (0 = only the sand shows; the centre clamp hides). */
  setMetal(alpha: number): void;
  /**
   * How the plate sits in the world, each 0..1. globe: a flat pattern is laid on a globe (its
   * lines curve, thin and quiet, fading at the limb; see globe.ts). sun: a sphere is drawn as a
   * star (emissive, limb-darkened, the sand as faint bright filaments, no shadow).
   */
  setSurface(s: { globe?: number; sun?: number }): void;
  /** Grain count or 'auto'. */
  setGrains(n: number | 'auto'): void;
  /** Move or resize the plate inside the canvas. Cheap; may be called every frame. */
  setLayout(l: PlateLayout): void;
  /** Re-read the canvas size and DPR. Called automatically when autoResize is on. */
  resize(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
  /** Ideal nodal-line drawing for the figure book (transparent background). */
  renderThumbnail(f: Figure, sizePx: number, opts?: ThumbnailOptions): HTMLCanvasElement;
  /** Client (CSS px, e.g. PointerEvent.clientX/Y) → plate coords; inside = on the plate. */
  clientToPlate(clientX: number, clientY: number): { x: number; y: number; inside: boolean };
  /** Plate coords → client CSS px. */
  plateToClient(x: number, y: number): { x: number; y: number };
  /** The plate's square in client CSS px (for laying UI around it). */
  plateRect(): { left: number; top: number; size: number };
  /** Rebuild the sand straight into the current figure (no animation). */
  settle(): void;
  /** Pour fresh sand evenly over the plate; it draws the figure as soon as the plate is driven. */
  scatter(): void;
  readonly figure: Figure;
  readonly stats: PlateStats;
  readonly canvas: HTMLCanvasElement;
}

export type PlateErrorReason = 'no-webgl2' | 'shader' | 'context-lost';

/** Thrown by createPlate when the plate cannot run. The UI should show a still fallback. */
export class PlateUnavailableError extends Error {
  readonly reason: PlateErrorReason;
  constructor(reason: PlateErrorReason, message: string) {
    super(message);
    this.name = 'PlateUnavailableError';
    this.reason = reason;
  }
}
