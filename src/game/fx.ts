import * as THREE from "three";
import { atlasUV, getTileCanvas, tileOfFace, CROSS } from "./textures";
import { isDark } from "./theme";

/**
 * Soft, round, sparkly effects: one pooled particle system (a single draw
 * call, no per-frame allocation), the sugar-shower rain, the aimed-block
 * cursor with its place / break pops, the held block, blob shadows and the
 * treasure beacon.
 */

export type RGB = readonly [number, number, number];

const hexCache = new Map<string, RGB>();
/** "#rrggbb" -> raw sRGB triple, cached so hot paths never allocate. */
export function rgbOf(h: string): RGB {
  let c = hexCache.get(h);
  if (!c) {
    const n = parseInt(h.slice(1), 16);
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    hexCache.set(h, c);
  }
  return c;
}

const tileColorCache = new Map<number, RGB>();
/** The average colour of a block's top tile, nudged brighter and juicier. */
export function blockColor(id: number, fallback: RGB): RGB {
  const hit = tileColorCache.get(id);
  if (hit) return hit;
  let out = fallback;
  try {
    const c = getTileCanvas(tileOfFace(id, 3));
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
      n++;
    }
    if (n > 0) {
      r /= n * 255;
      g /= n * 255;
      b /= n * 255;
      const l = (r + g + b) / 3;
      // Dark Blocks crumbs keep the block's true colour
      const dark = isDark();
      const sat = dark ? 1 : 1.25;
      const lift = dark ? 0 : 0.06;
      out = [
        Math.min(1, Math.max(0, l + (r - l) * sat + lift)),
        Math.min(1, Math.max(0, l + (g - l) * sat + lift)),
        Math.min(1, Math.max(0, l + (b - l) * sat + lift)),
      ];
    }
  } catch {
    /* no canvas — keep the fallback */
  }
  tileColorCache.set(id, out);
  return out;
}

// ------------------------------------------------------------------------
// particle sprite sheet: 4 x 2 cells. Grey 0.8 = "the particle's colour",
// lighter = a white highlight, darker = shading.
// ------------------------------------------------------------------------
export const SHAPE = {
  DOT: 0, SPARKLE: 1, HEART: 2, PETAL: 3, BUTTERFLY: 4, BUBBLE: 5, GLOW: 6, STAR: 7,
  // square pixel shapes — only on the Dark Blocks sheet (its third row)
  SQUARE: 8, LEAF: 9, PLUS: 10, PIXHEART: 11,
} as const;
/**
 * Dark Blocks swaps the round candy shapes for pixel ones wherever they are
 * emitted, so every effect in the game follows the skin without each call
 * site having to know about it. (GLOW stays: fireflies and flashes are soft.)
 */
const DARK_SHAPE = [
  SHAPE.SQUARE, SHAPE.PLUS, SHAPE.PIXHEART, SHAPE.LEAF, SHAPE.BUTTERFLY, SHAPE.SQUARE, SHAPE.GLOW, SHAPE.PLUS,
  SHAPE.SQUARE, SHAPE.LEAF, SHAPE.PLUS, SHAPE.PIXHEART,
];
/** How a particle lives: POP squashes in and shrinks out, FLOAT fades in and drifts, PUFF swells as it fades, FLUTTER flies like a butterfly. */
export const MODE = { POP: 0, FLOAT: 1, PUFF: 2, FLUTTER: 3 } as const;

function makeSpriteSheet(rows: number): THREE.CanvasTexture {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = S * 4;
  c.height = S * rows;
  const g = c.getContext("2d")!;
  const BASE = "#cccccc";
  const cell = (i: number, draw: () => void) => {
    g.save();
    g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
    draw();
    g.restore();
  };
  const soft = (r0: number, r1: number, a: number, col = "204,204,204") => {
    const gr = g.createRadialGradient(0, 0, r0, 0, 0, r1);
    gr.addColorStop(0, `rgba(${col},${a})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    return gr;
  };
  const shine = (x: number, y: number, r: number, a = 0.9) => {
    g.save();
    g.translate(x, y);
    g.fillStyle = soft(0, r, a, "255,255,255");
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  // 0 dot — a soft round candy drop
  cell(0, () => {
    g.fillStyle = soft(15, 27, 1);
    g.beginPath();
    g.arc(0, 0, 27, 0, Math.PI * 2);
    g.fill();
    shine(-7, -8, 11, 0.85);
  });
  // 1 sparkle — four soft points
  cell(1, () => {
    g.fillStyle = soft(4, 26, 0.55);
    g.beginPath();
    g.arc(0, 0, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = BASE;
    g.beginPath();
    const R = 27;
    const r = 5.5;
    g.moveTo(0, -R);
    g.quadraticCurveTo(r * 0.5, -r * 0.5, R, 0);
    g.quadraticCurveTo(r * 0.5, r * 0.5, 0, R);
    g.quadraticCurveTo(-r * 0.5, r * 0.5, -R, 0);
    g.quadraticCurveTo(-r * 0.5, -r * 0.5, 0, -R);
    g.fill();
    shine(0, 0, 12, 1);
  });
  // 2 heart
  cell(2, () => {
    g.fillStyle = BASE;
    g.shadowColor = "rgba(204,204,204,0.6)";
    g.shadowBlur = 5;
    g.beginPath();
    g.moveTo(0, 21);
    g.bezierCurveTo(-30, 0, -24, -24, -11, -20);
    g.bezierCurveTo(-5, -18, -1, -13, 0, -9);
    g.bezierCurveTo(1, -13, 5, -18, 11, -20);
    g.bezierCurveTo(24, -24, 30, 0, 0, 21);
    g.fill();
    g.shadowBlur = 0;
    shine(-10, -10, 8, 0.9);
  });
  // 3 petal
  cell(3, () => {
    g.rotate(0.5);
    g.fillStyle = BASE;
    g.shadowColor = "rgba(204,204,204,0.6)";
    g.shadowBlur = 4;
    g.beginPath();
    g.moveTo(0, -24);
    g.bezierCurveTo(17, -12, 15, 14, 0, 24);
    g.bezierCurveTo(-15, 14, -17, -12, 0, -24);
    g.fill();
    g.shadowBlur = 0;
    shine(-3, -7, 9, 0.7);
  });
  // 4 butterfly
  cell(4, () => {
    g.fillStyle = BASE;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * 13, -8, 13, 15, s * 0.35, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(s * 10, 12, 9, 10, -s * 0.3, 0, Math.PI * 2);
      g.fill();
      shine(s * 14, -9, 8, 0.8);
    }
    g.fillStyle = "#8a8a8a";
    g.beginPath();
    g.ellipse(0, 1, 2.6, 15, 0, 0, Math.PI * 2);
    g.fill();
  });
  // 5 bubble
  cell(5, () => {
    g.fillStyle = "rgba(204,204,204,0.2)";
    g.beginPath();
    g.arc(0, 0, 24, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(225,225,225,0.9)";
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(0, 0, 23, 0, Math.PI * 2);
    g.stroke();
    shine(-9, -10, 9, 1);
  });
  // 6 glow
  cell(6, () => {
    g.fillStyle = soft(0, 29, 0.95);
    g.beginPath();
    g.arc(0, 0, 29, 0, Math.PI * 2);
    g.fill();
    shine(0, 0, 11, 0.9);
  });
  // 7 chubby five-point star
  cell(7, () => {
    g.fillStyle = BASE;
    g.strokeStyle = BASE;
    g.lineJoin = "round";
    g.lineWidth = 7;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 22 : 10.5;
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.stroke();
    shine(-4, -5, 9, 0.85);
  });

  if (rows > 2) {
    // ---- Dark Blocks: chunky pixel shapes on an 8x8 grid, hard edges ----
    const U = 6; // one "pixel"
    const px = (rowsOf: string[], shade: Record<string, string>) => {
      const h = rowsOf.length;
      const w = rowsOf[0].length;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const col = shade[rowsOf[y][x]];
          if (!col) continue;
          g.fillStyle = col;
          g.fillRect((x - w / 2) * U, (y - h / 2) * U, U, U);
        }
      }
    };
    const TONES = { "#": BASE, o: "#a6a6a6", "+": "#f4f4f4" };
    // 8 square crumb: lit top-left edge, shaded bottom-right
    cell(8, () => px([
      "++++++#",
      "+#####o",
      "+#####o",
      "+#####o",
      "+#####o",
      "+#####o",
      "#oooooo",
    ], TONES));
    // 9 leaf
    cell(9, () => px([
      "....##.",
      "..####.",
      ".##+##.",
      ".#+##o.",
      "##+#o..",
      "o##o...",
      "o......",
    ], TONES));
    // 10 plus-shaped pixel sparkle
    cell(10, () => px([
      "...#...",
      "...#...",
      "..#+#..",
      "##+++##",
      "..#+#..",
      "...#...",
      "...#...",
    ], TONES));
    // 11 pixel heart
    cell(11, () => px([
      ".##.##.",
      "#+#####",
      "#+####o",
      "#####oo",
      ".###oo.",
      "..#oo..",
      "...o...",
    ], TONES));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Sprite-sheet rows: the candy sheet has 2, the Dark Blocks one adds a row of pixel shapes. */
const sheetRows = (dark: boolean) => (dark ? 3 : 2);

const P_VERT = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aMisc; // size (world units), shape, additive 0..1, phase
attribute vec2 aFx;   // twinkle 0..1, spin (rad/s)
uniform float uScale, uTime;
varying vec4 vColor;
varying vec4 vInfo;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 1.0 - aFx.x * (0.5 + 0.5 * sin(uTime * 9.0 + aMisc.w * 17.0));
  // melt away right in front of the lens instead of filling the screen
  vColor = vec4(aColor.rgb, aColor.a * tw * smoothstep(0.5, 1.7, -mv.z));
  vInfo = vec4(aMisc.y, aMisc.z, aMisc.w + uTime * aFx.y, aMisc.w);
  gl_PointSize = clamp(aMisc.x * uScale / max(0.1, -mv.z), 1.5, 110.0);
}`;

const P_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform float uTime;
uniform vec2 uCell;
varying vec4 vColor;
varying vec4 vInfo;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float shape = floor(vInfo.x + 0.5);
  if (shape == 4.0) {
    // butterflies flap: squeeze the wings in and out
    uv.x /= 0.3 + 0.7 * abs(sin(uTime * 10.0 + vInfo.w * 9.0));
  } else if (shape < 7.5 || shape == 9.0) {
    // (the Dark Blocks pixel shapes, 8 and up, stay square-on; only its leaf tumbles)
    float s = sin(vInfo.z), c = cos(vInfo.z);
    uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);
  }
  if (abs(uv.x) > 0.485 || abs(uv.y) > 0.485) discard;
  vec2 cell = vec2(mod(shape, 4.0), floor(shape / 4.0));
  vec4 t = texture2D(uMap, (cell + uv + 0.5) * uCell);
  float a = t.a * vColor.a;
  if (a < 0.004) discard;
  vec3 col = vColor.rgb * min(1.0, t.r / 0.8);
  col = mix(col, vec3(1.0), clamp((t.r - 0.8) / 0.2, 0.0, 1.0) * 0.85);
  gl_FragColor = vec4(col * a, a * (1.0 - vInfo.y));
}`;

const MAX_P = 640;

export class Particles {
  readonly points: THREE.Points;
  count = 0;
  private uniforms: Record<string, THREE.IUniform>;
  private posA: THREE.BufferAttribute;
  private colA: THREE.BufferAttribute;
  private miscA: THREE.BufferAttribute;
  private fxA: THREE.BufferAttribute;
  // simulation state, structure-of-arrays
  private vel = new Float32Array(MAX_P * 3);
  private life = new Float32Array(MAX_P);
  private maxLife = new Float32Array(MAX_P);
  private size = new Float32Array(MAX_P);
  private alpha = new Float32Array(MAX_P);
  private grav = new Float32Array(MAX_P);
  private drag = new Float32Array(MAX_P);
  private mode = new Uint8Array(MAX_P);
  private time = 0;
  private steal = 0;
  private dark: boolean;

  constructor() {
    const dark = (this.dark = isDark());
    const geo = new THREE.BufferGeometry();
    const dyn = (n: number) => {
      const a = new THREE.BufferAttribute(new Float32Array(MAX_P * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.posA = dyn(3);
    this.colA = dyn(4);
    this.miscA = dyn(4);
    this.fxA = dyn(2);
    geo.setAttribute("position", this.posA);
    geo.setAttribute("aColor", this.colA);
    geo.setAttribute("aMisc", this.miscA);
    geo.setAttribute("aFx", this.fxA);
    geo.setDrawRange(0, 0);
    const rows = sheetRows(dark);
    this.uniforms = {
      uMap: { value: makeSpriteSheet(rows) }, uScale: { value: 600 }, uTime: { value: 0 },
      uCell: { value: new THREE.Vector2(0.25, 1 / rows) },
    };
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: P_VERT, fragmentShader: P_FRAG, uniforms: this.uniforms,
        transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      })
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
  }

  /** Room left for "nice to have" particles (ambient life never starves a burst). */
  hasRoom(reserve: number): boolean {
    return this.count < MAX_P - reserve;
  }

  emit(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size: number, c: RGB, shape: number, mode: number,
    grav = 0, drag = 0, add = 0, twinkle = 0, spin = 0, alpha = 1
  ): void {
    if (this.dark) {
      shape = DARK_SHAPE[shape] ?? shape;
      // pixel shapes stay upright and never twinkle-fade: they just pop
      if (shape >= SHAPE.SQUARE) {
        if (shape !== SHAPE.LEAF) spin = 0;
        twinkle *= 0.5;
        add = 0;
      }
    }
    let i: number;
    if (this.count < MAX_P) i = this.count++;
    else {
      // full: recycle a slot round-robin
      i = this.steal;
      this.steal = (this.steal + 1) % MAX_P;
    }
    const p = this.posA.array as Float32Array;
    p[i * 3] = x;
    p[i * 3 + 1] = y;
    p[i * 3 + 2] = z;
    const v = this.vel;
    v[i * 3] = vx;
    v[i * 3 + 1] = vy;
    v[i * 3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.alpha[i] = alpha;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.mode[i] = mode;
    const col = this.colA.array as Float32Array;
    col[i * 4] = c[0];
    col[i * 4 + 1] = c[1];
    col[i * 4 + 2] = c[2];
    col[i * 4 + 3] = 0;
    const m = this.miscA.array as Float32Array;
    m[i * 4] = 0;
    m[i * 4 + 1] = shape;
    m[i * 4 + 2] = add;
    m[i * 4 + 3] = Math.random() * 6.283;
    const f = this.fxA.array as Float32Array;
    f[i * 2] = twinkle;
    f[i * 2 + 1] = spin;
  }

  /** A round, squishy pop of candy bits. */
  burst(x: number, y: number, z: number, c: RGB, count: number, speed: number, shape: number = SHAPE.DOT, size = 0.2): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.35 + Math.random() * 0.65) * speed * 0.5;
      this.emit(
        x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3,
        Math.cos(a) * r, (0.25 + Math.random() * 0.75) * speed * 0.85, Math.sin(a) * r,
        0.55 + Math.random() * 0.5, size * (0.6 + Math.random() * 0.8), c, shape, MODE.POP,
        9, 1.2, 0, 0, (Math.random() - 0.5) * 6
      );
    }
  }

  private copy(from: number, to: number): void {
    const p = this.posA.array as Float32Array;
    const c = this.colA.array as Float32Array;
    const m = this.miscA.array as Float32Array;
    const f = this.fxA.array as Float32Array;
    const v = this.vel;
    for (let k = 0; k < 3; k++) {
      p[to * 3 + k] = p[from * 3 + k];
      v[to * 3 + k] = v[from * 3 + k];
    }
    for (let k = 0; k < 4; k++) {
      c[to * 4 + k] = c[from * 4 + k];
      m[to * 4 + k] = m[from * 4 + k];
    }
    f[to * 2] = f[from * 2];
    f[to * 2 + 1] = f[from * 2 + 1];
    this.life[to] = this.life[from];
    this.maxLife[to] = this.maxLife[from];
    this.size[to] = this.size[from];
    this.alpha[to] = this.alpha[from];
    this.grav[to] = this.grav[from];
    this.drag[to] = this.drag[from];
    this.mode[to] = this.mode[from];
  }

  /** @param pointScale drawing-buffer height / (2 tan(fov/2)) */
  update(dt: number, pointScale: number): void {
    this.time += dt;
    const t = this.time;
    const p = this.posA.array as Float32Array;
    const c = this.colA.array as Float32Array;
    const m = this.miscA.array as Float32Array;
    const v = this.vel;
    let i = 0;
    while (i < this.count) {
      const life = (this.life[i] -= dt);
      if (life <= 0) {
        const last = --this.count;
        if (i !== last) this.copy(last, i);
        continue;
      }
      const i3 = i * 3;
      const k = 1 - life / this.maxLife[i];
      const mode = this.mode[i];
      const ph = m[i * 4 + 3];
      let s = 1;
      let a = 1;
      if (mode === 0) {
        // squash in with a little overshoot, shrink away at the end
        if (k < 0.14) {
          const u = k / 0.14;
          s = u * (2.4 - 1.4 * u);
        } else {
          const u = Math.max(0, (k - 0.5) / 0.5);
          s = 1 - u * u * 0.85;
        }
        a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      } else if (mode === 1) {
        a = Math.min(1, k * 7) * Math.min(1, (1 - k) * 4);
        v[i3] += Math.sin(t * 1.3 + ph * 7) * dt * 0.5;
        v[i3 + 2] += Math.cos(t * 1.1 + ph * 5) * dt * 0.5;
        v[i3 + 1] += Math.sin(t * 1.7 + ph * 3) * dt * 0.22;
      } else if (mode === 2) {
        s = 0.55 + k * 1.3;
        a = (1 - k) * (1 - k);
      } else {
        a = Math.min(1, k * 6) * Math.min(1, (1 - k) * 5);
        const head = ph * 3 + t * 0.55 + Math.sin(t * 0.9 + ph * 11) * 1.2;
        v[i3] += (Math.cos(head) * 1.5 - v[i3]) * dt * 2;
        v[i3 + 2] += (Math.sin(head) * 1.5 - v[i3 + 2]) * dt * 2;
        v[i3 + 1] = Math.sin(t * 3.1 + ph * 13) * 0.8 + Math.sin(t * 0.6 + ph) * 0.25;
      }
      v[i3 + 1] -= this.grav[i] * dt;
      const dr = this.drag[i];
      if (dr > 0) {
        const f = Math.max(0, 1 - dr * dt);
        v[i3] *= f;
        v[i3 + 1] *= f;
        v[i3 + 2] *= f;
      }
      p[i3] += v[i3] * dt;
      p[i3 + 1] += v[i3 + 1] * dt;
      p[i3 + 2] += v[i3 + 2] * dt;
      c[i * 4 + 3] = a * this.alpha[i];
      m[i * 4] = s * this.size[i];
      i++;
    }
    const geo = this.points.geometry;
    geo.setDrawRange(0, this.count);
    this.points.visible = this.count > 0;
    if (this.count > 0) {
      this.posA.needsUpdate = true;
      this.colA.needsUpdate = true;
      this.miscA.needsUpdate = true;
      this.fxA.needsUpdate = true;
    }
    this.uniforms.uScale.value = pointScale;
    this.uniforms.uTime.value = t;
  }

  clear(): void {
    this.count = 0;
  }
}

// ------------------------------------------------------------------------
// sugar shower: pastel sprinkles, animated entirely on the GPU
// ------------------------------------------------------------------------
const RAIN_VERT = /* glsl */ `
attribute vec4 aSeed; // fall speed, phase, sparkle 0/1, colour index
uniform vec3 uCam;
uniform float uTime, uScale, uAmt;
varying vec3 vCol;
varying float vSpark;
varying float vA;
void main() {
  const vec3 BOX = vec3(28.0, 20.0, 28.0);
  vec3 p = position;
  p.y -= uTime * aSeed.x;
  p.x += sin(uTime * 0.7 + aSeed.y) * 0.5;
  vec3 rel = mod(p - uCam + BOX * 0.5, BOX) - BOX * 0.5;
  vec4 mv = viewMatrix * vec4(uCam + rel + vec3(0.0, 3.0, 0.0), 1.0);
  gl_Position = projectionMatrix * mv;
  float ci = aSeed.w;
  vCol = ci < 0.5 ? vec3(1.0, 0.72, 0.87) : ci < 1.5 ? vec3(0.66, 0.86, 1.0) : ci < 2.5 ? vec3(0.83, 0.76, 1.0) : vec3(1.0, 1.0, 1.0);
  vSpark = aSeed.z;
  float edge = 1.0 - smoothstep(11.0, 14.0, length(rel.xz));
  float tw = mix(1.0, 0.45 + 0.55 * sin(uTime * 8.0 + aSeed.y * 9.0), aSeed.z);
  vA = uAmt * edge * tw;
  gl_PointSize = clamp(mix(0.5, 0.34, aSeed.z) * uScale / max(0.3, -mv.z), 2.0, 46.0);
}`;

const RAIN_FRAG = /* glsl */ `
precision highp float;
varying vec3 vCol;
varying float vSpark;
varying float vA;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  // a chubby teardrop streak, or a round sprinkle that twinkles
  float drop = smoothstep(0.34, 0.08, abs(p.x) * (1.0 + (0.5 - p.y) * 0.5)) * smoothstep(1.0, 0.45, abs(p.y));
  float r = length(p);
  float spark = smoothstep(0.75, 0.25, r) + max(0.0, 1.0 - (abs(p.x * p.y) * 22.0 + r)) * 0.8;
  float a = mix(drop * 0.85, min(1.0, spark), vSpark) * vA;
  if (a < 0.01) discard;
  vec3 col = mix(vCol, vec3(1.0), smoothstep(0.5, 0.0, r) * 0.6);
  gl_FragColor = vec4(col * a, a);
}`;

// Dark Blocks: real rain — thin blue-grey streaks falling fast on a slant.
const D_RAIN_VERT = /* glsl */ `
attribute vec4 aSeed; // fall speed, phase, -, brightness
uniform vec3 uCam;
uniform float uTime, uScale, uAmt;
varying float vA;
void main() {
  const vec3 BOX = vec3(28.0, 20.0, 28.0);
  vec3 p = position;
  p.y -= uTime * aSeed.x;
  p.x += uTime * aSeed.x * 0.09;
  vec3 rel = mod(p - uCam + BOX * 0.5, BOX) - BOX * 0.5;
  vec4 mv = viewMatrix * vec4(uCam + rel + vec3(0.0, 3.0, 0.0), 1.0);
  gl_Position = projectionMatrix * mv;
  float edge = 1.0 - smoothstep(11.0, 14.0, length(rel.xz));
  vA = uAmt * edge * (0.45 + 0.4 * aSeed.w) * smoothstep(0.4, 1.6, -mv.z);
  gl_PointSize = clamp(0.95 * uScale / max(0.3, -mv.z), 6.0, 90.0);
}`;

const D_RAIN_FRAG = /* glsl */ `
precision highp float;
varying float vA;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  // a hard-edged streak, leaning the way the rain falls
  float x = p.x - p.y * 0.09;
  if (abs(x) > 0.045) discard;
  float a = vA * (0.55 + 0.45 * (p.y * 0.5 + 0.5));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.66, 0.76, 0.93) * a, a);
}`;

export class SugarRain {
  readonly points: THREE.Points;
  private uniforms: Record<string, THREE.IUniform>;
  private amt = 0;
  private time = 0;

  constructor() {
    const dark = isDark();
    const n = dark ? 760 : 520;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = Math.random() * 34;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = Math.random() * 34;
      const spark = Math.random() < 0.22 ? 1 : 0;
      seed[i * 4] = dark ? 21 + Math.random() * 7 : spark ? 5 + Math.random() * 3 : 13 + Math.random() * 6;
      seed[i * 4 + 1] = Math.random() * 6.283;
      seed[i * 4 + 2] = spark;
      seed[i * 4 + 3] = dark ? Math.random() : Math.floor(Math.random() * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    this.uniforms = {
      uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uScale: { value: 600 }, uAmt: { value: 0 },
    };
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: dark ? D_RAIN_VERT : RAIN_VERT, fragmentShader: dark ? D_RAIN_FRAG : RAIN_FRAG, uniforms: this.uniforms,
        transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      })
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 15;
  }

  update(dt: number, raining: boolean, cam: THREE.Vector3, pointScale: number): void {
    this.amt += ((raining ? 1 : 0) - this.amt) * Math.min(1, dt * 1.2);
    this.points.visible = this.amt > 0.01;
    if (!this.points.visible) return;
    this.time = (this.time + dt) % 3600;
    (this.uniforms.uCam.value as THREE.Vector3).copy(cam);
    this.uniforms.uTime.value = this.time;
    this.uniforms.uScale.value = pointScale;
    this.uniforms.uAmt.value = this.amt;
  }
}

// ------------------------------------------------------------------------
// aimed-block cursor + place / break pops
// ------------------------------------------------------------------------
const CUR_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const CUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uLine, uGlow;
uniform float uAmt, uFill, uPulse;
void main() {
  vec2 q = abs(vUv - 0.5) * 2.0;
  const float R = 0.3;
  float d = length(max(q - (1.0 - R), 0.0)) - R; // rounded-square distance, 0 at the rim
  float inside = smoothstep(0.0, -0.035, d);
  float line = inside * smoothstep(-0.15, -0.085, d);
  float glow = inside * smoothstep(-0.42 - uPulse * 0.1, -0.1, d);
  vec3 col = mix(uGlow, uLine, line);
  float a = max(line * 0.95, glow * (0.2 + uPulse * 0.1));
  a = max(a, inside * uFill);
  gl_FragColor = vec4(mix(col, uLine, uFill * 0.6), a * uAmt);
}`;

// Dark Blocks: a crisp, thin block outline — dark line, hairline of white inside it.
const D_CUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uLine, uGlow;
uniform float uAmt, uFill, uPulse;
void main() {
  vec2 q = abs(vUv - 0.5) * 2.0;
  float m = max(q.x, q.y);
  float dark = step(0.94, m);
  float light = step(0.895, m) * (1.0 - dark);
  float a = max(dark * 0.92, light * (0.5 + uPulse * 0.25));
  vec3 col = mix(vec3(1.0), vec3(0.04, 0.05, 0.07), dark);
  a = max(a, uFill);
  gl_FragColor = vec4(mix(col, uLine, uFill * (1.0 - dark)), a * uAmt);
}`;

function cursorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: CUR_VERT, fragmentShader: isDark() ? D_CUR_FRAG : CUR_FRAG,
    uniforms: {
      uLine: { value: new THREE.Vector3(1, 1, 1) },
      uGlow: { value: new THREE.Vector3(1.0, 0.44, 0.7) },
      uAmt: { value: 0 }, uFill: { value: 0 }, uPulse: { value: 0 },
    },
    transparent: true, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

interface Pop {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  t: number;
  kind: number; // 0 place, 1 break
}

export class BlockCursor {
  readonly group = new THREE.Group();
  private box: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private amt = 0;
  private time = 0;
  private pops: Pop[] = [];

  constructor() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mat = cursorMaterial();
    this.box = new THREE.Mesh(geo, this.mat);
    this.box.scale.setScalar(isDark() ? 1.004 : 1.012);
    this.box.visible = false;
    this.box.renderOrder = 5;
    this.group.add(this.box);
    for (let i = 0; i < 4; i++) {
      const mat = cursorMaterial();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.group.add(mesh);
      this.pops.push({ mesh, mat, t: -1, kind: 0 });
    }
  }

  /** Call every frame with the aimed block (or show = false). */
  aim(show: boolean, x: number, y: number, z: number, dt: number): void {
    this.time += dt;
    if (show) this.box.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.amt += ((show ? 1 : 0) - this.amt) * Math.min(1, dt * 14);
    this.box.visible = this.amt > 0.02;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.2);
    this.mat.uniforms.uAmt.value = this.amt;
    this.mat.uniforms.uPulse.value = pulse;

    for (const p of this.pops) {
      if (p.t < 0) continue;
      p.t += dt;
      const dur = p.kind === 0 ? 0.3 : 0.24;
      const k = p.t / dur;
      if (k >= 1) {
        p.t = -1;
        p.mesh.visible = false;
        continue;
      }
      if (p.kind === 0) {
        // placed: lands big and settles with a springy squash
        const s = 1.02 + 0.22 * Math.exp(-k * 5) * Math.cos(k * 9);
        p.mesh.scale.set(s, 1.02 + (1.02 - s) * 0.8 + 0.02, s);
        p.mat.uniforms.uFill.value = 0.5 * (1 - k);
      } else {
        // broken: a soft ghost that puffs out and melts
        p.mesh.scale.setScalar(1.0 + k * 0.28);
        p.mat.uniforms.uFill.value = 0.42 * (1 - k) * (1 - k);
      }
      p.mat.uniforms.uAmt.value = 1 - k * k;
    }
  }

  pop(x: number, y: number, z: number, kind: 0 | 1): void {
    let p = this.pops[0];
    for (const q of this.pops) {
      if (q.t < 0) {
        p = q;
        break;
      }
      if (q.t > p.t) p = q;
    }
    p.t = 0;
    p.kind = kind;
    p.mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    p.mesh.visible = true;
  }
}

// ------------------------------------------------------------------------
// held block (first-person view-model)
// ------------------------------------------------------------------------
// BoxGeometry face order is +x, -x, +y, -y, +z, -z; the world's is -x, +x, -y, +y, -z, +z
const BOX_TO_WORLD_FACE = [1, 0, 3, 2, 5, 4];

export class HeldBlock {
  readonly group = new THREE.Group();
  private cube: THREE.Mesh;
  private flat: THREE.Mesh;
  private mat: THREE.MeshLambertMaterial;
  private flatMat: THREE.MeshLambertMaterial;
  private id = -1;
  private swing = 0;
  private dip = 0;
  private pending = -1;
  private isFlat = false;

  constructor() {
    this.mat = new THREE.MeshLambertMaterial({ fog: false, depthTest: false, depthWrite: false, transparent: true });
    this.flatMat = new THREE.MeshLambertMaterial({
      fog: false, depthTest: false, depthWrite: false, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide,
    });
    this.cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.mat);
    this.flat = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), this.flatMat);
    this.cube.renderOrder = 900;
    this.flat.renderOrder = 900;
    this.cube.frustumCulled = false;
    this.flat.frustumCulled = false;
    this.group.add(this.cube, this.flat);
    this.group.visible = false;
  }

  private setBlock(id: number): void {
    this.id = id;
    const isFlat = CROSS.has(id) || tileOfFace(id, 3) === undefined;
    this.isFlat = isFlat;
    this.cube.visible = !isFlat;
    this.flat.visible = isFlat;
    if (isFlat) {
      const [u0, v0, u1, v1] = atlasUV(tileOfFace(id, 0));
      const uv = this.flat.geometry.getAttribute("uv") as THREE.BufferAttribute;
      uv.setXY(0, u0, v1);
      uv.setXY(1, u1, v1);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u1, v0);
      uv.needsUpdate = true;
    } else {
      const uv = this.cube.geometry.getAttribute("uv") as THREE.BufferAttribute;
      for (let f = 0; f < 6; f++) {
        const [u0, v0, u1, v1] = atlasUV(tileOfFace(id, BOX_TO_WORLD_FACE[f]));
        uv.setXY(f * 4, u0, v1);
        uv.setXY(f * 4 + 1, u1, v1);
        uv.setXY(f * 4 + 2, u0, v0);
        uv.setXY(f * 4 + 3, u1, v0);
      }
      uv.needsUpdate = true;
    }
  }

  /** A little punch forward: call when the player breaks, places or uses. */
  swingNow(): void {
    this.swing = 1;
  }

  update(dt: number, show: boolean, id: number, atlas: THREE.Texture | null, aspect: number, fov: number, bob: number, small: boolean): void {
    this.group.visible = show && atlas !== null;
    if (!this.group.visible) return;
    if (this.mat.map !== atlas) {
      this.mat.map = atlas;
      this.flatMat.map = atlas;
      this.mat.needsUpdate = true;
      this.flatMat.needsUpdate = true;
    }
    if (this.id < 0) this.setBlock(id);
    else if (id !== this.id && id !== this.pending) this.pending = id;
    // swapping blocks: dip out of view, change, pop back up
    if (this.pending >= 0) {
      this.dip = Math.min(1, this.dip + dt * 9);
      if (this.dip >= 1) {
        this.setBlock(this.pending);
        this.pending = -1;
      }
    } else this.dip = Math.max(0, this.dip - dt * 7);
    this.swing = Math.max(0, this.swing - dt * 4.2);
    const sw = Math.sin((1 - this.swing) * Math.PI) * (this.swing > 0 ? 1 : 0);

    const hh = Math.tan((fov * Math.PI) / 360); // half view height at distance 1
    const hw = hh * aspect;
    const d = 1.15;
    const s = small ? 0.27 : 0.33;
    const x = Math.min(hw * d * 0.66, hh * d * 1.25);
    this.group.position.set(
      x - sw * 0.16,
      -hh * d * (small ? 0.5 : 0.62) + Math.sin(bob) * 0.018 - this.dip * 0.6 - sw * 0.05,
      -d - sw * 0.28
    );
    // A cube reads best turned three-quarters; a flat picture (flower, ladder)
    // has to face the camera or it shrinks to a sliver.
    this.group.rotation.set(0.22 - sw * 0.9, (this.isFlat ? -0.3 : 0.72) + Math.cos(bob * 0.5) * 0.02, 0.06);
    const squash = 1 + sw * 0.12;
    this.group.scale.set(s * squash, s / squash, s * squash);
  }
}

// ------------------------------------------------------------------------
// blob shadows — one instanced draw call of soft plum circles
// ------------------------------------------------------------------------
export class BlobShadows {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  static readonly MAX = 28;

  constructor() {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    const ink = isDark() ? "8,10,18" : "90,62,122";
    gr.addColorStop(0, `rgba(${ink},0.55)`);
    gr.addColorStop(0.55, `rgba(${ink},0.3)`);
    gr.addColorStop(1, `rgba(${ink},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      }),
      BlobShadows.MAX
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 2;
  }

  begin(): void {
    this.n = 0;
  }

  add(x: number, y: number, z: number, size: number): void {
    if (this.n >= BlobShadows.MAX) return;
    this.m.makeScale(size, 1, size);
    this.m.setPosition(x, y, z);
    this.mesh.setMatrixAt(this.n++, this.m);
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------------
// treasure beacon: a warm glow with slowly turning rays
// ------------------------------------------------------------------------
export class Beacon {
  readonly group = new THREE.Group();
  private glow: THREE.Sprite;
  private rays: THREE.Sprite;
  private amt = 0;
  private time = 0;

  constructor() {
    const mk = (draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      g.translate(64, 64);
      draw(g);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const glowTex = mk((g) => {
      const gr = g.createRadialGradient(0, 0, 2, 0, 0, 62);
      gr.addColorStop(0, "rgba(255,252,224,0.95)");
      gr.addColorStop(0.3, "rgba(255,214,120,0.6)");
      const rim = isDark() ? "255,170,60" : "255,158,203";
      gr.addColorStop(0.65, `rgba(${rim},0.22)`);
      gr.addColorStop(1, `rgba(${rim},0)`);
      g.fillStyle = gr;
      g.fillRect(-64, -64, 128, 128);
    });
    const rayTex = mk((g) => {
      for (let i = 0; i < 10; i++) {
        g.rotate((Math.PI * 2) / 10);
        const gr = g.createLinearGradient(0, 0, 0, -62);
        gr.addColorStop(0, "rgba(255,244,190,0.75)");
        gr.addColorStop(1, isDark() ? "rgba(255,196,90,0)" : "rgba(255,200,220,0)");
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(-2, -8);
        g.quadraticCurveTo(-9 - (i % 2) * 3, -40, 0, -62 + (i % 2) * 14);
        g.quadraticCurveTo(9 + (i % 2) * 3, -40, 2, -8);
        g.fill();
      }
    });
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 }));
    this.rays = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: rayTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending })
    );
    this.group.add(this.rays, this.glow);
    this.group.visible = false;
  }

  update(dt: number, show: boolean): void {
    this.time += dt;
    this.amt += ((show ? 1 : 0) - this.amt) * Math.min(1, dt * 3);
    this.group.visible = this.amt > 0.02;
    if (!this.group.visible) return;
    const t = this.time;
    const breathe = 1 + Math.sin(t * 2.6) * 0.1;
    this.glow.scale.setScalar(2.7 * breathe);
    this.rays.scale.setScalar(4.4 * (1 + Math.sin(t * 1.7 + 1) * 0.08));
    (this.rays.material as THREE.SpriteMaterial).rotation = t * 0.35;
    (this.glow.material as THREE.SpriteMaterial).opacity = this.amt * 0.9;
    (this.rays.material as THREE.SpriteMaterial).opacity = this.amt * 0.55;
  }
}
