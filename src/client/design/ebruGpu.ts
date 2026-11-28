/**
 * Ebru'nun ekran kartında çalışan çizicisi (WebGL2). `ebru.ts` içindeki JavaScript çizicisiyle
 * aynı matematiği kullanır; yüzlerce damlalık bir kapak milisaniyeler içinde çizilir, bu sayede
 * kapağın "taranarak" belirmesi gerçek zamanlı canlandırılabilir.
 *
 * Tek bir paylaşılan, ekran dışı WebGL bağlamı kullanılır (tarayıcılar etkin bağlam sayısını
 * sınırlar). Çıktı ImageBitmap'tir; bileşenler bunu kendi tuvallerine çizer.
 * WebGL2 yoksa JavaScript çiziciye (düşük çözünürlükte) düşülür.
 */
import { createRecipe, rimColor, renderEbru, type EbruPattern, type EbruRecipe } from './ebru';

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const MAX_STROKES = 12;

const FS = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uDrops;
uniform int uDropCount;
uniform int uTexW;
uniform vec4 uS[${MAX_STROKES * 3}];
uniform int uStrokeCount;
uniform vec3 uColors[8];
uniform vec3 uRims[8];
uniform vec3 uBase;
uniform vec3 uView;
uniform float uHeight;
uniform float uProgress;
out vec4 outColor;

vec3 colorAt(vec2 p) {
  int last = uStrokeCount - 1;
  for (int i = last; i >= 0; i--) {
    vec4 a = uS[i * 3];
    vec4 b = uS[i * 3 + 1];
    vec4 c = uS[i * 3 + 2];
    float k = (i == last) ? uProgress : 1.0;
    int kind = int(a.x + 0.5);
    if (kind == 0) {
      float t = p.x * a.w + p.y * b.x - b.y;
      t -= floor(t / b.z) * b.z;
      float d = min(t, b.z - t);
      p -= k * b.w * exp(-d / c.x) * a.yz;
    } else if (kind == 1) {
      float t = p.x * a.w + p.y * b.x;
      p -= k * b.y * sin(b.z * 6.28318530718 * t + b.w) * a.yz;
    } else {
      vec2 d = p - a.yz;
      float ang = -k * a.w * exp(-length(d) / b.x);
      float ca = cos(ang);
      float sa = sin(ang);
      p = a.yz + vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
    }
  }
  for (int i = uDropCount - 1; i >= 0; i--) {
    vec4 dr = texelFetch(uDrops, ivec2(i % uTexW, i / uTexW), 0);
    vec2 d = p - dr.xy;
    float dist2 = dot(d, d);
    if (dist2 <= dr.z) {
      int ci = int(dr.w + 0.5);
      return dist2 > dr.z * 0.86 ? uRims[ci] : uColors[ci];
    }
    p = dr.xy + d * sqrt(1.0 - dr.z / dist2);
  }
  return uBase;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y);
  vec3 acc = vec3(0.0);
  for (int sy = 0; sy < 2; sy++) {
    for (int sx = 0; sx < 2; sx++) {
      vec2 px = frag - 0.5 + (vec2(float(sx), float(sy)) + 0.5) * 0.5;
      acc += colorAt(uView.xy + px * uView.z);
    }
  }
  outColor = vec4(acc * 0.25, 1.0);
}`;

function hexToUnit(hex: string): [number, number, number] {
  const v = Number.parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

type Uniforms = Record<
  'uDrops' | 'uDropCount' | 'uTexW' | 'uS' | 'uStrokeCount' | 'uColors' | 'uRims' | 'uBase' | 'uView' | 'uHeight' | 'uProgress',
  WebGLUniformLocation | null
>;

class GpuRenderer {
  private canvas: OffscreenCanvas;
  private gl: WebGL2RenderingContext;
  private u: Uniforms;
  private tex: WebGLTexture;
  private lost = false;

  constructor() {
    this.canvas = new OffscreenCanvas(4, 4);
    const gl = this.canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2 yok');
    this.gl = gl;
    this.canvas.addEventListener('webglcontextlost', () => {
      this.lost = true;
    });

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'gölgelendirici');
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'program');
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const names = ['uDrops', 'uDropCount', 'uTexW', 'uS', 'uStrokeCount', 'uColors', 'uRims', 'uBase', 'uView', 'uHeight', 'uProgress'] as const;
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)])) as Uniforms;

    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.u.uDrops, 0);
  }

  get isLost() {
    return this.lost || this.gl.isContextLost();
  }

  render(recipe: EbruRecipe, width: number, height: number, progress: number): ImageBitmap {
    const { gl, u } = this;
    this.canvas.width = width;
    this.canvas.height = height;
    gl.viewport(0, 0, width, height);

    // Damlalar: RGBA32F doku (x, y, r², renk)
    const n = recipe.drops.length;
    const texW = Math.min(n, 2048);
    const texH = Math.ceil(n / texW);
    const data = new Float32Array(texW * texH * 4);
    recipe.drops.forEach((d, i) => data.set([d.x, d.y, d.r2, d.color], i * 4));
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, texW, texH, 0, gl.RGBA, gl.FLOAT, data);
    gl.uniform1i(u.uDropCount, n);
    gl.uniform1i(u.uTexW, texW);

    // Hareketler: her biri 3 vec4
    const s = new Float32Array(MAX_STROKES * 12);
    recipe.strokes.slice(0, MAX_STROKES).forEach((st, i) => {
      const o = i * 12;
      if (st.kind === 'comb') s.set([0, st.mx, st.my, st.nx, st.ny, st.offset, st.spacing, st.z, st.lambda, 0, 0, 0], o);
      else if (st.kind === 'wave') s.set([1, st.mx, st.my, st.nx, st.ny, st.amp, st.freq, st.phase, 0, 0, 0, 0], o);
      else s.set([2, st.cx, st.cy, st.angle, st.radius, 0, 0, 0, 0, 0, 0, 0], o);
    });
    gl.uniform4fv(u.uS, s);
    gl.uniform1i(u.uStrokeCount, Math.min(recipe.strokes.length, MAX_STROKES));

    // Renkler
    const base255 = hexToUnit(recipe.palette.base).map((v) => v * 255) as [number, number, number];
    const cols = new Float32Array(24);
    const rims = new Float32Array(24);
    recipe.palette.pigments.slice(0, 8).forEach((hex, i) => {
      const c = hexToUnit(hex);
      cols.set(c, i * 3);
      const rc = rimColor(c.map((v) => v * 255) as [number, number, number], base255);
      rims.set(rc.map((v) => v / 255), i * 3);
    });
    gl.uniform3fv(u.uColors, cols);
    gl.uniform3fv(u.uRims, rims);
    gl.uniform3fv(u.uBase, hexToUnit(recipe.palette.base));

    // Görünüm: genişlik 1 birim; oran farklıysa ortalanarak kırpılır (JS çiziciyle aynı)
    const viewAspect = height / width;
    let scale: number;
    let ox = 0;
    let oy = 0;
    if (viewAspect > recipe.aspect) {
      scale = recipe.aspect / height;
      ox = (1 - width * scale) / 2;
    } else {
      scale = 1 / width;
      oy = (recipe.aspect - height * scale) / 2;
    }
    gl.uniform3f(u.uView, ox, oy, scale);
    gl.uniform1f(u.uHeight, height);
    gl.uniform1f(u.uProgress, progress);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas.transferToImageBitmap();
  }
}

let renderer: GpuRenderer | null | undefined;

function getRenderer(): GpuRenderer | null {
  if (renderer === undefined || renderer?.isLost) {
    try {
      renderer = typeof OffscreenCanvas === 'undefined' ? null : new GpuRenderer();
    } catch {
      renderer = null;
    }
  }
  return renderer ?? null;
}

export interface EbruRequest {
  seed: string;
  width: number;
  height: number;
  progress?: number;
  pattern?: EbruPattern;
  palette?: number;
}

/** İstenen boyutta ebru görüntüsü (ImageBitmap). */
export async function drawEbru(req: EbruRequest): Promise<ImageBitmap> {
  const recipe = createRecipe(req.seed, { aspect: req.height / req.width, pattern: req.pattern, palette: req.palette });
  const gpu = getRenderer();
  if (gpu) {
    try {
      return gpu.render(recipe, req.width, req.height, req.progress ?? 1);
    } catch {
      renderer = null;
    }
  }
  // Yedek: JavaScript çizici, yarı çözünürlükte (ölçeklenerek gösterilir)
  const w = Math.max(24, Math.round(req.width / 2));
  const h = Math.max(32, Math.round(req.height / 2));
  const img = renderEbru(recipe, w, h, { ss: 1, progress: req.progress ?? 1 });
  return createImageBitmap(new ImageData(img.pixels as Uint8ClampedArray<ArrayBuffer>, w, h));
}

/* ---------------- Önbellek ---------------- */

const cache = new Map<string, Promise<ImageBitmap>>();
const MAX_CACHE = 80;

function cacheKey(r: EbruRequest) {
  return `${r.seed}|${r.pattern ?? ''}|${r.palette ?? ''}|${r.width}x${r.height}`;
}

/** Önbellekli kapak: aynı tohum ve boyut ikinci kez çizilmez. */
export function getEbru(req: EbruRequest): Promise<ImageBitmap> {
  const key = cacheKey(req);
  let hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  hit = drawEbru(req);
  cache.set(key, hit);
  hit.catch(() => cache.delete(key));
  if (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest) {
      const p = cache.get(oldest);
      cache.delete(oldest);
      void p?.then((b) => b.close()).catch(() => {});
    }
  }
  return hit;
}

/* ---------------- Baskın renkler ---------------- */

const colorMemo = new Map<string, string[]>();

/** Ebrunun baskın renkleri (en çok alan kaplayan önce). Küçük bir çizimle hesaplanır. */
export function ebruColors(seed: string, pattern?: EbruPattern, palette?: number): string[] {
  const key = `${seed}|${pattern ?? ''}|${palette ?? ''}`;
  let c = colorMemo.get(key);
  if (!c) {
    const recipe = createRecipe(seed, { aspect: 4 / 3, pattern, palette });
    c = renderEbru(recipe, 18, 24, { ss: 1 }).dominant;
    colorMemo.set(key, c);
  }
  return c;
}
