// The plate laid on a globe (Stage 2, the Earth). The flat disc's pattern is wrapped onto a
// hemisphere seen from its pole (orthographic: the middle keeps its scale, the rim folds away),
// and that hemisphere is turned so its pole sits up and to the left of the globe's centre. The
// nodal lines then curve over the globe like meridians and parallels instead of cutting straight
// across it.
//
// Coordinates: plate x right, y down, the disc is |p| <= 1; the globe on screen is the same unit
// disc. Shared by the sand shader (SPLAT_VS), the renderer's pointer mapping and the mic markers.

const TILT = (42 * Math.PI) / 180; // how far the pattern's pole leans away from the viewer
const TURN = (24 * Math.PI) / 180; // which way it leans (from straight up, towards the left)
const SPIN = (22.5 * Math.PI) / 180; // the pattern turned in its own plane, so no line is a straight diameter

function mul(a: number[], b: number[]): number[] {
  const o = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o;
}
const rz = (a: number) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const rx = (a: number) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];

/** Plate frame (x right, y up, z out of the plate) → view frame (x right, y up, z to the viewer). Row-major. */
const M = mul(rz(TURN), mul(rx(-TILT), rz(SPIN)));

/** The same matrix, column-major, for uniformMatrix3fv. */
export const GLOBE_ROT = new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]);

/**
 * Plate point → its place on the globe (screen-plate coords, y down). Returns the view depth
 * (> 0 on the visible side; the caller fades grains towards 0).
 */
export function plateToGlobe(x: number, y: number, out: number[]): number {
  const r2 = Math.min(1, x * x + y * y);
  const px = x;
  const py = -y;
  const pz = Math.sqrt(1 - r2);
  const vx = M[0] * px + M[1] * py + M[2] * pz;
  const vy = M[3] * px + M[4] * py + M[5] * pz;
  const vz = M[6] * px + M[7] * py + M[8] * pz;
  out[0] = vx;
  out[1] = -vy;
  return vz;
}

/**
 * A point on the globe (screen-plate coords, y down) → the plate point drawn there. Points of the
 * globe the plate does not cover (a thin crescent on the far side of the lean) map to the
 * nearest point of the plate's rim; the return value is false for them.
 */
export function globeToPlate(sx: number, sy: number, out: number[]): boolean {
  let x = sx;
  let y = -sy;
  const r2 = x * x + y * y;
  if (r2 > 1) {
    const k = 1 / Math.sqrt(r2);
    x *= k;
    y *= k;
  }
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  // Inverse rotation = transpose.
  const px = M[0] * x + M[3] * y + M[6] * z;
  const py = M[1] * x + M[4] * y + M[7] * z;
  const pz = M[2] * x + M[5] * y + M[8] * z;
  if (pz < 0) {
    const l = Math.hypot(px, py) || 1;
    out[0] = px / l;
    out[1] = -py / l;
    return false;
  }
  out[0] = px;
  out[1] = -py;
  return true;
}
