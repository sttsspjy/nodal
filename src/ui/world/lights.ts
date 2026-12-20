// Orbiting lights: every instrument you own beyond the workshop's walls is a light going round
// the plate. One WebGL2 draw call of points; each light's orbit is fixed when it arrives, and the
// vertex shader moves it, so a frame costs one uniform upload, not a loop over thousands.
// Additive glow (premultiplied output with alpha 0). Lights on the far side of the globe or the
// Sun are hidden behind it.

const VS = `#version 300 es
layout(location=0) in vec4 aOrbit;   // r, a0, w, size
layout(location=1) in vec4 aColor;   // rgb, born
layout(location=2) in vec2 aExtra;   // spiral, phase
uniform float uTime;
uniform vec2 uRes;       // device px
uniform vec2 uOrigin;    // device px of the camera centre
uniform vec3 uCam;       // world x, y at the origin, device px per unit
uniform float uCosI;     // disc seen at an angle: y is squashed by cos(i)
uniform vec3 uOcc;       // occluder: world x, y, radius
uniform float uAlpha;
uniform float uSizeK;
uniform float uR0;
uniform float uTwinkle;
uniform float uSpin;
out vec3 vCol;
out float vA;
out float vCore;
void main() {
  float r = aOrbit.x;
  float a = aOrbit.y + aOrbit.z * uTime * uSpin;
  a += aExtra.x * sin(2.0 * (a - 3.2 * log(max(r, 1.0) / uR0)));
  float yy = sin(a) * r;
  vec2 w = vec2(cos(a) * r, yy * uCosI);
  vec2 sp = uOrigin + (w - uCam.xy) * uCam.z;
  vec2 clip = sp / uRes * 2.0 - 1.0;
  clip.y = -clip.y;
  float age = uTime - aColor.w;
  float t = clamp(age / 0.9, 0.0, 1.0);
  float popv = t >= 1.0 ? 1.0 : 1.0 - exp(-6.0 * t) * cos(9.0 * t);
  float flash = age < 1.4 ? 2.2 * (1.0 - age / 1.4) : 0.0;
  vec2 d = w - uOcc.xy;
  float occ = (yy < 0.0 && dot(d, d) < uOcc.z * uOcc.z) ? 0.0 : 1.0;
  float tw = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * 1.3 + aExtra.y));
  vA = uAlpha * occ * tw * (1.0 + flash) * step(0.0, age);
  vCol = aColor.rgb;
  float s = aOrbit.w * uSizeK * max(popv, 0.0) * (1.0 + flash * 0.35);
  vCore = 1.0 / 6.0;
  gl_PointSize = clamp(s * 6.0, 0.0, 256.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vA;
in float vCore;
out vec4 o;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0 || vA <= 0.0) discard;
  float core = exp(-r2 * 70.0);
  float halo = exp(-r2 * 9.0) * 0.30 + exp(-r2 * 3.0) * 0.05;
  vec3 c = vCol * halo + mix(vCol, vec3(1.0), 0.55) * core * 1.2;
  o = vec4(c * vA, 0.0);
}`;

export const FLOATS = 10;

export interface LightsView {
  /** Device px. */
  res: [number, number];
  origin: [number, number];
  /** World x, y at the origin, and device px per world unit. */
  cam: [number, number, number];
  cosI: number;
  occ: [number, number, number];
  alpha: number;
  sizeK: number;
  r0: number;
  twinkle: number;
  /** 1: lights go round their orbits; 0: they hold still (less motion). */
  spin: number;
}

export class Lights {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private count = 0;
  private cap = 0;
  private u: Record<string, WebGLUniformLocation | null> = {};
  readonly ok: boolean;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no-webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    this.prog = p;
    for (const n of ['uTime', 'uRes', 'uOrigin', 'uCam', 'uCosI', 'uOcc', 'uAlpha', 'uSizeK', 'uR0', 'uTwinkle', 'uSpin']) this.u[n] = gl.getUniformLocation(p, n);
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 32);
    gl.bindVertexArray(null);
    this.ok = true;
  }

  /** Replace the lights (called only when the set changes). */
  upload(data: Float32Array, n: number): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    if (n > this.cap) {
      this.cap = Math.max(n, Math.ceil(this.cap * 1.5), 1024);
      gl.bufferData(gl.ARRAY_BUFFER, this.cap * FLOATS * 4, gl.DYNAMIC_DRAW);
    }
    if (n > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * FLOATS);
    this.count = n;
  }

  get size(): number {
    return this.count;
  }

  resize(w: number, h: number): void {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  clear(): void {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  draw(time: number, v: LightsView): void {
    const gl = this.gl;
    this.clear();
    if (!this.count || v.alpha <= 0.001) return;
    gl.useProgram(this.prog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.u;
    gl.uniform1f(u.uTime, time);
    gl.uniform2f(u.uRes, v.res[0], v.res[1]);
    gl.uniform2f(u.uOrigin, v.origin[0], v.origin[1]);
    gl.uniform3f(u.uCam, v.cam[0], v.cam[1], v.cam[2]);
    gl.uniform1f(u.uCosI, v.cosI);
    gl.uniform3f(u.uOcc, v.occ[0], v.occ[1], v.occ[2]);
    gl.uniform1f(u.uAlpha, v.alpha);
    gl.uniform1f(u.uSizeK, v.sizeK);
    gl.uniform1f(u.uR0, v.r0);
    gl.uniform1f(u.uTwinkle, v.twinkle);
    gl.uniform1f(u.uSpin, v.spin);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.bindVertexArray(null);
  }

  destroy(): void {
    const gl = this.gl;
    gl.deleteBuffer(this.buf);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.prog);
  }
}
