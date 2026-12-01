import type { Look } from "./looks";

const VERTEX = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

// Soft Kuwahara filter (painted patches), hand-drawn "boil", colour grade and paper.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform sampler2D image;
uniform vec2 size;
uniform float unit, radius, boil, seed, saturation, contrast, tint, levels, grain, brush;
uniform vec3 shadowColor, lightColor;

float rand(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rand(i), rand(i + vec2(1, 0)), f.x),
             mix(rand(i + vec2(0, 1)), rand(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 px = uv * size / unit;             // coordinates in 1080-wide design pixels
  vec2 wobble = vec2(noise(px / 70.0 + seed * 17.3), noise(px / 70.0 + seed * 31.7 + 9.0)) - 0.5;
  vec2 stroke = vec2(noise(px / vec2(9.0, 22.0)), noise(px / vec2(22.0, 9.0) + 4.0)) - 0.5;
  vec2 at = uv + (wobble * boil * 7.0 + stroke * brush * 6.0) * unit / size;

  vec3 c = texture(image, at).rgb;
  if (radius > 0.5) {
    int r = int(radius);
    vec2 d = vec2(1.6 * unit) / size;
    vec3 sum = vec3(0.0); float weights = 0.0;
    for (int q = 0; q < 4; q++) {
      vec2 dir = vec2(q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0);
      vec3 m = vec3(0.0), s = vec3(0.0);
      for (int j = 0; j <= r; j++) for (int i = 0; i <= r; i++) {
        vec3 v = texture(image, at + dir * vec2(i, j) * d).rgb;
        m += v; s += v * v;
      }
      float n = float((r + 1) * (r + 1));
      m /= n; s = abs(s / n - m * m);
      float w = 1.0 / (1.0 + pow((s.r + s.g + s.b) * 180.0, 3.0)) + 1e-5;
      sum += m * w; weights += w;
    }
    c = sum / weights;
  }
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(luma), c, saturation);
  c = (c - 0.5) * contrast + 0.5;
  vec3 toned = mix(shadowColor, lightColor, smoothstep(0.0, 1.0, luma));
  c = mix(c, toned + (c - vec3(luma)) * 0.6, tint);
  if (levels > 0.5) {
    float y = max(dot(c, vec3(0.299, 0.587, 0.114)), 0.001);
    float dither = (noise(px / 3.0) - 0.5) * 0.7;
    float stepped = floor(y * levels + 0.5 + dither) / levels;
    c *= mix(1.0, stepped / y, 0.65);
  }
  float paper = noise(px / 2.2) * 0.6 + noise(px / vec2(26.0, 3.0)) * 0.4 - 0.5;
  float speck = rand(floor(px / 1.5) + seed * 113.0) - 0.5;
  c += (paper * 0.11 + speck * 0.07) * grain;
  vec2 v = uv - 0.5;
  c *= 1.0 - dot(v, v) * 0.34 * step(0.001, grain + tint);
  color = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export interface PaintSettings { paint: number; boil: number; grain: number; seed: number }

/** One WebGL2 context that repaints a canvas. `create` returns null if unsupported. */
export class Painter {
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private constructor(readonly canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext,
                      private program: WebGLProgram) {}

  static create(): Painter | null {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader));
        return null;
      }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      return null;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT],
    ]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    return new Painter(probe, gl, program);
  }

  get lost(): boolean { return this.gl.isContextLost(); }

  render(source: HTMLCanvasElement, look: Look, s: PaintSettings): HTMLCanvasElement {
    const { gl, canvas } = this;
    if (canvas.width !== source.width || canvas.height !== source.height) {
      canvas.width = source.width;
      canvas.height = source.height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    const set = (name: string, ...v: number[]) => {
      if (!this.uniforms.has(name)) this.uniforms.set(name, gl.getUniformLocation(this.program, name));
      const at = this.uniforms.get(name)!;
      if (v.length === 1) gl.uniform1f(at, v[0]);
      else if (v.length === 2) gl.uniform2f(at, v[0], v[1]);
      else gl.uniform3f(at, v[0], v[1], v[2]);
    };
    const strength = look.brush * s.paint;
    set("size", canvas.width, canvas.height);
    set("unit", Math.min(canvas.width, canvas.height) / 1080);
    set("radius", Math.round(strength * 5));
    set("brush", strength);
    set("boil", s.boil);
    set("seed", s.seed);
    set("saturation", look.saturation);
    set("contrast", look.contrast);
    set("tint", look.tint);
    set("levels", look.levels * (s.paint > 0.05 ? 1 : 0));
    set("grain", look.grain * s.grain);
    set("shadowColor", ...look.shadow);
    set("lightColor", ...look.light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }

  dispose(): void { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
