import * as THREE from "three";
import { TILE, tileFor, simpleTile, B, CROSS } from "./blocks";
import { isDark } from "./theme";
import { DARK_PX, paintDarkTile, darkTileWraps } from "./texturesDark";

// ---------- procedural soft-painted tiles (all original art) ----------
// Every tile is painted in software into a float buffer from smooth shapes
// (signed-distance blobs, gradients, tileable noise) — no pixel speckle. Tiles
// are drawn in a 16x16 "design unit" space and rasterised at TILE_PX.

function makeRnd(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const TILE_PX = 64;
const DU = 16;
const K = TILE_PX / DU;

type RGB = readonly [number, number, number];
type ColFn = (x: number, y: number) => RGB;
type Sd = (x: number, y: number) => number;

const hxCache = new Map<string, RGB>();
const hx = (h: string): RGB => {
  let c = hxCache.get(h);
  if (!c) {
    const n = parseInt(h.slice(1), 16);
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    hxCache.set(h, c);
  }
  return c;
};
const mix = (a: RGB, b: RGB, t: number): RGB => {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;
/** shortest distance between two coordinates on the wrapping 16-unit tile */
const wd = (d: number) => {
  d = Math.abs(d) % DU;
  return d > DU / 2 ? DU - d : d;
};

// shared cotton-candy palette
const C = {
  white: hx("#ffffff"), cream: hx("#fff8fc"), vanilla: hx("#fff1cc"),
  pink: hx("#ff9ecb"), pinkD: hx("#ff6fae"), pinkL: hx("#ffc7e2"),
  blue: hx("#8fd3ff"), blueD: hx("#4aa8ee"), blueL: hx("#c4e8ff"),
  mint: hx("#9eecc4"), mintD: hx("#36b884"), mintM: hx("#5fd3a0"), mintL: hx("#c6f7dd"),
  lav: hx("#c9b3ff"), lavD: hx("#9b7bf0"), lavL: hx("#e4d9ff"),
  lemon: hx("#fff3a6"), sun: hx("#ffc857"), sunD: hx("#f5a83a"), peach: hx("#ffc6a8"),
  ink: hx("#5a3e7a"), shade: hx("#9d7fc4"),
};

// ---- shapes (signed distance, in design units) ----
const circ = (cx: number, cy: number, r: number): Sd => (x, y) => Math.hypot(x - cx, y - cy) - r;
const wcirc = (cx: number, cy: number, r: number): Sd => (x, y) => Math.hypot(wd(x - cx), wd(y - cy)) - r;
const rbox = (cx: number, cy: number, hw: number, hh: number, r: number): Sd => (x, y) => {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
};
const wbox = (cx: number, cy: number, hw: number, hh: number, r: number): Sd => (x, y) => {
  const dx = wd(x - cx) - hw + r;
  const dy = wd(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
};
const seg = (ax: number, ay: number, bx: number, by: number, w: number): Sd => {
  const ex = bx - ax;
  const ey = by - ay;
  const l2 = ex * ex + ey * ey || 1;
  return (x, y) => {
    const t = clamp01(((x - ax) * ex + (y - ay) * ey) / l2);
    return Math.hypot(x - ax - ex * t, y - ay - ey * t) - w;
  };
};
/** rotated ellipse (approximate distance, fine for anti-aliasing) */
const ell = (cx: number, cy: number, rx: number, ry: number, ang = 0): Sd => {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const m = Math.min(rx, ry);
  return (x, y) => {
    const px = (x - cx) * ca + (y - cy) * sa;
    const py = -(x - cx) * sa + (y - cy) * ca;
    return (Math.hypot(px / rx, py / ry) - 1) * m;
  };
};
const heart = (cx: number, cy: number, s: number): Sd => {
  const a = s * 0.62;
  const o = a / (2 * Math.SQRT2);
  const c1 = circ(cx - o, cy - o, a / 2);
  const c2 = circ(cx + o, cy - o, a / 2);
  return (x, y) => {
    const px = ((x - cx) + (y - cy)) / Math.SQRT2;
    const py = ((y - cy) - (x - cx)) / Math.SQRT2;
    const d = Math.max(Math.abs(px), Math.abs(py)) - a / 2;
    return Math.min(d, c1(x, y), c2(x, y));
  };
};
/** chubby rounded star / blossom outline with n points */
const star = (cx: number, cy: number, r: number, n = 5, depth = 0.36, rot = -Math.PI / 2): Sd => (x, y) => {
  const dx = x - cx;
  const dy = y - cy;
  const a = Math.atan2(dy, dx) - rot;
  return Math.hypot(dx, dy) - r * (1 - depth + depth * Math.cos(a * n));
};
/** four-point sparkle */
const spark = (cx: number, cy: number, r: number): Sd => (x, y) => {
  const s = Math.sqrt(wd(x - cx)) + Math.sqrt(wd(y - cy));
  return (s * s - r) * 0.5;
};
const union = (...f: Sd[]): Sd => (x, y) => {
  let d = Infinity;
  for (let i = 0; i < f.length; i++) d = Math.min(d, f[i](x, y));
  return d;
};
const inter = (a: Sd, b: Sd): Sd => (x, y) => Math.max(a(x, y), b(x, y));
const grow = (a: Sd, by: number): Sd => (x, y) => a(x, y) - by;

// ---- tileable value noise ----
function ihash(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function pnoise(x: number, y: number, cells: number, seed: number): number {
  const fx = (x / DU) * cells;
  const fy = (y / DU) * cells;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const u = tx * tx * (3 - 2 * tx);
  const v = ty * ty * (3 - 2 * ty);
  const xa = ((x0 % cells) + cells) % cells;
  const ya = ((y0 % cells) + cells) % cells;
  const xb = (xa + 1) % cells;
  const yb = (ya + 1) % cells;
  const a = ihash(xa, ya, seed);
  const b = ihash(xb, ya, seed);
  const c = ihash(xa, yb, seed);
  const d = ihash(xb, yb, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** soft hand-painted blotches of a light and a deep tone over a base colour */
const blot = (base: RGB, light: RGB, deep: RGB, cells: number, seed: number, amt = 1): ColFn => (x, y) => {
  const n = pnoise(x, y, cells, seed) * 0.62 + pnoise(x, y, cells * 2, seed + 7) * 0.38;
  const t = (n - 0.5) * 2.4 * amt;
  return t > 0 ? mix(base, light, t) : mix(base, deep, -t);
};

class Tile {
  /** RGBA, 0..1, row 0 = top of the tile */
  d = new Float32Array(TILE_PX * TILE_PX * 4);

  fill(c: RGB | ColFn): this {
    const d = this.d;
    const fn = typeof c === "function" ? c : null;
    for (let py = 0, i = 0; py < TILE_PX; py++)
      for (let px = 0; px < TILE_PX; px++, i += 4) {
        const col = fn ? fn((px + 0.5) / K, (py + 0.5) / K) : (c as RGB);
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 1;
      }
    return this;
  }

  /**
   * Visit the pixels a shape can touch. Shapes are (near enough) distance
   * fields, so an 8px block whose centre is far outside can be skipped whole —
   * this keeps painting the atlas to a blink even on a tablet.
   */
  private scan(sd: Sd, soft: number, fn: (i: number, x: number, y: number, dist: number) => void): void {
    const BS = 8;
    const reach = (BS / K) * 0.7072 * 1.5 + 0.4 + soft;
    for (let by = 0; by < TILE_PX; by += BS)
      for (let bx = 0; bx < TILE_PX; bx += BS) {
        if (sd((bx + BS / 2) / K, (by + BS / 2) / K) > reach) continue;
        for (let py = by; py < by + BS; py++) {
          const y = (py + 0.5) / K;
          for (let px = bx, i = (py * TILE_PX + bx) * 4; px < bx + BS; px++, i += 4) {
            const x = (px + 0.5) / K;
            const dist = sd(x, y);
            if (dist < soft) fn(i, x, y, dist);
          }
        }
      }
  }

  /** paint a shape "over" what is there, anti-aliased; soft widens the edge blur */
  paint(sd: Sd, c: RGB | ColFn, alpha = 1, soft = 0.16): this {
    const d = this.d;
    const fn = typeof c === "function" ? c : null;
    this.scan(sd, soft, (i, x, y, dist) => {
      const sa = clamp01(0.5 - dist / (2 * soft)) * alpha;
      if (sa <= 0) return;
      const col = fn ? fn(x, y) : (c as RGB);
      const da = d[i + 3];
      const oa = sa + da * (1 - sa);
      const k = (da * (1 - sa)) / oa;
      d[i] = col[0] * (1 - k) + d[i] * k;
      d[i + 1] = col[1] * (1 - k) + d[i + 1] * k;
      d[i + 2] = col[2] * (1 - k) + d[i + 2] * k;
      d[i + 3] = oa;
    });
    return this;
  }

  /** lighten (amt > 0, toward white) or shade (amt < 0, toward plum) inside a shape; keeps alpha */
  tone(sd: Sd, amt: number, soft = 0.3): this {
    const d = this.d;
    this.scan(sd, soft, (i, _x, _y, dist) => toneAt(d, i, clamp01(0.5 - dist / (2 * soft)) * amt));
    return this;
  }

  /** tone by an arbitrary field: f returns -1..1 */
  field(f: (x: number, y: number) => number): this {
    const d = this.d;
    for (let py = 0, i = 0; py < TILE_PX; py++)
      for (let px = 0; px < TILE_PX; px++, i += 4) toneAt(d, i, f((px + 0.5) / K, (py + 0.5) / K));
    return this;
  }

  /**
   * A rounded lump with its own soft light (top-left) and shade (bottom-right):
   * pebbles, bricks, nuggets, pillows. Wraps around the tile.
   */
  lump(cx: number, cy: number, hw: number, hh: number, r: number, col: RGB, depth = 0.22, alpha = 1): this {
    const sd = wbox(cx, cy, hw, hh, r);
    const light = mix(col, C.white, depth * 1.5);
    const deep = mix(col, C.shade, depth);
    this.paint(sd, (x, y) => {
      let dx = x - cx;
      let dy = y - cy;
      if (dx > DU / 2) dx -= DU; else if (dx < -DU / 2) dx += DU;
      if (dy > DU / 2) dy -= DU; else if (dy < -DU / 2) dy += DU;
      const t = (dx / hw) * 0.45 + (dy / hh) * 0.75;
      return t < 0 ? mix(col, light, -t) : mix(col, deep, t);
    }, alpha);
    return this;
  }

  /** the marshmallow bevel: soft light along the top/left edge, lavender shade bottom/right */
  puff(s: number): this {
    if (s <= 0) return this;
    const d = this.d;
    const f = (dist: number, w: number) => {
      const t = 1 - dist / w;
      return t <= 0 ? 0 : t * t;
    };
    for (let py = 0, i = 0; py < TILE_PX; py++)
      for (let px = 0; px < TILE_PX; px++, i += 4) {
        const x = (px + 0.5) / K;
        const y = (py + 0.5) / K;
        const hl = Math.max(f(y, 2.6), f(x, 2.6) * 0.7);
        const sh = Math.max(f(DU - y, 2.8), f(DU - x, 2.8) * 0.7);
        if (d[i + 3] <= 0) continue;
        toneAt(d, i, hl * 0.5 * s);
        toneAt(d, i, -sh * 0.34 * s);
      }
    return this;
  }
}

function toneAt(d: Float32Array, i: number, a: number): void {
  if (a > 0) {
    d[i] += (1 - d[i]) * a;
    d[i + 1] += (1 - d[i + 1]) * a;
    d[i + 2] += (1 - d[i + 2]) * a;
  } else if (a < 0) {
    // shadows lean lavender, never grey
    d[i] *= 1 + a * 0.42;
    d[i + 1] *= 1 + a * 0.52;
    d[i + 2] *= 1 + a * 0.2;
  }
}

type Painter = (t: Tile, rnd: () => number) => void;
interface TileDef {
  paint: Painter;
  /** the tile repeats seamlessly, so its atlas padding wraps */
  wrap?: boolean;
  /** strength of the puffy-cube bevel */
  puff?: number;
}

// ---- shared ingredients ----
const GRASS_COL = blot(hx("#8fe8b9"), hx("#b9f6d4"), hx("#70dba6"), 2, 11, 0.5);
const DIRT_COL = blot(hx("#f6bca2"), hx("#fdd3b8"), hx("#eba693"), 3, 21);
const STONE_COL = blot(hx("#c5bbe6"), hx("#d9d0f3"), hx("#afa4d8"), 3, 31);
const SNOW_COL = blot(hx("#ffffff"), hx("#ffffff"), hx("#e6ebff"), 2, 61, 0.8);

function paintDirt(t: Tile, rnd: () => number): void {
  t.fill(DIRT_COL);
  for (let i = 0; i < 5; i++) {
    const x = rnd() * 16;
    const y = rnd() * 16;
    const r = 0.55 + rnd() * 0.4;
    t.lump(x, y, r, r, r, hx("#e98aa0"), 0.25, 0.9);
  }
  for (let i = 0; i < 7; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 0.22 + rnd() * 0.16), hx("#fff2df"), 0.9);
}

function paintStone(t: Tile, rnd: () => number): void {
  t.fill(STONE_COL);
  for (let i = 0; i < 3; i++) t.tone(wcirc(rnd() * 16, rnd() * 16, 1.6 + rnd() * 1.4), 0.16, 1.4);
  for (let i = 0; i < 2; i++) t.tone(wcirc(rnd() * 16, rnd() * 16, 1.4 + rnd()), -0.14, 1.4);
  for (let i = 0; i < 4; i++) t.paint(spark(1.5 + rnd() * 13, 1.5 + rnd() * 13, 0.7 + rnd() * 0.7), C.white, 0.95, 0.12);
}

/** icing dripping over the top of a side face: 4 round lobes of differing length */
function drips(base: number, amps: number[]): (x: number, y: number) => number {
  return (x, y) => {
    const lobe = Math.floor((((x % DU) + DU) % DU) / 4) % 4;
    const edge = base + amps[lobe] * Math.pow(Math.abs(Math.sin((Math.PI * x) / 4)), 0.7);
    return y - edge;
  };
}

function frosted(col: ColFn, base: number, amps: number[]): Painter {
  return (t, rnd) => {
    paintDirt(t, rnd);
    const d = drips(base, amps);
    t.tone((x, y) => d(x, y - 0.75), -0.3, 0.7); // soft shadow under the icing
    t.paint(d, col);
    t.tone((x, y) => Math.abs(d(x, y) + 0.55) - 0.22, 0.4, 0.3); // glossy rim
    t.tone((_x, y) => y - 0.9, 0.3, 0.8);
  };
}

function ore(kind: "coal" | "iron" | "gold" | "gem"): Painter {
  return (t, rnd) => {
    paintStone(t, rnd);
    const spots: [number, number, number][] = [[4, 4.2, 1.5], [11.6, 3.6, 1.25], [7.8, 8.6, 1.6], [3.6, 12.2, 1.2], [12.2, 12, 1.45]];
    for (const [x, y, r] of spots) {
      t.tone(wcirc(x + 0.25, y + 0.35, r + 0.25), -0.35, 0.5);
      if (kind === "coal") t.lump(x, y, r, r, r, hx("#6b4f8f"), 0.3);
      else if (kind === "iron") t.lump(x, y, r, r * 0.9, r * 0.55, hx("#ffb39a"), 0.3);
      else if (kind === "gold") t.lump(x, y, r, r, r * 0.8, hx("#ffcf4d"), 0.3);
      else {
        t.paint((px, py) => Math.abs(px - x) + Math.abs(py - y) * 0.85 - r * 1.1, (px, py) =>
          mix(hx("#ff8cc6"), hx("#ff4f9f"), clamp01(0.5 + (px - x + (py - y)) / (r * 2.2))));
      }
      t.paint(circ(x - r * 0.35, y - r * 0.38, r * 0.24), C.white, 0.9);
    }
  };
}

/** cotton-candy fluff: overlapping soft puffs, each lit from the top-left */
function fluff(base: string, light: string, deep: string, seed: number): Painter {
  const b = hx(base);
  const l = hx(light);
  const dp = hx(deep);
  return (t, rnd) => {
    t.fill(blot(b, l, dp, 2, seed, 0.5));
    // a few big, pillowy puffs — soft edges so it reads as spun sugar, not scales
    for (let i = 0; i < 6; i++) {
      const cx = rnd() * 16;
      const cy = rnd() * 16;
      const r = 3.1 + rnd() * 1.7;
      t.paint(wcirc(cx + 0.6, cy + 0.8, r), dp, 0.3, 1.3);
      t.paint(wcirc(cx, cy, r), (x, y) => {
        const q = Math.hypot(wd(x - cx + r * 0.3), wd(y - cy + r * 0.35)) / (r * 1.3);
        return mix(l, b, clamp01(q * q * 1.1));
      }, 0.72, 1.1);
    }
    for (let i = 0; i < 4; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 0.26), C.white, 0.85);
  };
}

function facets(cols: string[], seed: number): Painter {
  const pal = cols.map(hx);
  return (t, rnd) => {
    const P = DU / 3;
    t.fill((x, y) => {
      const a = Math.floor((x + y) / P) % 6;
      const bq = Math.floor((x - y + DU * 4) / P) % 6;
      const c = pal[Math.floor(ihash(a % 3, bq % 3, seed) * pal.length)];
      const fa = ((x + y) / P) % 1;
      const fb = ((x - y + DU * 4) / P) % 1;
      const edge = Math.min(fa, 1 - fa, fb, 1 - fb);
      return mix(mix(c, C.white, 0.55), c, sstep(0, 0.16, edge));
    });
    for (let i = 0; i < 4; i++) t.paint(spark(2 + rnd() * 12, 2 + rnd() * 12, 1 + rnd() * 0.9), C.white, 0.95, 0.12);
  };
}

function flower(petal: string, petalLight: string, center: string, n = 5): Painter {
  const p = hx(petal);
  const pl = hx(petalLight);
  const pd = mix(p, C.shade, 0.22);
  const ce = hx(center);
  return (t) => {
    const stem = hx("#4fcf97");
    t.paint(union(seg(8, 15.7, 7.6, 11.5, 0.5), seg(7.6, 11.5, 8, 7.5, 0.5)), (x) => mix(hx("#74e0ad"), stem, clamp01((x - 7.2) * 1.2)));
    t.paint(ell(5.5, 12.2, 2.2, 1.05, 0.5), (_x, y) => mix(C.mint, C.mintM, clamp01((y - 11.4) / 1.6)));
    t.paint(ell(10.3, 10.6, 2.1, 1.0, -0.55), (_x, y) => mix(C.mint, C.mintM, clamp01((y - 9.8) / 1.6)));
    const cx = 8;
    const cy = 5.5;
    const petals: Sd[] = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * TAU) / n;
      petals.push(circ(cx + Math.cos(a) * 2.75, cy + Math.sin(a) * 2.75, n > 5 ? 1.95 : 2.3));
    }
    const all = union(...petals, circ(cx, cy, 2.4));
    t.paint(grow(all, 0.3), pd);
    t.paint(all, (x, y) => mix(pl, p, clamp01(Math.hypot(x - cx + 1.2, y - cy + 1.6) / 5.2)));
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * TAU) / n;
      t.tone(circ(cx + Math.cos(a) * 3.1 - 0.4, cy + Math.sin(a) * 3.1 - 0.5, 0.75), 0.35, 0.5);
    }
    t.paint(circ(cx, cy, 1.95), mix(ce, C.shade, 0.25));
    t.paint(circ(cx, cy, 1.65), (x, y) => mix(mix(ce, C.white, 0.5), ce, clamp01(Math.hypot(x - cx + 0.6, y - cy + 0.6) / 1.9)));
    t.paint(circ(cx - 0.55, cy - 0.6, 0.42), C.white, 0.9);
  };
}

function stalk(t: Tile, x: number, top: number, lean: number, col: RGB, w = 0.42): void {
  t.paint(union(seg(x, 15.8, x + lean * 0.4, (15.8 + top) / 2, w), seg(x + lean * 0.4, (15.8 + top) / 2, x + lean, top, w)), col);
}

const P: Record<number, TileDef> = {
  [TILE.GRASS_TOP]: {
    wrap: true,
    paint: (t, rnd) => {
      t.fill(GRASS_COL);
      for (let i = 0; i < 7; i++) {
        const x = rnd() * 16;
        const y = rnd() * 16;
        t.paint(union(wcirc(x, y, 0.28), wcirc(x + 0.35, y - 0.5, 0.24), wcirc(x - 0.35, y - 0.45, 0.22)), hx("#c9fae0"), 0.8, 0.2);
      }
      const sprinkles = [C.pink, C.lemon, C.white, C.lav, C.blue, C.pinkL, C.white, C.lemon, C.pink, C.lavL];
      for (let i = 0; i < sprinkles.length; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 0.3 + rnd() * 0.14), sprinkles[i], 0.95);
    },
  },
  [TILE.GRASS_SIDE]: { wrap: true, puff: 0.2, paint: frosted(GRASS_COL, 2.5, [1.7, 2.7, 1.3, 2.2]) },
  [TILE.DIRT]: { wrap: true, puff: 0.22, paint: paintDirt },
  [TILE.STONE]: { wrap: true, puff: 0.28, paint: paintStone },
  [TILE.SAND]: {
    wrap: true,
    paint: (t, rnd) => {
      t.fill(blot(hx("#fff0c8"), hx("#fff9e6"), hx("#fbe2ae"), 2, 41, 0.8));
      t.field((x, y) => {
        const s = Math.sin(((y + 0.9 * Math.sin((x / DU) * TAU)) / DU) * TAU * 3);
        return s > 0 ? s * s * 0.13 : -s * s * 0.04;
      });
      for (let i = 0; i < 6; i++) t.paint(spark(rnd() * 16, rnd() * 16, 0.5 + rnd() * 0.4), C.white, 0.95, 0.12);
      for (let i = 0; i < 4; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 0.24), hx("#ffc9a3"), 0.8);
    },
  },
  [TILE.LOG_SIDE]: {
    wrap: true,
    puff: 0.25,
    paint: (t) => {
      const cream = hx("#fff0dc");
      const peach = hx("#ffcfae");
      const pk = hx("#ffb5d3");
      t.fill((x, y) => {
        const w = 0.55 * Math.sin((y / DU) * TAU) + 0.3 * Math.sin((y / DU) * TAU * 2 + 1.3);
        const s = Math.sin(((x + w) / DU) * TAU * 4);
        const s2 = Math.sin(((x + w * 1.4) / DU) * TAU * 2 + 0.8);
        return mix(mix(cream, peach, sstep(-0.1, 0.9, s)), pk, sstep(0.72, 1, s2) * 0.75);
      });
    },
  },
  [TILE.LOG_TOP]: {
    puff: 0.3,
    paint: (t) => {
      t.fill((x, y) => mix(hx("#ffc7a6"), hx("#f6a98e"), clamp01((x + y) / 32)));
      t.paint(rbox(8, 8, 6.7, 6.7, 3.6), (x, y) => {
        const r = Math.hypot(x - 8, y - 8) + 0.35 * Math.sin(Math.atan2(y - 8, x - 8) * 3);
        return mix(hx("#fff3e0"), hx("#ffd5b4"), sstep(-0.3, 0.8, Math.sin(r * 2.5)));
      });
      t.paint(heart(8, 8.3, 2.6), hx("#ff9ecb"));
    },
  },
  [TILE.LEAVES]: { wrap: true, paint: fluff("#8fe9bc", "#cdfbe2", "#5fd6a3", 71) },
  [TILE.LEAVES_PINK]: { wrap: true, paint: fluff("#ffa3d0", "#ffd9ec", "#fb78b9", 72) },
  [TILE.LEAVES_BLUE]: { wrap: true, paint: fluff("#95d6ff", "#d6f0ff", "#64b9f7", 73) },
  [TILE.LEAVES_LAV]: { wrap: true, paint: fluff("#c8b2ff", "#e9dfff", "#a88cf5", 74) },
  [TILE.WATER]: {
    wrap: true,
    paint: (t, rnd) => {
      t.fill(blot(hx("#7fe6ea"), hx("#a8f3f1"), hx("#62d6e4"), 2, 81, 0.8));
      t.field((x, y) => {
        const s = Math.sin(((y + 1.3 * Math.sin((x / DU) * TAU + 0.6)) / DU) * TAU * 3);
        return sstep(0.72, 1, s) * 0.38;
      });
      for (let i = 0; i < 3; i++) t.paint(spark(rnd() * 16, rnd() * 16, 0.8), C.white, 0.9, 0.12);
    },
  },
  [TILE.PLANK]: {
    puff: 0.45,
    paint: (t) => {
      const boards = ["#ffdcb6", "#ffd2a6", "#ffe3c3", "#ffd7ad"].map(hx);
      const joints = [5.2, 12.4, 3.1, 10.3];
      t.fill((x, y) => {
        const b = Math.floor(y / 4) % 4;
        const v = (y % 4) / 4;
        let c = mix(boards[b], hx("#fff1dc"), 0.35 * sstep(0.35, 0, v));
        c = mix(c, hx("#f6b592"), 0.25 * (0.5 + 0.5 * Math.sin(x * 1.9 + b * 2.1 + Math.sin(y * 2.2) * 0.6)) * sstep(0.2, 0.6, v));
        const g = Math.max(sstep(0.84, 0.97, v), sstep(0.28, 0.1, Math.abs(x - joints[b])));
        return mix(c, hx("#ec9f86"), g * 0.9);
      });
      for (let b = 0; b < 4; b++) {
        t.paint(circ(joints[b] - 1.1, b * 4 + 1.9, 0.3), hx("#e98f7f"));
        t.paint(circ(joints[b] + 1.1, b * 4 + 1.9, 0.3), hx("#e98f7f"));
      }
    },
  },
  [TILE.COBBLE]: {
    wrap: true,
    puff: 0.25,
    paint: (t) => {
      t.fill(hx("#a094cf"));
      const cols = ["#d3caf0", "#e8cdec", "#c6d4f4", "#dcd4f6", "#cdbfee"].map(hx);
      const rows: [number, number][][] = [
        [[2.5, 2.2], [8, 2.9], [13.5, 2.2]],
        [[0, 2.5], [5.4, 2.4], [10.8, 2.5]],
        [[3.2, 2.9], [8.9, 2.3], [13.8, 2.1]],
        [[1, 2.2], [6.2, 2.6], [11.8, 2.6]],
      ];
      rows.forEach((row, r) =>
        row.forEach(([cx, hw], i) => {
          t.lump(cx, r * 4 + 2, hw - 0.1, 1.72, 1.25, cols[(r * 2 + i) % cols.length], 0.24);
          t.paint(wcirc(cx - hw * 0.45, r * 4 + 1.25, 0.3), C.white, 0.7);
        })
      );
    },
  },
  [TILE.GLASS]: {
    paint: (t) => {
      const outer = rbox(8, 8, 8, 8, 1.6);
      const inner = rbox(8, 8, 6.75, 6.75, 1.2);
      t.paint((x, y) => Math.max(outer(x, y), -inner(x, y)), (x, y) => mix(hx("#f1fbff"), hx("#c3e6ff"), clamp01((x + y) / 30)));
      t.paint(seg(3.6, 6.6, 6.6, 3.6, 0.42), C.white);
      t.paint(seg(4.6, 9.4, 9.4, 4.6, 0.26), C.white);
      t.paint(spark(11.6, 11.4, 1.1), C.white, 1, 0.12);
    },
  },
  [TILE.SNOW]: {
    wrap: true,
    paint: (t, rnd) => {
      t.fill(SNOW_COL);
      for (let i = 0; i < 4; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 1.8 + rnd()), hx("#ffeaf4"), 0.5, 1.6);
      for (let i = 0; i < 5; i++) t.paint(spark(rnd() * 16, rnd() * 16, 0.6 + rnd() * 0.4), hx("#bfe4ff"), 0.9, 0.12);
    },
  },
  [TILE.SNOW_SIDE]: { wrap: true, puff: 0.2, paint: frosted(SNOW_COL, 3.2, [2.6, 1.6, 3.0, 1.9]) },
  [TILE.BRICK]: {
    wrap: true,
    puff: 0.3,
    paint: (t) => {
      t.fill(hx("#fff0e2"));
      const cols = ["#ff9fb6", "#ffab9f", "#ff93ad", "#ffb3bd"].map(hx);
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < 2; i++) {
          const cx = (r % 2 === 0 ? 4 : 0) + i * 8;
          t.lump(cx, r * 4 + 2, 3.62, 1.66, 0.7, cols[(r + i * 3) % 4], 0.2);
          t.paint(wbox(cx - 0.6, r * 4 + 1.05, 2.2, 0.16, 0.16), C.white, 0.45);
        }
    },
  },
  [TILE.BEDROCK]: {
    wrap: true,
    puff: 0.35,
    paint: (t, rnd) => {
      t.fill(blot(hx("#8873b8"), hx("#9f8dcb"), hx("#725f9f"), 3, 51));
      for (let i = 0; i < 6; i++) {
        const r = 1 + rnd() * 1.2;
        t.lump(rnd() * 16, rnd() * 16, r * 1.2, r, r * 0.6, hx("#7763a6"), 0.3, 0.9);
      }
      for (let i = 0; i < 5; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 0.25), hx("#c9b3ff"), 0.9);
    },
  },
  [TILE.COAL]: { puff: 0.28, paint: ore("coal") },
  [TILE.IRON]: { puff: 0.28, paint: ore("iron") },
  [TILE.GOLDORE]: { puff: 0.28, paint: ore("gold") },
  [TILE.GEM]: { puff: 0.28, paint: ore("gem") },
  [TILE.GOLD]: {
    puff: 0.9,
    paint: (t) => {
      t.fill((x, y) => mix(hx("#ffe27a"), hx("#ffc23f"), clamp01((x + y) / 30)));
      t.field((x, y) => sstep(1.6, 0.4, Math.abs(x + y - 11)) * 0.4 + sstep(0.7, 0.1, Math.abs(x + y - 15)) * 0.3);
      t.paint(star(8.25, 8.6, 4.3, 5, 0.3), hx("#f2a530"), 0.8);
      t.paint(star(8, 8.2, 4.1, 5, 0.3), (x, y) => mix(hx("#fff3b8"), hx("#ffd04d"), clamp01((x + y - 8) / 12)));
    },
  },
  [TILE.CHEST_FRONT]: { puff: 0.7, paint: (t) => chest(t, "front") },
  [TILE.CHEST_SIDE]: { puff: 0.7, paint: (t) => chest(t, "side") },
  [TILE.CHEST_TOP]: { puff: 0.7, paint: (t) => chest(t, "top") },
  [TILE.LAMP]: {
    puff: 0.35,
    paint: (t) => {
      t.fill((x, y) => {
        const d = Math.hypot(x - 8, y - 8) / 8;
        return d < 0.45 ? mix(hx("#fffef2"), hx("#fff3ae"), d / 0.45) : mix(hx("#fff3ae"), hx("#ffc766"), clamp01((d - 0.45) / 0.8));
      });
      const outer = rbox(8, 8, 8, 8, 1.4);
      const inner = rbox(8, 8, 6.9, 6.9, 2.2);
      t.paint((x, y) => Math.max(outer(x, y), -inner(x, y)), (x, y) => mix(hx("#ffd98a"), hx("#ffae5e"), clamp01((x + y) / 30)));
      t.paint(star(8, 8.3, 4.6, 5, 0.32), C.white, 0.45, 1.2);
      t.paint(star(8, 8.3, 3.7, 5, 0.32), C.white);
    },
  },
  [TILE.CRYSTAL]: { wrap: true, puff: 0.6, paint: facets(["#b99cff", "#cdb8ff", "#e0d2ff", "#dcb4f5", "#c3a6ff"], 91) },
  [TILE.DIAMOND]: { wrap: true, puff: 0.6, paint: facets(["#7fe6f0", "#a2f2f5", "#c9fbfa", "#8fdcff", "#6fd9ea"], 92) },
  [TILE.FLOWER_R]: { paint: flower("#ff5f7e", "#ffa0b2", "#fff0a0", 5) },
  [TILE.FLOWER_Y]: { paint: flower("#ffd447", "#fff2a8", "#ff9d5c", 6) },
  [TILE.FLOWER_P]: { paint: flower("#ff8fc7", "#ffd0e8", "#fff3a6", 5) },
  [TILE.FLOWER_B]: { paint: flower("#6dbdff", "#c0e6ff", "#fff6c4", 6) },
  [TILE.FLOWER_V]: { paint: flower("#a98bf5", "#dccfff", "#ffe98a", 5) },
  [TILE.LADDER]: {
    paint: (t) => {
      for (const y of [2, 6, 10, 14]) {
        t.paint(rbox(8, y + 0.35, 5.4, 0.8, 0.6), hx("#e59f7f"));
        t.paint(rbox(8, y, 5.4, 0.8, 0.6), (_x, yy) => mix(hx("#ffe0bf"), hx("#ffc79c"), clamp01((yy - y + 0.8) / 1.6)));
      }
      for (const x of [3, 13]) {
        t.paint((px) => Math.abs(px - x) - 1.05, (px) => mix(hx("#ffd2ac"), hx("#f0a987"), clamp01((px - x + 1) / 2)));
        t.paint((px) => Math.abs(px - x + 0.45) - 0.2, C.white, 0.45);
      }
    },
  },
  [TILE.FARMLAND_TOP]: {
    wrap: true,
    paint: (t, rnd) => {
      t.fill(blot(hx("#d89683"), hx("#e5a892"), hx("#c98477"), 3, 101, 0.7));
      t.field((x) => {
        const s = Math.sin((x / 4) * TAU);
        return s > 0 ? s * 0.14 : s * 0.2;
      });
      for (let i = 0; i < 6; i++) t.paint(wcirc(rnd() * 16, rnd() * 16, 0.22), hx("#fff0dc"), 0.8);
    },
  },
  [TILE.WHEAT_0]: {
    paint: (t) => {
      for (const x of [4.2, 8, 11.8]) {
        t.paint(seg(x, 15.8, x - 1.1, 12.2, 0.42), C.mintM);
        t.paint(seg(x, 15.8, x + 1.1, 12.6, 0.42), hx("#7fe3b1"));
        t.paint(ell(x - 1.2, 12, 0.75, 0.5, 0.9), C.mint);
        t.paint(ell(x + 1.2, 12.4, 0.75, 0.5, -0.9), C.mintL);
      }
    },
  },
  [TILE.WHEAT_1]: {
    paint: (t) => {
      [3.2, 6.4, 9.6, 12.8].forEach((x, i) => {
        const lean = i % 2 ? 0.5 : -0.5;
        stalk(t, x, 7, lean, i % 2 ? C.mintM : hx("#6fdba8"));
        t.paint(ell(x + lean * 0.4 + 0.9, 11, 1.3, 0.45, -0.7), C.mint);
        t.paint(ell(x + lean, 6, 0.75, 1.7, lean * 0.3), hx("#d9ec84"));
        t.paint(circ(x + lean - 0.2, 5.4, 0.28), hx("#f3fbb8"));
      });
    },
  },
  [TILE.WHEAT_2]: {
    paint: (t) => {
      [2.2, 5.1, 8, 10.9, 13.8].forEach((x, i) => {
        const lean = [-0.5, 0.4, 0, -0.4, 0.5][i];
        stalk(t, x, 6.5, lean, hx("#f0c05a"), 0.36);
        wheatEar(t, x + lean, 4.3, lean * 0.25);
      });
    },
  },
  [TILE.SEED]: {
    paint: (t) => {
      for (const [x, y, a] of [[5.4, 9.2, 0.5], [10.4, 7.6, -0.4], [8.6, 12.2, 0.2]]) {
        t.paint(ell(x + 0.25, y + 0.35, 1.75, 2.5, a), hx("#c98a5e"));
        t.paint(ell(x, y, 1.6, 2.35, a), (px, py) => mix(hx("#ffe2b0"), hx("#e9b176"), clamp01((px - x + (py - y)) / 3 + 0.4)));
        t.paint(ell(x - 0.45, y - 0.8, 0.4, 0.7, a), C.white, 0.7);
      }
    },
  },
  [TILE.WOOL]: { wrap: true, paint: fluff("#fff6f0", "#ffffff", "#f1dcee", 111) },
  [TILE.BREAD]: {
    paint: (t) => {
      const loaf = union(rbox(8, 10.2, 6.4, 3.2, 2.2), ell(8, 8.2, 6.2, 3.9));
      t.paint(grow(loaf, 0.3), hx("#d98e52"));
      t.paint(loaf, (_x, y) => mix(hx("#ffd591"), hx("#eda35c"), sstep(6, 13, y)));
      for (const x of [4.6, 8, 11.4]) t.paint(seg(x - 0.8, 8.6, x + 0.8, 5.9, 0.42), hx("#fff3cf"));
      t.paint(ell(5, 6.4, 1.5, 0.6, -0.4), C.white, 0.55);
    },
  },
  [TILE.APPLE]: {
    paint: (t) => {
      const body = union(circ(6.5, 9.6, 4.3), circ(9.5, 9.6, 4.3));
      t.paint(seg(8, 6, 8.6, 3.2, 0.45), hx("#b9805e"));
      t.paint(ell(10.6, 3.8, 2, 1, -0.5), (_x, y) => mix(C.mint, C.mintM, clamp01((y - 3) / 1.6)));
      t.paint(grow(body, 0.3), hx("#e8456a"));
      t.paint(body, (x, y) => mix(hx("#ff8f9d"), hx("#ff5a78"), clamp01(Math.hypot(x - 5.6, y - 7.2) / 7)));
      t.paint(ell(5.3, 7.5, 1.1, 1.7, 0.5), C.white, 0.75);
    },
  },
  [TILE.EGG]: {
    paint: (t) => {
      const egg: Sd = (x, y) => {
        const ry = y < 9.6 ? 5.9 : 4.6;
        return (Math.hypot((x - 8) / 4.5, (y - 9.6) / ry) - 1) * 4.5;
      };
      t.paint(grow(egg, 0.3), hx("#edc9b4"));
      t.paint(egg, (x, y) => mix(hx("#fffdf5"), hx("#ffe6cf"), clamp01(Math.hypot(x - 6.4, y - 7) / 8)));
      t.paint(ell(6.2, 7, 1, 1.7, 0.4), C.white, 0.9);
    },
  },
  [TILE.MILK]: {
    paint: (t) => {
      const bottle = union(rbox(8, 10.3, 3.7, 5, 1.5), rbox(8, 5, 2, 2, 0.6));
      t.paint(grow(bottle, 0.3), hx("#b9c7f2"));
      t.paint(bottle, (x) => mix(C.white, hx("#e3e9ff"), clamp01((x - 7) / 4)));
      t.paint(inter(bottle, rbox(8, 10.8, 4, 1.7, 0)), (x) => mix(C.blue, hx("#6fc0f7"), clamp01((x - 5) / 6)));
      t.paint(heart(8, 10.9, 2.2), C.white);
      t.paint(rbox(8, 2.9, 2.4, 0.9, 0.6), C.pink);
      t.paint(rbox(5.7, 7.6, 0.32, 1.6, 0.3), C.white, 0.9);
    },
  },
  [TILE.WHEAT]: {
    paint: (t) => {
      const tips: [number, number, number][] = [[4.2, 4.6, -0.45], [8, 3.6, 0], [11.8, 4.6, 0.45]];
      for (const [x, y] of tips) t.paint(seg(8, 14.6, x, y + 2, 0.36), hx("#f0c05a"));
      for (const [x, y, a] of tips) wheatEar(t, x, y, a);
      t.paint(rbox(8, 12, 1.6, 0.7, 0.5), C.pinkD);
      t.paint(ell(6.2, 12.9, 1.3, 0.6, -0.6), C.pink);
      t.paint(ell(9.8, 12.9, 1.3, 0.6, 0.6), C.pink);
    },
  },
  [TILE.BED_TOP]: {
    puff: 0.5,
    paint: (t) => {
      t.fill((_x, y) => mix(hx("#ffa9d3"), hx("#ff8fc4"), clamp01(y / 16)));
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 4; i++) t.paint(heart(2 + i * 4 + (r % 2) * 2, 8.6 + r * 2.6, 1.5), hx("#ffd3e8"), 0.9);
      t.paint(rbox(8, 6.1, 8, 0.55, 0), hx("#ffe3f1"));
      t.paint(rbox(8, 2.7, 9, 3, 0), hx("#fff4e6"));
      t.tone(rbox(8, 3.6, 6.2, 2.3, 1.7), -0.3, 0.5);
      t.lump(8, 3.1, 6.2, 2.2, 1.7, C.white, 0.1);
    },
  },
  [TILE.BED_SIDE]: {
    puff: 0.4,
    paint: (t) => {
      t.fill((_x, y) => mix(hx("#ffe6c8"), hx("#ffd0a8"), clamp01((y - 6) / 10)));
      t.paint(rbox(2, 14, 1.3, 2.6, 0.5), hx("#f2ae8c"));
      t.paint(rbox(14, 14, 1.3, 2.6, 0.5), hx("#f2ae8c"));
      const d = drips(5.2, [1.4, 1.4, 1.4, 1.4]);
      t.tone((x, y) => d(x, y - 0.6), -0.25, 0.6);
      t.paint(d, (_x, y) => mix(hx("#ffb1d7"), hx("#ff8fc4"), clamp01(y / 7)));
      t.paint((_x, y) => Math.abs(y - 1) - 0.3, C.white, 0.45, 0.3);
    },
  },
  [TILE.LOG_CANDY_SIDE]: {
    wrap: true,
    puff: 0.25,
    paint: (t) => {
      t.fill((x, y) => {
        const s = Math.sin(((x + y) / DU) * TAU * 2);
        const s2 = Math.sin(((x + y) / DU) * TAU * 2 + 2.2);
        let c = mix(hx("#fffafc"), hx("#ff8fc0"), sstep(-0.15, 0.15, s));
        c = mix(c, hx("#9fe9ff"), sstep(0.9, 0.98, s2) * 0.9);
        return c;
      });
      t.field((x) => sstep(2.2, 0.2, Math.abs(x - 4.5)) * 0.3 - sstep(11, 16, x) * 0.22 - sstep(3, 0, x) * 0.1);
    },
  },
  [TILE.LOG_CANDY_TOP]: {
    puff: 0.3,
    paint: (t) => {
      t.fill(hx("#ff8fc0"));
      t.paint(rbox(8, 8, 6.8, 6.8, 4), (x, y) => {
        const r = Math.hypot(x - 8, y - 8);
        const a = Math.atan2(y - 8, x - 8);
        return mix(hx("#fffafc"), hx("#ffa6cf"), sstep(-0.2, 0.2, Math.sin(a * 2 + r * 1.15)));
      });
      t.paint(circ(8, 8, 1.1), hx("#ff6fae"));
    },
  },
  [TILE.MUSHROOM]: {
    paint: (t) => {
      t.paint(rbox(8.2, 12.6, 1.9, 3.2, 1.4), hx("#e8c9c4"));
      t.paint(rbox(8, 12.4, 1.8, 3.2, 1.4), (x) => mix(hx("#fffaf0"), hx("#ffe6d6"), clamp01((x - 7) / 2.5)));
      t.paint(circ(7.25, 12.6, 0.3), C.ink);
      t.paint(circ(8.75, 12.6, 0.3), C.ink);
      t.paint(circ(6.7, 13.4, 0.42), C.pink, 0.7);
      t.paint(circ(9.3, 13.4, 0.42), C.pink, 0.7);
      const cap = inter(ell(8, 9.4, 5.6, 5), (_x, y) => y - 10);
      t.paint(grow(cap, 0.3), hx("#f0569f"));
      t.paint(cap, (x, y) => mix(hx("#ffa6d2"), hx("#ff76b6"), clamp01(Math.hypot(x - 6, y - 5.6) / 7)));
      for (const [x, y, r] of [[5.6, 7.4, 0.95], [9.9, 7.9, 0.8], [8, 5.6, 0.62], [3.9, 9, 0.5], [12, 9.1, 0.5]])
        t.paint(inter(circ(x, y, r), cap), hx("#fffaf5"));
    },
  },
  [TILE.LOLLIPOP]: {
    paint: (t) => {
      t.paint(seg(8, 15.7, 8, 9, 0.5), (x) => mix(C.white, hx("#dccfff"), clamp01((x - 7.7) * 1.4)));
      t.paint(ell(6.2, 14.2, 1.7, 0.8, 0.5), C.mint);
      t.paint(ell(9.8, 14.4, 1.7, 0.8, -0.5), C.mintM);
      const cx = 8;
      const cy = 5.6;
      t.paint(circ(cx, cy, 4.75), hx("#f25fa6"));
      t.paint(circ(cx, cy, 4.4), (x, y) => {
        const r = Math.hypot(x - cx, y - cy);
        const a = Math.atan2(y - cy, x - cx);
        const s = Math.sin(a * 2 - r * 1.5);
        return mix(mix(hx("#fffafc"), hx("#ff86bf"), sstep(-0.25, 0.25, s)), hx("#9fe1ff"), sstep(0.86, 0.98, Math.sin(a * 2 - r * 1.5 + 2.6)));
      });
      t.paint(inter((x, y) => Math.abs(Math.hypot(x - cx, y - cy) - 3.3) - 0.38, (x, y) => Math.max(x - 7.2, y - 4.6)), C.white, 0.8);
    },
  },
  [TILE.CACTUS]: {
    paint: (t) => {
      const body = union(
        seg(8, 15.2, 8, 6.4, 2.5),
        seg(5.6, 11.4, 3.7, 11.4, 1.1), seg(3.7, 11.4, 3.7, 8.6, 1.1),
        seg(10.4, 9.8, 12.3, 9.8, 1.1), seg(12.3, 9.8, 12.3, 7.2, 1.1)
      );
      t.paint(grow(body, 0.3), hx("#3fbf8b"));
      t.paint(body, (x, y) => mix(hx("#a4f0cb"), hx("#63d9a5"), clamp01((x - 5 + (y - 6) * 0.25) / 7)));
      t.paint(seg(7, 13.6, 7, 6.6, 0.3), hx("#c9f8e0"), 0.8);
      t.paint(circ(7.1, 9.2, 0.36), C.ink);
      t.paint(circ(9.1, 9.2, 0.36), C.ink);
      t.paint(circ(6.3, 10.1, 0.5), C.pink, 0.75);
      t.paint(circ(9.9, 10.1, 0.5), C.pink, 0.75);
      t.paint(inter(circ(8.1, 9.7, 0.62), (_x, y) => 9.8 - y), C.ink);
      t.paint(star(8, 3.1, 2.1, 5, 0.3), hx("#ff7fbb"));
      t.paint(circ(8, 3.1, 0.6), C.lemon);
    },
  },
  [TILE.TUFT]: {
    paint: (t) => {
      const blades: [number, number, number, RGB][] = [
        [4.2, 8.2, -1.8, C.mintM], [11.6, 7.6, 1.9, C.mintM], [6.2, 5.6, -0.9, hx("#7fe3b1")],
        [9.7, 6.4, 0.9, hx("#7fe3b1")], [8, 4.2, 0.2, C.mint], [2.9, 11.2, -1.6, C.mint], [13, 11, 1.5, C.mint],
      ];
      for (const [x, top, lean, col] of blades) stalk(t, x - lean * 0.6, top, lean, col, 0.5);
      t.paint(circ(8.2, 4, 0.5), C.mintL, 0.9);
      t.paint(circ(5.4, 5.6, 0.34), C.lemon);
      t.paint(circ(12.6, 7.4, 0.3), C.pinkL);
    },
  },
  [TILE.CANDY_CANE]: {
    paint: (t) => {
      const cane = union(
        seg(6.6, 15.4, 6.6, 6.2, 1.2),
        inter((x, y) => Math.abs(Math.hypot(x - 9, y - 6.2) - 2.4) - 1.2, (_x, y) => y - 6.2),
        circ(11.4, 6.4, 1.2)
      );
      t.paint(grow(cane, 0.3), hx("#f0569f"));
      t.paint(cane, (x, y) => mix(hx("#fffafc"), hx("#ff6fa8"), sstep(-0.2, 0.2, Math.sin((x + y) * 1.75))));
      t.tone(seg(6.1, 14.6, 6.1, 6.4, 0.2), 0.6, 0.25);
      t.paint(ell(4.6, 14.6, 1.6, 0.75, 0.5), C.mint);
      t.paint(ell(8.8, 14.8, 1.6, 0.75, -0.5), C.mintM);
    },
  },
};

function wheatEar(t: Tile, x: number, y: number, a: number): void {
  t.paint(ell(x + 0.2, y + 0.25, 1.25, 2.9, a), hx("#e59a3c"));
  t.paint(ell(x, y, 1.1, 2.75, a), (px, py) => mix(hx("#fff0a8"), hx("#ffc94d"), clamp01((px - x + (py - y) * 0.4) / 2.4 + 0.45)));
  for (let k = -1; k <= 1; k++) {
    const cx = x + Math.sin(a) * k * 1.5;
    const cy = y + Math.cos(a) * k * 1.5;
    t.paint(seg(cx - 0.7, cy - 0.35, cx, cy + 0.3, 0.14), hx("#f0a848"), 0.8);
    t.paint(seg(cx + 0.7, cy - 0.35, cx, cy + 0.3, 0.14), hx("#f0a848"), 0.8);
  }
}

function chest(t: Tile, face: "front" | "side" | "top"): void {
  const gold: ColFn = (x, y) => mix(hx("#fff0a6"), hx("#ffbf3f"), clamp01((x * 0.25 + y) % 1.6 / 1.6 * 0.6 + (x + y) / 60));
  const body = hx("#ff9ecb");
  const lid = hx("#ffb9dc");
  if (face === "top") {
    t.fill((x, y) => mix(lid, body, clamp01((x + y) / 34)));
  } else {
    t.fill((_x, y) => (y < 6.4 ? mix(hx("#ffc4e2"), lid, y / 6.4) : mix(body, hx("#f986bd"), (y - 6.4) / 9.6)));
    t.tone(rbox(8, 7.9, 9, 0.5, 0), -0.3, 0.5);
  }
  // candy frame
  const outer = rbox(8, 8, 8, 8, 1.5);
  const inner = rbox(8, 8, 7.05, 7.05, 1.4);
  t.paint((x, y) => Math.max(outer(x, y), -inner(x, y)), hx("#f77fba"));
  // golden straps
  for (const x of [3.2, 12.8]) {
    t.paint(rbox(x + 0.2, 8, 0.85, 9, 0), hx("#e8962e"), 0.7);
    t.paint(rbox(x, 8, 0.8, 9, 0), gold);
  }
  if (face !== "top") {
    t.paint(rbox(8, 7.15, 9, 0.75, 0), hx("#e8962e"), 0.7);
    t.paint(rbox(8, 6.9, 9, 0.7, 0), gold);
  }
  if (face === "front") {
    t.paint(circ(8.15, 7.5, 3.1), hx("#e8962e"), 0.7);
    t.paint(circ(8, 7.2, 3), hx("#fff7e0"));
    t.paint(heart(8, 7.75, 4.1), hx("#f09a2e"));
    t.paint(heart(8, 7.6, 3.4), (x, y) => mix(hx("#fff0a6"), hx("#ffc23f"), clamp01((x + y - 12) / 6)));
    t.paint(circ(7.1, 6.5, 0.4), C.white, 0.9);
  } else if (face === "top") {
    t.paint(circ(8.15, 8.3, 3.3), hx("#e8962e"), 0.7);
    t.paint(circ(8, 8, 3.2), hx("#fff7e0"));
    t.paint(star(8, 8.3, 2.9, 5, 0.32), hx("#f09a2e"));
    t.paint(star(8, 8.2, 2.4, 5, 0.32), hx("#ffd04d"));
  }
  for (const [x, y] of [[3.2, 2.6], [12.8, 2.6], [3.2, 13.2], [12.8, 13.2]]) t.paint(circ(x, y, 0.42), C.white, 0.85);
}

// ---------- tile cache ----------
/** A Dark Blocks tile: 16x16 pixel art scaled up by a whole number, so every pixel stays a hard square. */
function darkTileFloats(t: number): Float32Array {
  const art = paintDarkTile(t);
  const k = TILE_PX / DARK_PX;
  const out = new Float32Array(TILE_PX * TILE_PX * 4);
  for (let y = 0; y < TILE_PX; y++)
    for (let x = 0; x < TILE_PX; x++) {
      const s = (((y / k) | 0) * DARK_PX + ((x / k) | 0)) * 4;
      const d = (y * TILE_PX + x) * 4;
      out[d] = art[s] / 255;
      out[d + 1] = art[s + 1] / 255;
      out[d + 2] = art[s + 2] / 255;
      out[d + 3] = art[s + 3] / 255;
    }
  return out;
}

/** does this tile repeat seamlessly (so its atlas padding wraps)? */
function tileWraps(t: number): boolean {
  return isDark() ? darkTileWraps(t) : !!P[t].wrap;
}

const tileBytesCache: Record<number, Uint8ClampedArray> = {};

/** RGBA bytes of a tile (row 0 = top). Transparent pixels carry their neighbours' colour so
 *  linear filtering never pulls a dark fringe into the edge of a flower or a pane of glass. */
export function getTileBytes(t: number): Uint8ClampedArray {
  const hit = tileBytesCache[t];
  if (hit) return hit;
  const n = TILE_PX;
  let src: Float32Array;
  if (isDark()) {
    src = darkTileFloats(t);
  } else {
    const def = P[t] ?? P[TILE.STONE];
    const tile = new Tile();
    def.paint(tile, makeRnd(t * 977 + 13));
    tile.puff(def.puff ?? 0);
    src = tile.d;
  }
  const out = new Uint8ClampedArray(n * n * 4);
  // bleed colour outward into fully transparent pixels
  let open = 0;
  const known = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) if (src[i * 4 + 3] > 0.004) known[i] = 1; else open++;
  for (let pass = 0; open > 0 && open < n * n && pass < n; pass++) {
    const add: number[] = [];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (known[i]) continue;
        let r = 0, g = 0, b = 0, c = 0;
        for (let k = 0; k < 4; k++) {
          const xx = x + (k === 0 ? -1 : k === 1 ? 1 : 0);
          const yy = y + (k === 2 ? -1 : k === 3 ? 1 : 0);
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const j = yy * n + xx;
          if (!known[j]) continue;
          r += src[j * 4]; g += src[j * 4 + 1]; b += src[j * 4 + 2]; c++;
        }
        if (c) {
          src[i * 4] = r / c; src[i * 4 + 1] = g / c; src[i * 4 + 2] = b / c;
          add.push(i);
        }
      }
    for (const i of add) known[i] = 1;
    open -= add.length;
    if (!add.length) break;
  }
  for (let i = 0; i < n * n * 4; i++) out[i] = src[i] * 255 + 0.5;
  tileBytesCache[t] = out;
  return out;
}

const tileCanvases: Record<number, HTMLCanvasElement> = {};

export function getTileCanvas(t: number): HTMLCanvasElement {
  if (tileCanvases[t]) return tileCanvases[t];
  const c = document.createElement("canvas");
  c.width = TILE_PX;
  c.height = TILE_PX;
  const g = c.getContext("2d")!;
  const img = g.createImageData(TILE_PX, TILE_PX);
  img.data.set(getTileBytes(t));
  g.putImageData(img, 0, 0);
  tileCanvases[t] = c;
  return c;
}

/** average opaque colour of a block's side tile, as "#rrggbb" — handy for particles */
export function blockColor(id: number): string {
  const d = getTileBytes(tileOfFace(id, 0));
  let r = 0, g = 0, b = 0, a = 0;
  for (let i = 0; i < d.length; i += 4) {
    const w = d[i + 3];
    r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w;
  }
  if (!a) return "#ffffff";
  const h = (v: number) => Math.round(v / a).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

// ---------- atlas ----------
// Each tile sits in a cell twice its size, surrounded by half a tile of padding
// (the tile repeated for seamless terrain, its edge stretched otherwise). Cells
// are powers of two, so a plain 2x2 box filter builds every mip level without
// ever mixing two tiles — smooth linear + mipmap filtering with no bleeding.
const ATLAS_COLS = 8;
const PAD = TILE_PX / 2;
const CELL = TILE_PX * 2;
const TILE_COUNT = Math.max(...Object.keys(P).map(Number)) + 1;
const ATLAS_ROWS = Math.ceil(TILE_COUNT / ATLAS_COLS);
const ATLAS_W = ATLAS_COLS * CELL;
const ATLAS_H = ATLAS_ROWS * CELL;

interface Mip { data: Uint8Array; width: number; height: number }
let atlasMips: Mip[] | null = null;

function buildAtlasMips(): Mip[] {
  const base = new Uint8Array(ATLAS_W * ATLAS_H * 4);
  for (const key of Object.keys(P)) {
    const t = Number(key);
    const src = getTileBytes(t);
    const wrap = tileWraps(t);
    const ox = (t % ATLAS_COLS) * CELL;
    const oy = Math.floor(t / ATLAS_COLS) * CELL;
    for (let cy = 0; cy < CELL; cy++) {
      // atlas rows run bottom-up (v = 0 at the first data row); tiles are stored top-down
      let ty = TILE_PX - 1 - (cy - PAD);
      ty = wrap ? ((ty % TILE_PX) + TILE_PX) % TILE_PX : ty < 0 ? 0 : ty >= TILE_PX ? TILE_PX - 1 : ty;
      for (let cx = 0; cx < CELL; cx++) {
        let tx = cx - PAD;
        tx = wrap ? ((tx % TILE_PX) + TILE_PX) % TILE_PX : tx < 0 ? 0 : tx >= TILE_PX ? TILE_PX - 1 : tx;
        const s = (ty * TILE_PX + tx) * 4;
        const d = ((oy + cy) * ATLAS_W + ox + cx) * 4;
        base[d] = src[s];
        base[d + 1] = src[s + 1];
        base[d + 2] = src[s + 2];
        base[d + 3] = src[s + 3];
      }
    }
  }
  const mips: Mip[] = [{ data: base, width: ATLAS_W, height: ATLAS_H }];
  // stop while a cell is still 2px wide: 1px of tile, half a pixel of padding each side
  for (let cell = CELL; cell > 2; cell >>= 1) {
    const prev = mips[mips.length - 1];
    const w = prev.width >> 1;
    const h = prev.height >> 1;
    const data = new Uint8Array(w * h * 4);
    const p = prev.data;
    const pw = prev.width;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = (y * 2 * pw + x * 2) * 4;
        const b = a + 4;
        const c = a + pw * 4;
        const e = c + 4;
        const d = (y * w + x) * 4;
        const wa = p[a + 3], wb = p[b + 3], wc = p[c + 3], we = p[e + 3];
        const ws = wa + wb + wc + we;
        if (ws > 0) {
          // alpha-weighted so see-through texels never tint a flower's edge
          data[d] = (p[a] * wa + p[b] * wb + p[c] * wc + p[e] * we) / ws + 0.5;
          data[d + 1] = (p[a + 1] * wa + p[b + 1] * wb + p[c + 1] * wc + p[e + 1] * we) / ws + 0.5;
          data[d + 2] = (p[a + 2] * wa + p[b + 2] * wb + p[c + 2] * wc + p[e + 2] * we) / ws + 0.5;
        } else {
          data[d] = (p[a] + p[b] + p[c] + p[e] + 2) >> 2;
          data[d + 1] = (p[a + 1] + p[b + 1] + p[c + 1] + p[e + 1] + 2) >> 2;
          data[d + 2] = (p[a + 2] + p[b + 2] + p[c + 2] + p[e + 2] + 2) >> 2;
        }
        data[d + 3] = (ws + 2) >> 2;
      }
    mips.push({ data, width: w, height: h });
  }
  return mips;
}

export function createAtlasTexture(): THREE.DataTexture {
  if (!atlasMips) atlasMips = buildAtlasMips();
  const tex = new THREE.DataTexture(atlasMips[0].data, ATLAS_W, ATLAS_H, THREE.RGBAFormat, THREE.UnsignedByteType);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tex.mipmaps = atlasMips as any;
  // Dark Blocks: hard pixels up close; the padded mips still keep distance calm and seam-free
  tex.magFilter = isDark() ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 4;
  tex.unpackAlignment = 1;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const uvCache: [number, number, number, number][] = [];
/** [u0, v0, u1, v1] of a tile; v0 is the bottom edge */
export function atlasUV(t: number): [number, number, number, number] {
  let r = uvCache[t];
  if (!r) {
    const u0 = ((t % ATLAS_COLS) * CELL + PAD) / ATLAS_W;
    const v0 = (Math.floor(t / ATLAS_COLS) * CELL + PAD) / ATLAS_H;
    r = uvCache[t] = [u0, v0, u0 + TILE_PX / ATLAS_W, v0 + TILE_PX / ATLAS_H];
  }
  return r;
}

export function tileOf(id: number, face: number): number {
  return tileOfFace(id, face);
}

export function tileOfFace(id: number, face: number): number {
  const s = simpleTile(id);
  return s !== undefined ? s : tileFor(id, face);
}

export { CROSS };

// ---------- hotbar / crafting icons ----------
const iconCache: Record<number, string> = {};
/** things that are drawn as a flat picture rather than a cube */
const FLAT_ICON = new Set<number>([...CROSS, B.SEED, B.WHEAT, B.BREAD, B.APPLE, B.EGG, B.MILK]);

export function getBlockIcon(id: number): string {
  if (iconCache[id]) return iconCache[id];
  if (isDark()) return (iconCache[id] = darkBlockIcon(id));
  const S = 144; // drawn at 3x the 48px the UI shows, then smoothly scaled down
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";

  if (FLAT_ICON.has(id)) {
    const img = getTileCanvas(tileOfFace(id, 0));
    g.shadowColor = "rgba(90,62,122,0.28)";
    g.shadowBlur = 8;
    g.shadowOffsetY = 4;
    g.drawImage(img, 10, 8, S - 20, S - 20);
  } else {
    // isometric cube: top rhombus + two side faces
    const cx = S / 2;
    const hw = 63; // half width of the cube
    const qh = 31; // quarter height of the top rhombus * 2
    const top = 7;
    const sideH = 66;
    const T = TILE_PX;
    const body = document.createElement("canvas");
    body.width = S;
    body.height = S;
    // draw the faces on their own layer so the shading only tints the cube
    const bg = body.getContext("2d")!;
    bg.imageSmoothingEnabled = true;
    bg.imageSmoothingQuality = "high";
    const draw = (ctx: CanvasRenderingContext2D, tile: number, m: [number, number, number, number, number, number], tint: string | null) => {
      const layer = document.createElement("canvas");
      layer.width = S;
      layer.height = S;
      const lg = layer.getContext("2d")!;
      lg.imageSmoothingEnabled = true;
      lg.imageSmoothingQuality = "high";
      lg.setTransform(...m);
      lg.drawImage(getTileCanvas(tile), 0, 0);
      if (tint) {
        lg.globalCompositeOperation = "source-atop";
        lg.fillStyle = tint;
        lg.fillRect(0, 0, T, T);
      }
      ctx.drawImage(layer, 0, 0);
    };
    draw(bg, tileOfFace(id, 3), [hw / T, qh / T, -hw / T, qh / T, cx, top], "rgba(255,255,255,0.10)");
    draw(bg, tileOfFace(id, 0), [hw / T, qh / T, 0, sideH / T, cx - hw, top + qh], "rgba(140,104,214,0.24)");
    draw(bg, tileOfFace(id, 5), [hw / T, -qh / T, 0, sideH / T, cx, top + 2 * qh], "rgba(140,104,214,0.09)");
    // round the silhouette: keep only a hexagon with soft, fat corners
    const hex: [number, number][] = [
      [cx, top], [cx + hw, top + qh], [cx + hw, top + qh + sideH], [cx, top + 2 * qh + sideH], [cx - hw, top + qh + sideH], [cx - hw, top + qh],
    ];
    const path = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      hex.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    };
    const R = 9;
    const mask = document.createElement("canvas");
    mask.width = S;
    mask.height = S;
    const mg = mask.getContext("2d")!;
    mg.translate(cx, top + qh + sideH / 2);
    mg.scale((hw - R) / hw, (hw - R) / hw);
    mg.translate(-cx, -(top + qh + sideH / 2));
    mg.lineJoin = "round";
    mg.lineWidth = (R * 2 * hw) / (hw - R);
    mg.fillStyle = mg.strokeStyle = "#fff";
    path(mg);
    mg.fill();
    mg.stroke();
    bg.globalCompositeOperation = "destination-in";
    bg.drawImage(mask, 0, 0);
    bg.globalCompositeOperation = "source-atop";
    // glossy inner edges where the three faces meet
    bg.lineCap = "round";
    bg.lineJoin = "round";
    bg.strokeStyle = "rgba(255,255,255,0.55)";
    bg.lineWidth = 3.2;
    bg.beginPath();
    bg.moveTo(cx - hw + 5, top + qh + 2);
    bg.lineTo(cx, top + 2 * qh + 1);
    bg.lineTo(cx + hw - 5, top + qh + 2);
    bg.stroke();
    bg.strokeStyle = "rgba(255,255,255,0.3)";
    bg.beginPath();
    bg.moveTo(cx, top + 2 * qh + 2);
    bg.lineTo(cx, top + 2 * qh + sideH - 6);
    bg.stroke();
    // soft sheen on the top face
    const sheen = bg.createLinearGradient(cx - hw, top, cx + hw * 0.4, top + 2 * qh);
    sheen.addColorStop(0, "rgba(255,255,255,0.32)");
    sheen.addColorStop(0.6, "rgba(255,255,255,0)");
    bg.fillStyle = sheen;
    bg.beginPath();
    bg.moveTo(cx, top);
    bg.lineTo(cx + hw, top + qh);
    bg.lineTo(cx, top + 2 * qh);
    bg.lineTo(cx - hw, top + qh);
    bg.closePath();
    bg.fill();
    g.shadowColor = "rgba(90,62,122,0.30)";
    g.shadowBlur = 8;
    g.shadowOffsetY = 4;
    g.drawImage(body, 0, 0);
  }
  const url = c.toDataURL();
  iconCache[id] = url;
  return url;
}

/**
 * Dark Blocks icon: a hard-edged isometric cube with the classic three shades
 * (bright top, mid right, dark left), or the flat pixel picture for items.
 * Drawn large with every art pixel many screen pixels wide (cubes are sampled
 * nearest-neighbour), so the browser only ever scales it down and it stays sharp.
 */
function darkBlockIcon(id: number): string {
  const S = 200;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  if (FLAT_ICON.has(id)) {
    const k = 11; // 16 art pixels x 11 = 176
    const o = (S - DARK_PX * k) / 2;
    g.imageSmoothingEnabled = false;
    g.shadowColor = "rgba(0,0,0,0.45)";
    g.shadowBlur = 0;
    g.shadowOffsetX = 6;
    g.shadowOffsetY = 6;
    g.drawImage(getTileCanvas(tileOfFace(id, 0)), o - 3, o - 3, DARK_PX * k, DARK_PX * k);
  } else {
    const img = g.createImageData(S, S);
    const out = img.data;
    const cx = S / 2;
    // whole-number steps: an art pixel is 6 wide on every face and climbs 3 on the slants
    const hw = 96;
    const qh = 48;
    const sideH = 96;
    const top = (S - 2 * qh - sideH) / 2;
    const T = TILE_PX;
    const faces: [Uint8ClampedArray, number][] = [
      [getTileBytes(tileOfFace(id, 3)), 1],
      [getTileBytes(tileOfFace(id, 0)), 0.58],
      [getTileBytes(tileOfFace(id, 5)), 0.8],
    ];
    const A = DARK_PX;
    const k = T / A;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = (x + 0.5 - cx) / hw;
        const dy = y + 0.5 - top;
        let f = -1;
        let u = 0;
        let v = 0;
        // top rhombus
        u = (dx + dy / qh) / 2;
        v = (dy / qh - dx) / 2;
        if (u >= 0 && u < 1 && v >= 0 && v < 1) f = 0;
        else if (dx >= -1 && dx < 0) {
          // left face
          u = dx + 1;
          v = (dy - qh - u * qh) / sideH;
          if (v >= 0 && v < 1) f = 1;
        } else if (dx >= 0 && dx < 1) {
          // right face
          u = dx;
          v = (dy - 2 * qh + u * qh) / sideH;
          if (v >= 0 && v < 1) f = 2;
        }
        if (f < 0) continue;
        const src = faces[f][0];
        const sh = faces[f][1];
        const s = (((v * A) | 0) * k * T + ((u * A) | 0) * k) * 4;
        const d = (y * S + x) * 4;
        out[d] = src[s] * sh;
        out[d + 1] = src[s + 1] * sh;
        out[d + 2] = src[s + 2] * sh;
        out[d + 3] = src[s + 3];
      }
    g.putImageData(img, 0, 0);
  }
  return c.toDataURL();
}

// ---------- sky / effects ----------
export function makeSquareSkyTexture(base: string, spots: string | null): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 16, 16);
  const rnd = makeRnd(4242);
  if (spots) {
    for (let i = 0; i < 10; i++) {
      g.fillStyle = spots;
      g.fillRect(2 + Math.floor(rnd() * 11), 2 + Math.floor(rnd() * 11), 2, 2);
    }
  }
  g.fillStyle = "rgba(0,0,0,0.18)";
  g.fillRect(0, 0, 16, 1);
  g.fillRect(0, 15, 16, 1);
  g.fillRect(0, 0, 1, 16);
  g.fillRect(15, 0, 1, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  const rnd = makeRnd(777);
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rnd() * 128);
    const y = Math.floor(rnd() * 128);
    const w = 8 + Math.floor(rnd() * 18);
    const h = 6 + Math.floor(rnd() * 10);
    g.fillStyle = `rgba(255,255,255,${0.32 + rnd() * 0.3})`;
    g.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function makeParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 8;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(1, 1, 6, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function makeGlowTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = false;
  return tex;
}

// ---------- mob skins ----------
// Smooth fabric / hide patterns that wrap the plush bodies built in mobs.ts
// (faces and fur are sculpted and vertex-coloured there, so only real patterns
// need a texture).
export interface MobTextures {
  /** cow hide: cream with pink and lilac spots */
  cowHide: THREE.CanvasTexture;
  /** sleepy zombie's stripy pyjamas */
  pyjama: THREE.CanvasTexture;
  /** candy-shop keeper's peppermint-striped coat */
  apron: THREE.CanvasTexture;
  /** lollipop swirl */
  swirl: THREE.CanvasTexture;
}

export function makeMobTextures(): MobTextures {
  const mk = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  };
  // tiny deterministic generator so the cow always wears the same spots
  let seed = 20240607;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return {
    cowHide: mk(512, 256, (g, w, h) => {
      g.fillStyle = "#fff6e9";
      g.fillRect(0, 0, w, h);
      const cols = ["#ffb3d6", "#cdb8ff", "#ffc4df", "#d9c8ff"];
      const spots = 11;
      for (let i = 0; i < spots; i++) {
        const x = ((i + 0.5) / spots) * w + (rnd() - 0.5) * 30;
        const y = h * (0.26 + ((i * 5) % 4) * 0.15 + (rnd() - 0.5) * 0.06);
        g.fillStyle = cols[i % cols.length];
        // wobbly blob, drawn three times so it wraps cleanly across the seam
        const lobes: [number, number, number, number][] = [];
        for (let k = 0; k < 4; k++) lobes.push([(rnd() - 0.5) * 36, (rnd() - 0.5) * 20, 22 + rnd() * 20, 14 + rnd() * 12]);
        for (const ox of [-w, 0, w]) {
          for (const [dx, dy, rx, ry] of lobes) {
            g.beginPath();
            g.ellipse(x + dx + ox, y + dy, rx, ry, 0, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }),
    pyjama: mk(64, 256, (g, w, h) => {
      const n = 8;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? "#fff1f8" : "#cdbcff";
        g.fillRect(0, (i / n) * h, w, h / n + 1);
      }
      // soft edges between stripes
      for (let i = 0; i < n; i++) {
        const y = (i / n) * h;
        const gr = g.createLinearGradient(0, y - 3, 0, y + 3);
        gr.addColorStop(0, "rgba(229,216,255,0)");
        gr.addColorStop(0.5, "rgba(229,216,255,0.9)");
        gr.addColorStop(1, "rgba(229,216,255,0)");
        g.fillStyle = gr;
        g.fillRect(0, y - 3, w, 6);
      }
    }),
    apron: mk(256, 32, (g, w, h) => {
      const n = 12;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? "#fffafd" : "#ff9ecb";
        g.fillRect((i / n) * w, 0, w / n + 1, h);
      }
    }),
    swirl: mk(256, 256, (g, w, h) => {
      g.fillStyle = "#fffafd";
      g.fillRect(0, 0, w, h);
      const cols = ["#ff8fc4", "#8fd3ff", "#fff3a6", "#9eecc4"];
      g.translate(w / 2, h / 2);
      const arms = 8;
      for (let a = 0; a < arms; a++) {
        g.fillStyle = a % 2 ? "#fffafd" : cols[(a / 2) % cols.length];
        g.beginPath();
        g.moveTo(0, 0);
        const a0 = (a / arms) * Math.PI * 2;
        const a1 = ((a + 1) / arms) * Math.PI * 2;
        const steps = 40;
        for (let i = 0; i <= steps; i++) {
          const r = (i / steps) * w * 0.75;
          const tw = (i / steps) * 2.4;
          g.lineTo(Math.cos(a0 + tw) * r, Math.sin(a0 + tw) * r);
        }
        for (let i = steps; i >= 0; i--) {
          const r = (i / steps) * w * 0.75;
          const tw = (i / steps) * 2.4;
          g.lineTo(Math.cos(a1 + tw) * r, Math.sin(a1 + tw) * r);
        }
        g.closePath();
        g.fill();
      }
    }, false),
  };
}

export { B };
