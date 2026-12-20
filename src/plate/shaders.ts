// GLSL ES 3.00 sources for the plate renderer.
// Conventions: plate coords x,y ∈ [-1,1], y DOWN. Sphere grains live in the body frame
// (unit vectors); uRot maps body → view (x right, y UP, z toward viewer).

const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp samplerCube;
`;

const COMMON = /* glsl */ `
const float PI = 3.14159265358979;
uint hash1(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}
float u01(uint x) { return float(x >> 8u) * (1.0 / 16777216.0); }
float rnd(inout uint s) { s = hash1(s); return u01(s); }
// (|x|^q + |y|^q)^(1/q): 1 on the plate edge. q = 2 is the disc, q = 64 a square with machined corners.
float seNorm(vec2 p, float q) {
  vec2 a = abs(p);
  float m = max(max(a.x, a.y), 1e-9);
  vec2 b = a / m;
  return m * pow(pow(b.x, q) + pow(b.y, q), 1.0 / q);
}
`;

/** Fullscreen triangle, no attributes. vUv ∈ [0,1] over the viewport. */
export const FULLSCREEN_VS = HEADER + /* glsl */ `
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Field bakes: write (f, ∂f/∂x, ∂f/∂y [, ∂f/∂z]) into RGBA16F.

const PROFILE = /* glsl */ `
uniform sampler2D uProfile;   // R32F, PROFILE_SAMPLES x 1, pre-scaled
uniform float uProfileRange;
float profile(float t) {
  int w = textureSize(uProfile, 0).x;
  float u = clamp(t / uProfileRange, 0.0, 1.0) * float(w - 1);
  int i = int(floor(u));
  int j = min(i + 1, w - 1);
  float fr = u - float(i);
  return mix(texelFetch(uProfile, ivec2(i, 0), 0).r, texelFetch(uProfile, ivec2(j, 0), 0).r, fr);
}
`;

export const BAKE_FLAT_FS = HEADER + COMMON + PROFILE + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform int uShape;     // 0 square, 1 circle
uniform float uM;
uniform float uN;
uniform int uVariant;
uniform float uScale;   // square normalisation
uniform float uH;       // finite-difference step, plate units
float fieldAt(vec2 p) {
  if (uShape == 0) {
    vec2 u = (p + 1.0) * 0.5 * PI;
    float a = cos(uN * u.x) * cos(uM * u.y);
    float b = cos(uM * u.x) * cos(uN * u.y);
    return (uVariant == 0 ? a - b : a + b) * uScale;
  }
  float r = length(p);
  float ang = uN * atan(p.y, p.x);
  return profile(r) * (uVariant == 0 ? cos(ang) : sin(ang));
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float h = uH;
  float f = fieldAt(p);
  float gx = (fieldAt(p + vec2(h, 0.0)) - fieldAt(p - vec2(h, 0.0))) / (2.0 * h);
  float gy = (fieldAt(p + vec2(0.0, h)) - fieldAt(p - vec2(0.0, h))) / (2.0 * h);
  o = vec4(f, gx, gy, 0.0);
}
`;

const FACE_DIR = /* glsl */ `
uniform int uFace;
vec3 faceDir(vec2 st) {
  vec2 c = st * 2.0 - 1.0;
  if (uFace == 0) return vec3(1.0, -c.y, -c.x);
  if (uFace == 1) return vec3(-1.0, -c.y, c.x);
  if (uFace == 2) return vec3(c.x, 1.0, c.y);
  if (uFace == 3) return vec3(c.x, -1.0, -c.y);
  if (uFace == 4) return vec3(c.x, -c.y, 1.0);
  return vec3(-c.x, -c.y, -1.0);
}
`;

export const BAKE_CUBE_FS = HEADER + COMMON + PROFILE + FACE_DIR + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform float uM;
uniform int uVariant;
uniform float uH;
float fieldS(vec3 d) {
  d = normalize(d);
  float th = acos(clamp(d.y, -1.0, 1.0));
  float ang = uM * atan(d.x, d.z);
  return profile(th) * (uVariant == 0 ? cos(ang) : sin(ang));
}
void main() {
  vec3 n = normalize(faceDir(vUv));
  vec3 ax = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t1 = normalize(cross(n, ax));
  vec3 t2 = cross(n, t1);
  float h = uH;
  float f = fieldS(n);
  float d1 = (fieldS(n + h * t1) - fieldS(n - h * t1)) / (2.0 * h);
  float d2 = (fieldS(n + h * t2) - fieldS(n - h * t2)) / (2.0 * h);
  o = vec4(f, t1 * d1 + t2 * d2);
}
`;

/** Blend of two baked fields (used to collapse an interrupted transition). */
export const BLEND_FLAT_FS = HEADER + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uA;
uniform sampler2D uB;
uniform vec2 uGain;
void main() { o = texture(uA, vUv) * uGain.x + texture(uB, vUv) * uGain.y; }
`;

export const BLEND_CUBE_FS = HEADER + FACE_DIR + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform samplerCube uA;
uniform samplerCube uB;
uniform vec2 uGain;
void main() { vec3 d = faceDir(vUv); o = texture(uA, d) * uGain.x + texture(uB, d) * uGain.y; }
`;

// ---------------------------------------------------------------------------
// Grain simulation (transform feedback). One vertex = one grain.
//   aPos = (x, y, z, h): flat → (x, y, backFlag, hop height); sphere → (body xyz, hop height)
//   aVel = (vx, vy, vz, vh)

export const SIM_VS = HEADER + COMMON + /* glsl */ `
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec4 aVel;
out vec4 vPos;
out vec4 vVel;

uniform float uDt;
uniform uint uFrame;
uniform int uDomain;          // 0 flat, 1 sphere
uniform sampler2D uFieldA;
uniform sampler2D uFieldB;
uniform samplerCube uCubeA;
uniform samplerCube uCubeB;
uniform vec2 uGain;
uniform float uEnergy;        // field-proportional vibration energy
uniform float uBoil;          // field-independent agitation (shape changes)
uniform float uKickGlobal;    // strike: everything jumps a little, antinodes a lot
uniform vec4 uBow;            // contact point (domain coords), w = local boost
uniform vec4 uKick;           // strike point (domain coords), w = local strength
uniform vec2 uQ;              // superellipse exponent: previous frame, this frame
uniform int uRemap;           // 1 flat→sphere, 2 sphere→flat (one frame)
uniform mat3 uRot;            // body → view
uniform float uReduced;
uniform int uSettle;
uniform float uA0;            // lift-off threshold (plate acceleration ~ g)
uniform float uRidgeW;        // max ridge half-width, plate units
uniform float uClampR;        // centre clamp radius (0 = none)
uniform float uGFloor;        // gradient floor (plate units)

const float GRAV = 6.0;

vec4 sampleField(vec3 p) {
  if (uDomain == 0) {
    vec2 uv = p.xy * 0.5 + 0.5;
    vec4 a = texture(uFieldA, uv) * uGain.x + texture(uFieldB, uv) * uGain.y;
    return vec4(a.xyz, 0.0);
  }
  return texture(uCubeA, p) * uGain.x + texture(uCubeB, p) * uGain.y;
}

vec3 tangentDir(vec3 p, float ang) {
  if (uDomain == 0) return vec3(cos(ang), sin(ang), 0.0);
  vec3 ax = abs(p.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t1 = normalize(cross(p, ax));
  vec3 t2 = cross(p, t1);
  return t1 * cos(ang) + t2 * sin(ang);
}

void main() {
  vec3 p = aPos.xyz;
  float h = aPos.w;
  vec3 v = aVel.xyz;
  float vh = aVel.w;
  uint id = uint(gl_VertexID);
  uint s = hash1(id * 0x9E3779B9u + hash1(uFrame + 0x632BE5ABu));
  uint st = hash1(id ^ 0x5bd1e995u);
  float rT = u01(st); st = hash1(st);
  float rH = u01(st);

  // ---- domain changes (one frame)
  if (uRemap == 1) {
    vec2 q = p.xy;
    float r2 = dot(q, q);
    if (r2 > 0.998) { q *= 0.999 * inversesqrt(r2); r2 = dot(q, q); }
    float z = sqrt(max(1.0 - r2, 0.0));
    if ((id & 1u) == 1u) z = -z;
    mat3 Rt = transpose(uRot);
    p = Rt * vec3(q.x, -q.y, z);
    v = Rt * vec3(v.x, -v.y, 0.0);
  } else if (uRemap == 2) {
    vec3 view = uRot * p;
    vec3 vv = uRot * v;
    p = vec3(view.x, -view.y, view.z < 0.0 ? 1.0 : 0.0);
    v = vec3(vv.x, -vv.y, 0.0);
  }

  // ---- plate outline morph: squeeze/expand radially with the edge
  if (uDomain == 0 && uQ.x != uQ.y) {
    float ro = seNorm(p.xy, uQ.x);
    float rn = seNorm(p.xy, uQ.y);
    if (rn > 1e-6) p.xy *= ro / rn;
  }

  vec4 F = sampleField(p);
  float f = F.x;
  vec3 grad = F.yzw;
  if (uDomain == 1) grad -= dot(grad, p) * p;
  float g = length(grad) + 1e-4;
  vec3 dir = -sign(f) * grad / g;      // toward the nearest nodal line
  float af = abs(f);
  float dist = af / g;                 // distance to that line (first order)

  vec3 db = p - uBow.xyz;
  vec3 dk = p - uKick.xyz;
  if (uDomain == 0) { db.z = 0.0; dk.z = 0.0; }
  float bowL = uBow.w * exp(-dot(db, db) * 2.2);
  float kickL = uKick.w * exp(-dot(dk, dk) * 9.0);
  float jit = rnd(s);
  // local plate acceleration in units of the lift-off threshold scale. The response is
  // compressed (|f|^0.65): weak antinodes of a mode still throw sand at idle drive, so a
  // new figure forms completely instead of leaving grains stranded in shallow regions.
  // The gradient is floored (uGFloor ~ half its mean along the lines): around a saddle
  // crossing |f| is quadratic, so without the floor the still region blooms into a star.
  const float GAMMA = 0.65;
  float gF = max(g, uGFloor);
  float afc = pow(min(gF * dist, 1.5), GAMMA);
  float A = afc * uEnergy * (1.0 + bowL) + uBoil * (0.35 + 0.65 * jit) + uKickGlobal * (0.10 + af) + kickL;
  // stragglers: a few grains are wedged or heavy and need far more to lift off
  // (DESIGN: about 0.2 % strays off the lines, never more)
  bool stuck = rH < 0.002;
  float heavy = stuck ? 40.0 : (rH < 0.03 ? 2.2 : 1.0);
  float A0 = uA0 * heavy;
  float over = A - A0;
  // personal resting offset from the line's centre: exponential, so a dense core and a loose fringe
  float tShape = min(1.0, -log(1.0 - 0.999 * rT) * 0.30);
  // along-line direction (flat) / any tangent ⟂ dir (sphere)
  vec3 along = uDomain == 0 ? vec3(-dir.y, dir.x, 0.0) : cross(p, dir);

  if (uSettle == 1) {
    // Fast-forward of the real process: grains outside the still band (at a moderate
    // drive) hop toward the line and land scattered around it; inside it they creep to
    // their resting offset. Landing anywhere in the band is what fills the saddle "stars"
    // at crossings (a pure gradient projection starves them).
    float E = 0.4;
    float band = pow(uA0 / E, 1.0 / GAMMA) / gF;
    float target = tShape * min(band, uRidgeW);
    if (rH < 0.002) {
      // stragglers stay where they fell
    } else if (afc * E > uA0) {
      float jump = min(dist, 0.06);
      p += dir * jump * (0.55 + 0.5 * rnd(s)) + tangentDir(p, rnd(s) * 6.2831853) * jump * 0.45 * rnd(s);
    } else if (dist > target) {
      p += dir * (dist - target) * 0.6;
    }
    h = 0.0; vh = 0.0; v = vec3(0.0);
  } else if (h <= 0.0) {
    // on the plate: skid to a stop, maybe get thrown, otherwise creep toward the line
    h = 0.0; vh = 0.0;
    v *= exp(-uDt * 14.0);
    p += v * uDt;
    float lam = 15.0 * smoothstep(0.0, 1.6 * uA0, over);
    // grains inside their resting offset are held by the pile: they bounce in place
    bool free = dist > tShape * uRidgeW;
    float agit = uKickGlobal + uBoil;
    if (uReduced < 0.5 && over > 0.0 && rnd(s) < 1.0 - exp(-lam * uDt)) {
      float oc = min(over, 1.2);
      if (free || agit > 0.25) {
        // thrown by the tilted plate: mostly downslope (toward the node), plus scatter
        float hm = clamp((oc + 2.0 * uBoil + 0.8 * uKickGlobal) * 0.018, 0.0002, 0.04) * (0.4 + 0.9 * rnd(s));
        vh = sqrt(2.0 * GRAV * hm);
        // near a line (small oc) the downslope drift wins; at antinodes grains boil and mix.
        // A re-tune throws sand about a cell's width so every new arm gets a share; a strike
        // makes it jump mostly in place, so the figure blurs and re-forms.
        float scatter = (0.08 * oc + 0.42 * oc * oc + 2.6 * uBoil + 0.35 * uKickGlobal) * rnd(s);
        v = dir * (0.30 * oc) * (0.6 + 0.8 * rnd(s)) + tangentDir(p, rnd(s) * 6.2831853) * scatter;
      } else {
        float hm = clamp(oc * 0.004, 0.00008, 0.006) * rnd(s);
        vh = sqrt(2.0 * GRAV * hm);
        v = tangentDir(p, rnd(s) * 6.2831853) * 0.012 * oc * rnd(s);
      }
      h = 1e-6;
    } else {
      // still band: where the plate's acceleration stays below lift-off
      float band = pow(uA0 / max(uEnergy, 1e-3), 1.0 / GAMMA) / gF;
      float target = tShape * min(band, uRidgeW);
      float ex = dist - target;
      // Close to a line, creep tightens it quickly. Further out (a shallow region whose
      // throw is too weak to carry a grain anywhere) the plate's sub-threshold rattle
      // ratchets grains slowly downslope, so no sand is left stranded in a dead zone.
      // The transition lift spreads sand over the cells first, so every arm gets a share.
      if (ex > 0.0) {
        float rate = (1.6 * uEnergy + 3.0 * uKickGlobal + uBoil) * g * (1.0 + 3.0 * uReduced);
        float near = 1.0 - smoothstep(2.0 * uRidgeW, 3.5 * uRidgeW, dist);
        float vmax = mix((0.2 * uEnergy + 0.3 * uBoil) * (1.0 + 2.0 * uReduced), 0.6, near);
        p += dir * min(ex * (1.0 - exp(-rate * uDt)), vmax * uDt);
      }
      // grains near the line still tremble a little: a slow random walk along it
      float wander = (0.0035 * sqrt(uEnergy) + 0.02 * max(A, 0.0)) * (1.0 - uReduced);
      p += along * (rnd(s) - 0.5) * wander * sqrt(uDt) * 3.46;
      if (uReduced > 0.5 && over > 0.0) {
        p += dir * min(dist, over * 0.5 * uDt) + tangentDir(p, rnd(s) * 6.2831853) * 0.0006 * min(over, 1.0);
      }
    }
  } else {
    // ballistic hop
    p += v * uDt;
    h += vh * uDt;
    vh -= GRAV * uDt;
    if (h <= 0.0) { h = 0.0; vh = 0.0; v *= 0.32; }
  }

  // ---- stay on the plate
  if (uDomain == 0) {
    float q = uQ.y;
    float rho = seNorm(p.xy, q);
    if (rho > 0.999) {
      vec2 a = abs(p.xy) / rho;
      vec2 nrm = normalize(sign(p.xy) * pow(max(a, vec2(1e-6)), vec2(q - 1.0)) + 1e-9);
      p.xy *= 0.999 / rho;
      float vn = dot(v.xy, nrm);
      if (vn > 0.0) v.xy -= 1.5 * vn * nrm;
    }
    if (uClampR > 0.0) {
      float rc = length(p.xy);
      if (rc < uClampR) {
        vec2 nr = rc > 1e-5 ? p.xy / rc : vec2(1.0, 0.0);
        p.xy = nr * uClampR;
        float vn = dot(v.xy, nr);
        if (vn < 0.0) v.xy -= 1.5 * vn * nr;
      }
    }
  } else {
    p = normalize(p);
    v -= dot(v, p) * p;
  }

  if (any(isnan(p)) || any(isinf(p)) || any(isnan(v))) {
    if (uDomain == 0) p = vec3(rnd(s) * 1.6 - 0.8, rnd(s) * 1.6 - 0.8, 0.0);
    else {
      float z = rnd(s) * 2.0 - 1.0; float a = rnd(s) * 6.2831853; float r = sqrt(1.0 - z * z);
      p = vec3(r * cos(a), z, r * sin(a));
    }
    v = vec3(0.0); h = 0.0; vh = 0.0;
  }
  vPos = vec4(p, h);
  vVel = vec4(v, vh);
}
`;

export const SIM_FS = HEADER + /* glsl */ `
out vec4 o;
void main() { o = vec4(0.0); }
`;

// ---------------------------------------------------------------------------
// Splat grains into the density buffer with exact sub-pixel box coverage, so
// slow-moving grains glide instead of popping between pixels.
//   R = coverage, G = coverage × tone, B = shadow of airborne grains.

export const SPLAT_VS = HEADER + COMMON + /* glsl */ `
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec4 aVel;
uniform int uDomain;
uniform mat3 uRot;
uniform float uMarginInv;     // plate units → density NDC
uniform float uViewPx;        // density viewport size, px
uniform float uGrainPx;       // grain radius, px
uniform int uPass;            // 0 grains, 1 shadows of airborne grains
uniform vec2 uShadowDir;      // plate offset of a shadow per unit hop height
uniform float uParityFade;
uniform float uBackFade;
uniform float uWeight;
uniform float uGlobe;         // 0 flat .. 1 the pattern laid on a globe (Stage 2, see globe.ts)
uniform mat3 uGlobeRot;       // plate frame (y up) -> view frame
flat out vec2 vC;
flat out float vR;
flat out vec2 vW;
void main() {
  vec3 p = aPos.xyz;
  float h = aPos.w;
  uint id = uint(gl_VertexID);
  uint st = hash1(id ^ 0x68E31DA4u);
  float rS = u01(st); st = hash1(st);
  float rTone = u01(st); st = hash1(st);
  float rGlint = u01(st);
  float vis = 1.0;
  vec2 sp;
  if (uDomain == 1) {
    vec3 vv = uRot * p;
    vis = smoothstep(-0.01, 0.09, vv.z);
    sp = vec2(vv.x, -vv.y) * (1.0 + h * 0.6);
  } else {
    sp = p.xy;
    if (p.z > 0.5) vis *= uBackFade;
    if (uGlobe > 0.0) {
      // Wrap the disc onto a hemisphere and turn it: the lines curve over the globe. Grains fade
      // towards the limb and near the plate's rim (that rim is a great circle on the globe).
      float r2 = min(dot(p.xy, p.xy), 1.0);
      vec3 g = uGlobeRot * vec3(p.x, -p.y, sqrt(1.0 - r2));
      sp = mix(p.xy, vec2(g.x, -g.y), uGlobe);
      float limb = smoothstep(-0.02, 0.62, g.z);
      float rim = 1.0 - smoothstep(0.82, 0.97, sqrt(r2));
      vis *= mix(1.0, limb * rim, uGlobe);
    }
  }
  if ((id & 1u) == 1u) vis *= uParityFade;
  float r = uGrainPx * (0.72 + 0.56 * rS) * (1.0 - 0.3 * uGlobe);
  float w = vis * uWeight;
  if (uPass == 0) {
    r *= 1.0 + h * 14.0;
  } else {
    if (h < 3e-4) vis = 0.0;
    sp += uShadowDir * h;
    float grow = 1.0 + h * 40.0;
    r *= grow;
    w *= 0.75 / grow;
  }
  if (vis < 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    vC = vec2(-1e5); vR = 0.0; vW = vec2(0.0);
    return;
  }
  vec2 ndc = vec2(sp.x, -sp.y) * uMarginInv;
  gl_Position = vec4(ndc, 0.0, 1.0);
  gl_PointSize = ceil(2.0 * r + 2.0);
  vC = (ndc * 0.5 + 0.5) * uViewPx;
  vR = r;
  float tone = 0.62 + 0.62 * rTone * rTone + (rGlint < 0.03 ? 1.1 : 0.0);
  vW = vec2(w, tone);
}
`;

export const SPLAT_FS = HEADER + /* glsl */ `
flat in vec2 vC;
flat in float vR;
flat in vec2 vW;
uniform int uPass;
out vec4 o;
void main() {
  vec2 c = gl_FragCoord.xy;
  float cov;
  if (vR > 1.6) {
    cov = clamp(vR + 0.5 - length(c - vC), 0.0, 1.0);
  } else {
    vec2 lo = max(c - 0.5, vC - vR);
    vec2 hi = min(c + 0.5, vC + vR);
    vec2 ov = max(hi - lo, vec2(0.0));
    cov = ov.x * ov.y;
  }
  cov *= vW.x;
  if (cov <= 0.0) discard;
  o = uPass == 0 ? vec4(cov, cov * vW.y, 0.0, 0.0) : vec4(0.0, 0.0, cov, 0.0);
}
`;

// ---------------------------------------------------------------------------
// Height field: density → half res → blur → quarter res → blur.

export const DOWN_FS = HEADER + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform int uFromDensity;
void main() {
  vec4 d = texture(uSrc, vUv);
  o = uFromDensity == 1 ? vec4(d.r, d.b, 0.0, 0.0) : d;
}
`;

export const BLUR_FS = HEADER + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uStep;
void main() {
  vec4 c = texture(uSrc, vUv) * 0.2270270270;
  c += (texture(uSrc, vUv + uStep * 1.3846153846) + texture(uSrc, vUv - uStep * 1.3846153846)) * 0.3162162162;
  c += (texture(uSrc, vUv + uStep * 3.2307692308) + texture(uSrc, vUv - uStep * 3.2307692308)) * 0.0702702703;
  o = c;
}
`;

// ---------------------------------------------------------------------------
// Composite: backdrop, plate (brushed metal under a lamp), sand, glow.

export const COMPOSITE_FS = HEADER + COMMON + /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform vec2 uRes;            // canvas px
uniform vec2 uCenter;         // plate centre, GL px
uniform float uHalf;          // plate half-size, px
uniform float uMarginInv;
uniform sampler2D uDensity;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform sampler2D uFieldA;
uniform sampler2D uFieldB;
uniform samplerCube uCubeA;
uniform samplerCube uCubeB;
uniform sampler2D uBrush;
uniform vec2 uGain;
uniform int uDomain;
uniform float uQ;
uniform float uRound;         // 0 square brushing .. 1 lathe rings
uniform float uSphere;        // 0 flat plate .. 1 sphere
uniform mat3 uRot;
uniform vec4 uBg;
uniform vec3 uPlateC;
uniform vec3 uSheenC;
uniform vec3 uSandC;
uniform vec3 uShadeC;
uniform vec3 uRidgeC;
uniform vec3 uGlowC;
uniform vec3 uClampC;
uniform float uClampR;        // 0 = no clamp
uniform float uMetalA;        // opacity of the bare metal (0 = only the sand shows, e.g. over a globe)
uniform float uEnergy;
uniform float uTime;
uniform vec4 uBow;            // xy rim contact (plate), z level
uniform vec4 uKick;           // xy, age s, strength
uniform float uDensityScale;
uniform float uE1;            // gradient tap distance, plate units
uniform float uShimmer;       // 0 in reduced motion
uniform vec2 uShine;          // x: sweep position (-1.3..1.3 along the diagonal), y: strength (0 = off)
uniform float uGlobe;         // 0..1: the sand lies on a globe (Stage 2): thin, quiet lines, no rim
uniform float uSun;           // 0..1: the sphere is a star (Stage 3): emissive, limb-darkened, no shadow

const vec3 LAMP = vec3(-0.95, -1.15, 2.2);  // up-left, above the plate (y down)
const vec3 EYE = vec3(0.0, 0.0, 7.0);

vec2 duv(vec2 p) { return vec2(p.x, -p.y) * uMarginInv * 0.5 + 0.5; }
float h3(vec3 i) {
  uvec3 q = uvec3(ivec3(i) + 4096);
  return u01(hash1(q.x * 73856093u ^ hash1(q.y * 19349663u ^ hash1(q.z * 83492791u))));
}
float vn3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float hgt(vec2 p) {
  vec2 u = duv(p);
  float b = 0.6 * texture(uBlur1, u).r + 0.4 * texture(uBlur2, u).r;
  return 1.0 - exp(-b * uDensityScale * 0.55);
}
vec4 fieldPlate(vec2 p, vec3 body) {
  if (uDomain == 0) {
    vec2 uv = p * 0.5 + 0.5;
    return texture(uFieldA, uv) * uGain.x + texture(uFieldB, uv) * uGain.y;
  }
  return texture(uCubeA, body) * uGain.x + texture(uCubeB, body) * uGain.y;
}
// derivatives must be taken in uniform control flow; the x wrap of polar
// coordinates is removed so the seam does not pick a blurry mip level
vec4 uvGrad(vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  return vec4(dx, dy);
}
float brushTex(vec2 uv, vec4 g) { return textureGrad(uBrush, uv, g.xy, g.zw).r; }

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 p = (frag - uCenter) / uHalf;
  p.y = -p.y;
  float px = 1.0 / uHalf;
  vec2 L2 = normalize(LAMP.xy);       // toward the lamp, in the plate plane

  // ---------- backdrop: the room, a pool of lamp light, the plate's shadow
  vec2 cuv = frag / uRes;
  float pool = exp(-dot(p - vec2(-0.25, -0.35), p - vec2(-0.25, -0.35)) * 0.22);
  vec3 bg = uBg.rgb * (0.78 + 0.32 * pool);
  // DESIGN 2.4: the room answers the bow with a pool of lamp colour centred on the plate,
  // alpha 0.045 + 0.05 * bow, blended in sRGB the way the page's CSS would
  float roomA = (0.045 + 0.05 * uBow.z) * exp(-dot(p, p) * 0.3);
  bg = pow(mix(pow(bg, vec3(1.0 / 2.2)), pow(uGlowC, vec3(1.0 / 2.2)), roomA), vec3(2.2));
  float ds = seNorm(p + L2 * 0.05 - vec2(0.0, 0.035), uQ) - 1.0;
  float shadow = (1.0 - smoothstep(-0.08, 0.16, ds)) * 0.62 + (1.0 - smoothstep(-0.01, 0.025, ds)) * 0.25;
  shadow = min(shadow, 0.82) * (1.0 - max(uSun, uGlobe));
  vec3 back = bg * (1.0 - shadow);
  float backA = mix(shadow * 0.75, 1.0, uBg.a);
  back *= uBg.a > 0.0 ? 1.0 : 0.0;

  // bow halo reaches past the rim
  float bowD = length(p - uBow.xy);
  float halo = uBow.z * (0.75 * exp(-bowD * bowD * 260.0) + 0.25 * exp(-bowD * bowD * 50.0));

  float rho = seNorm(p, uQ);
  float d = rho - 1.0;
  float inside = 1.0 - smoothstep(-px * 0.75, px * 0.75, d * 0.98);

  // brush coordinates and their derivatives (uniform control flow)
  float r2 = dot(p, p);
  float zs = sqrt(max(1.0 - r2, 0.0));
  vec3 body = vec3(0.0, 1.0, 0.0);
  if (uDomain == 1 || uSphere > 0.0) body = transpose(uRot) * vec3(p.x, -p.y, zs);
  float rr = sqrt(r2);
  float th = atan(p.y, p.x);
  vec2 uvSq = vec2(p.x * 0.23 + 0.31, p.y * 1.55);
  vec2 uvRd = vec2(th / 6.2831853 * 2.0, rr * 1.55);
  vec2 uvSp = vec2(atan(body.x, body.z) / 6.2831853 * 2.0, acos(clamp(body.y, -1.0, 1.0)) * 0.5);
  vec4 gSq = uvGrad(uvSq);
  vec4 gRd = uvGrad(uvRd);
  vec4 gSp = uvGrad(uvSp);

  if (inside <= 0.0) {
    vec3 c = back + uGlowC * halo * 0.22;
    o = vec4(c, backA);
  } else {

  // ---------- surface normal
  vec3 nSph = vec3(p, zs);
  vec3 N = normalize(mix(vec3(0.0, 0.0, 1.0), nSph, uSphere));

  // ---------- vibration: field at this point
  vec4 F = fieldPlate(p, body);
  float fa = abs(F.x);
  vec2 g2 = uDomain == 0 ? F.yz : vec2(0.0);
  float wob = sin(uTime * 13.8) * uShimmer;
  N = normalize(N + vec3(-g2 * 0.0035 * uEnergy * wob, 0.0));

  // ---------- brushed metal: straight grain on the square, lathe rings on the disc, latitude rings on the sphere
  float sSq = brushTex(uvSq, gSq);
  float sRd = brushTex(uvRd, gRd);
  float sB = mix(sSq, sRd, uRound);
  vec3 T = normalize(mix(vec3(1.0, 0.0, 0.0), vec3(-sin(th), cos(th), 0.0), uRound) + 1e-6);
  if (uSphere > 0.0) {
    float sS = brushTex(uvSp, gSp);
    sB = mix(sB, sS, uSphere);
    vec3 tb = cross(vec3(0.0, 1.0, 0.0), body);
    vec3 tv = uRot * (length(tb) > 1e-4 ? normalize(tb) : vec3(1.0, 0.0, 0.0));
    T = normalize(mix(T, vec3(tv.x, -tv.y, tv.z), uSphere));
  }
  vec3 B = normalize(cross(N, T));
  T = cross(B, N);

  vec3 P3 = vec3(p, zs * uSphere);
  vec3 Ld = normalize(LAMP - P3);
  vec3 V = normalize(EYE - P3);
  vec3 H = normalize(Ld + V);
  float nh = max(dot(H, N), 0.05);
  float at = 0.16 + 0.05 * sB, ab = 0.42;
  float e = (pow(dot(H, T) / at, 2.0) + pow(dot(H, B) / ab, 2.0)) / (nh * nh);
  float lobe = exp(-e);
  float nl = max(dot(N, Ld), 0.0);

  // lamp pool on the metal (the art director's broad sheen) + anisotropic streak
  vec2 lp = p - vec2(-0.66, -0.80);
  float broad = 0.42 * exp(-dot(lp, lp) / 1.2) + 0.10 * exp(-dot(lp, lp) / 5.6);
  float sheen = broad * (0.9 + 0.2 * sB) + lobe * (0.25 + 0.75 * sB) * 0.55;
  // the sphere keeps the plate's material: sheen at most half way to the sheen colour
  float sheenCap = mix(1.0, 0.5, uSphere);
  vec3 plate = mix(uPlateC * (0.82 + 0.3 * nl), uSheenC, clamp(sheen, 0.0, sheenCap)) * (0.955 + 0.09 * sB);
  plate += uSheenC * max(sheen - 1.0, 0.0) * (1.0 - uSphere);
  // sphere: soft terminator, and only a thin limb rim (<= 8 %)
  if (uSphere > 0.0) {
    float term = smoothstep(-0.15, 0.6, dot(N, Ld));
    plate *= mix(1.0, 0.35 + 0.65 * term, uSphere);
    float fres = pow(1.0 - max(N.z, 0.0), 6.0);
    plate = mix(plate, uSheenC, fres * 0.08 * uSphere * (0.4 + 0.6 * term));
  }

  // vibration glow: faint light where the plate moves most
  // (capped: under the bow arm it must not light the metal brighter than the sand)
  plate += uGlowC * (fa * fa) * min(uEnergy, 0.6) * mix(0.075, 0.025, uSphere);

  // ---------- the Sun: the sphere gives light instead of reflecting it. A white-gold core,
  // limb darkening to a deep orange (I = 1 - u(1 - mu), plus a redder limb), fine granulation
  // from the lathe texture, and a hot thin edge where the corona starts.
  vec3 sunC = vec3(0.0);
  float sunFil = 1.0;
  if (uSun > 0.0) {
    float mu = max(zs, 0.0);
    float ld = 0.22 + 0.78 * sqrt(mu);
    vec3 coreC = vec3(1.30, 1.00, 0.56);
    vec3 midC = vec3(1.06, 0.46, 0.10);
    vec3 limbC = vec3(0.62, 0.13, 0.02);
    sunC = mix(limbC, mix(midC, coreC, smoothstep(0.5, 1.0, mu)), smoothstep(0.0, 0.62, mu)) * ld;
    // granulation (small cells) and larger bright and dark patches, carried round by the spin
    float g1 = vn3(body * 26.0);
    float g2 = vn3(body * 7.0 + 3.7);
    sunC *= 1.0 + (g1 - 0.5) * 0.16 + (g2 - 0.5) * 0.16;
    sunFil = 0.2 + 1.1 * smoothstep(0.32, 0.78, vn3(body * 4.0 + vec3(0.0, uTime * 0.04, 0.0)));
    sunC += vec3(1.0, 0.62, 0.30) * pow(1.0 - mu, 6.0) * 0.12;
    sunC += uGlowC * (fa * fa) * min(uEnergy, 0.6) * 0.12;
    plate = mix(plate, sunC, uSun);
  }

  // ---------- sand
  vec2 u0 = duv(p);
  vec4 D = texture(uDensity, u0) * uDensityScale;
  vec2 b1 = texture(uBlur1, u0).rg * uDensityScale;
  float cov = D.r;
  float tone = D.g / max(D.r, 1e-4);
  float H0 = hgt(p);
  float Hx = hgt(p + vec2(uE1, 0.0)) - hgt(p - vec2(uE1, 0.0));
  float Hy = hgt(p + vec2(0.0, uE1)) - hgt(p - vec2(0.0, uE1));
  float bump = 0.0055 / uE1;
  vec3 nS = normalize(N + vec3(-Hx * bump, -Hy * bump, 0.0));
  float selfSh = clamp((hgt(p + L2 * 0.011) - H0) * 2.6, 0.0, 1.0);

  // grain shadows on the metal: grounded (offset away from the lamp) and airborne
  float contact = texture(uBlur1, duv(p + L2 * px * 2.2)).r * uDensityScale;
  float shGround = 1.0 - exp(-contact * 0.85);
  float shAir = 1.0 - exp(-b1.g * 1.6);
  plate *= mix((1.0 - 0.62 * shGround) * (1.0 - 0.5 * shAir), 1.0, uSun);

  float lit = clamp(dot(nS, Ld) * 1.15, 0.0, 1.0) * (1.0 - 0.55 * selfSh);
  vec3 sand = mix(uShadeC * 0.62, uSandC, lit);
  sand *= 0.66 + 0.40 * min(tone, 1.3);
  float lampNear = 0.86 + 0.24 * exp(-dot(lp, lp) / 1.4);
  sand *= lampNear;
  // ridges: where grains pile up the lamp catches the crest
  float crest = pow(max(dot(nS, H), 0.0), 22.0);
  sand = mix(sand, uRidgeC * lampNear, clamp((H0 - 0.55) * 1.6, 0.0, 0.55) * (0.45 + 0.55 * lit));
  sand += uRidgeC * crest * H0 * 0.55;
  sand += uRidgeC * max(tone - 1.25, 0.0) * 0.45 * lit;
  sand *= 1.0 - 0.35 * shAir;
  float alpha = 1.0 - exp(-cov * 1.1);
  // On the globe only the dense core of each line shows, at low contrast: thin grain lines.
  alpha = mix(alpha, smoothstep(0.22, 0.95, alpha) * 0.62, uGlobe);
  // the sand glows a little in the lamp's colour, more while the plate is played
  sand += uGlowC * (0.10 + 0.22 * min(uEnergy, 1.0)) * (0.5 + 0.5 * H0);
  vec3 col = mix(plate, sand, alpha);
  // On the Sun the sand is light: faint bright filaments added to the surface, never a seam.
  if (uSun > 0.0) {
    float fil = (1.0 - exp(-cov * 0.7)) * (0.35 + 0.65 * H0) * sunFil;
    vec3 sunCol = sunC + vec3(1.0, 0.82, 0.52) * fil * 0.38 * (0.45 + 0.55 * max(zs, 0.0));
    col = mix(col, sunCol, uSun);
  }

  // a new pattern settles: a band of light runs along the lines, with twinkles in it
  if (uShine.y > 0.0) {
    float diag = (p.x - p.y) * 0.5;
    float band = exp(-pow((diag - uShine.x) / 0.16, 2.0));
    vec2 cell = floor(p * 90.0);
    float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(uTime * 14.0) * 7.13) * 43758.5453);
    float tw = smoothstep(0.9, 1.0, rnd);
    col += (uRidgeC * 0.9 + uGlowC * 0.6) * alpha * uShine.y * (band * 0.75 + tw * (0.35 + band) * 0.9) * (1.0 - 0.7 * uSun);
  }

  // ---------- centre clamp: a bronze nut on the post
  if (uClampR > 0.0) {
    float cr = uClampR;
    vec2 cs = p + L2 * cr * 0.35;
    float csh = 1.0 - smoothstep(cr * 0.85, cr * 1.45, length(cs));
    col *= 1.0 - 0.55 * csh;
    float rc = length(p);
    float nutA = 1.0 - smoothstep(cr - px, cr + px, rc);
    if (nutA > 0.0) {
      vec2 q = p / cr;
      vec3 nn = normalize(vec3(q * 0.9, sqrt(max(1.0 - dot(q, q) * 0.81, 0.0))));
      float l = max(dot(nn, normalize(vec3(L2, 1.1))), 0.0);
      float sp = pow(max(dot(nn, normalize(normalize(vec3(L2, 1.1)) + vec3(0.0, 0.0, 1.0))), 0.0), 40.0);
      vec3 nut = uClampC * (0.25 + 0.95 * l) + uRidgeC * sp * 0.6;
      float bolt = 1.0 - smoothstep(0.34 - px / cr, 0.34 + px / cr, length(q));
      nut = mix(nut, uClampC * 0.18, bolt);
      col = mix(col, nut, nutA);
    }
  }

  // ---------- machined edge: lit toward the lamp, dark away from it
  vec2 an = abs(p) / max(rho, 1e-4);
  vec2 en = normalize(sign(p) * pow(max(an, vec2(1e-6)), vec2(uQ - 1.0)) + 1e-9);
  float edgeW = max(px * 1.6, 0.004);
  float edge = smoothstep(-edgeW, 0.0, d);
  float facing = dot(en, L2);
  float edgeK = 1.0 - max(uSun, uGlobe);
  col += uSheenC * edge * max(facing, 0.0) * 0.9 * (1.0 - uSphere * 0.6) * edgeK;
  col *= 1.0 - edge * max(-facing, 0.0) * 0.55 * edgeK;

  // ---------- energy cues: bow contact, strike ring
  col += uGlowC * halo * 0.7;
  if (uKick.w > 0.0) {
    float kd = length(p - uKick.xy);
    float ringR = uKick.z * 1.7;
    float ring = exp(-pow((kd - ringR) / 0.028, 2.0)) * exp(-uKick.z * 4.0) * uKick.w;
    col += uGlowC * ring * 0.16 * (1.0 - alpha * 0.6);
  }

  col = mix(back, col, inside);
  o = vec4(col, mix(backA, mix(max(uMetalA, uSun), 1.0, alpha), inside));
  }

  // ---------- output: gentle shoulder, sRGB, dither
  vec3 c = o.rgb;
  c = mix(c, 1.0 - 0.18 * exp(-(c - 0.82) / 0.18), step(0.82, c));
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  uint hs = hash1(uint(frag.x) * 1973u + uint(frag.y) * 9277u + uint(uTime * 60.0) * 26699u);
  float n1 = u01(hs);
  float n2 = u01(hash1(hs));
  c += (n1 + n2 - 1.0) / 255.0;
  o = vec4(c * o.a, o.a);
}
`;
