// Public entry point of the plate module. See docs/PLATE_API.md.

import { PlateImpl } from './renderer';
import type { Plate, PlateOptions } from './types';

export type {
  Plate,
  PlateOptions,
  PlateLayout,
  PlateStats,
  SetFigureOptions,
  ThumbnailOptions,
  PlateErrorReason,
} from './types';
export { PlateUnavailableError } from './types';
export type { Figure, PlateShape, NormalizedFigure, SphereView } from './field';
export {
  normalizeFigure,
  figureKey,
  sameFigure,
  nodalSegments,
  FigureField,
  fieldFor,
  besselJ,
  besselZero,
  legendreBar,
  FIGURE_LIMITS,
  DEFAULT_SPHERE_VIEW,
} from './field';
export type { PlatePalette, PlateColor } from './palette';
export { DEFAULT_PALETTE, PLATE_PALETTES, parseColor } from './palette';
export { renderFigureThumbnail } from './thumbnail';

/**
 * Create the plate on a canvas sized by CSS. Throws PlateUnavailableError
 * ('no-webgl2' | 'shader') when it cannot run; show a still image instead.
 */
export function createPlate(canvas: HTMLCanvasElement, opts: PlateOptions = {}): Plate {
  return new PlateImpl(canvas, opts);
}

/** Cheap capability probe (creates and discards a tiny WebGL2 context). */
export function isPlateSupported(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
export { plateToGlobe, globeToPlate, GLOBE_ROT } from './globe';
