import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MobKind, MobParts } from "./mobs";

// ---------------------------------------------------------------------------
// "Dark Blocks" creatures: every animal is a handful of boxes wearing crisp,
// hand-placed pixel art. Each kind paints ONE small atlas canvas (nearest
// filtered) and every box face gets its own little rectangle in it, so a whole
// creature shares one texture and costs a draw call per moving part.
//
// Conventions: +Z is forward, +X is the creature's left. Sizes are in pixels
// (1px = 1/16 block unless a kind says otherwise).
// ---------------------------------------------------------------------------

export const PX = 1 / 16;

function hexRgb(col: string): [number, number, number] {
  if (col.startsWith("rgb")) {
    const m = col.match(/[\d.]+/g) ?? [];
    return [Number(m[0]) || 0, Number(m[1]) || 0, Number(m[2]) || 0];
  }
  const n = parseInt(col.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Lighten (k > 0) or darken (k < 0) a #rrggbb colour. */
export function shade(hex: string, k: number): string {
  const [r, g, b] = hexRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

/** A tiny pixel brush working in the local pixel grid of one box face. */
export class Pen {
  constructor(private g: CanvasRenderingContext2D, readonly w: number, readonly h: number, private rnd: () => number) {}

  /** fill a rectangle of pixels */
  f(col: string, x: number, y: number, w = 1, h = 1): this {
    this.g.fillStyle = col;
    this.g.fillRect(x, y, w, h);
    return this;
  }

  /** individual pixels: [x, y, x, y, …] */
  dots(col: string, pts: number[]): this {
    this.g.fillStyle = col;
    for (let i = 0; i < pts.length; i += 2) this.g.fillRect(pts[i], pts[i + 1], 1, 1);
    return this;
  }

  /** a patch of colour with pixel grain, so nothing looks like flat plastic */
  grain(col: string, x = 0, y = 0, w = this.w, h = this.h, amt = 0.06): this {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const r = this.rnd();
        const k = r < 0.22 ? -amt : r > 0.82 ? amt * 0.8 : r > 0.6 ? -amt * 0.35 : 0;
        this.g.fillStyle = shade(col, k);
        this.g.fillRect(x + i, y + j, 1, 1);
      }
    }
    return this;
  }

  /** cover the whole face */
  base(col: string, amt = 0.06): this {
    return this.grain(col, 0, 0, this.w, this.h, amt);
  }
}

export type Paint = (p: Pen, w: number, h: number) => void;

/**
 * Which picture goes on which side of a box. `side` covers left and right
 * (drawn with x = 0 at the FRONT edge and mirrored for the other side), `all`
 * covers whatever is left. `top` is drawn with its last row at the front.
 */
export interface Faces {
  all?: Paint;
  front?: Paint;
  back?: Paint;
  side?: Paint;
  left?: Paint;
  right?: Paint;
  top?: Paint;
  bottom?: Paint;
}

const FACE_NAMES = ["left", "right", "top", "bottom", "front", "back"] as const;

/** One atlas canvas + the cached box geometry that maps onto it. */
export class Skin {
  readonly canvas: HTMLCanvasElement;
  readonly tex: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private cx = 0;
  private cy = 0;
  private rowH = 0;
  private seed: number;
  private parts = new Map<string, THREE.BufferGeometry>();

  constructor(readonly size = 128, seed = 7, readonly unit = PX) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = size;
    this.g = this.canvas.getContext("2d")!;
    this.seed = seed >>> 0 || 1;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.colorSpace = THREE.SRGBColorSpace;
  }

  private rnd = (): number => {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  };

  private alloc(w: number, h: number): [number, number] {
    if (this.cx + w > this.size) {
      this.cx = 0;
      this.cy += this.rowH;
      this.rowH = 0;
    }
    if (this.cy + h > this.size) throw new Error("blocky skin atlas is full");
    const at: [number, number] = [this.cx, this.cy];
    this.cx += w;
    this.rowH = Math.max(this.rowH, h);
    return at;
  }

  /** A fresh box of w×h×d pixels, centred on the origin, painted into the atlas. */
  box(w: number, h: number, d: number, faces: Faces): THREE.BufferGeometry {
    const u = this.unit;
    const geo = new THREE.BoxGeometry(w * u, h * u, d * u);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const g = this.g;
    for (let i = 0; i < 6; i++) {
      const name = FACE_NAMES[i];
      const own = faces[name];
      const paint = own ?? (i < 2 ? faces.side : undefined) ?? faces.all;
      const fw = Math.max(1, Math.ceil(dims[i][0]));
      const fh = Math.max(1, Math.ceil(dims[i][1]));
      const [ax, ay] = this.alloc(fw, fh);
      if (paint) {
        g.save();
        g.translate(ax, ay);
        g.beginPath();
        g.rect(0, 0, fw, fh);
        g.clip();
        if (i === 1 && !own && faces.side) {
          // the right-hand side is the left-hand picture seen in a mirror
          g.translate(fw, 0);
          g.scale(-1, 1);
        }
        paint(new Pen(g, fw, fh, this.rnd), fw, fh);
        g.restore();
      }
      const e = 0.03;
      for (let k = 0; k < 4; k++) {
        const idx = i * 4 + k;
        const px = ax + e + uv.getX(idx) * (fw - 2 * e);
        const py = ay + e + (1 - uv.getY(idx)) * (fh - 2 * e);
        uv.setXY(idx, px / this.size, 1 - py / this.size);
      }
    }
    this.tex.needsUpdate = true;
    return geo;
  }

  /** Build (once) and remember a named piece of this creature. */
  part(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let geo = this.parts.get(key);
    if (!geo) {
      geo = make();
      this.parts.set(key, geo);
    }
    return geo;
  }

  /** Move a geometry by pixels (after an optional rotation in radians). */
  mv(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    const u = this.unit;
    return geo.translate(x * u, y * u, z * u);
  }

  fuse(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
    const merged = mergeGeometries(geos, false)!;
    geos.forEach((g) => g.dispose());
    return merged;
  }

  dispose(): void {
    this.parts.forEach((g) => g.dispose());
    this.parts.clear();
    this.tex.dispose();
  }
}

/** Places meshes made from a skin; remembers the rest pose for the animator. */
export class Rig {
  readonly mat: THREE.MeshLambertMaterial;
  constructor(readonly skin: Skin) {
    this.mat = new THREE.MeshLambertMaterial({ map: skin.tex });
  }

  /** A mesh at pixel position (x, y, z) with a rest rotation. */
  mesh(key: string, make: () => THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    return this.place(new THREE.Mesh(this.skin.part(key, make), this.mat), x, y, z, rx, ry, rz);
  }

  place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
    const u = this.skin.unit;
    o.position.set(x * u, y * u, z * u);
    o.rotation.set(rx, ry, rz);
    o.userData.r0 = [rx, ry, rz];
    return o;
  }
}

// Unlit, so eyes and lantern keep glowing after dark.
const glowMats = new Map<string, THREE.MeshBasicMaterial>();
function glow(col: string): THREE.MeshBasicMaterial {
  let m = glowMats.get(col);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: col });
    glowMats.set(col, m);
  }
  return m;
}
const glowGeos = new Map<string, THREE.BoxGeometry>();
function glowBox(col: string, w: number, h: number, d: number): THREE.Mesh {
  const key = `${w}|${h}|${d}`;
  let g = glowGeos.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    glowGeos.set(key, g);
  }
  return new THREE.Mesh(g, glow(col));
}

const skins = new Map<MobKind, Skin>();
function skinOf(kind: MobKind, unit: number): Skin {
  let s = skins.get(kind);
  if (!s) {
    s = new Skin(128, 1000 + kind.length * 77 + kind.charCodeAt(0) * 13, unit);
    skins.set(kind, s);
  }
  return s;
}

function done(g: THREE.Group, root: THREE.Group, kind: MobKind, h: number, radius: number, parts: MobParts, rig: Rig): THREE.Group {
  parts.root = root;
  g.add(root);
  g.userData = { kind, h, radius, parts, blocky: true, mat: rig.mat };
  return g;
}

// ---- natural palette ----
const Z_SKIN = "#5faa4e";
const Z_DARK = "#3f7d38";
const Z_SHIRT = "#2b9a9a";
const Z_PANTS = "#4a4fa3";

/** Colours of the square dust a creature leaves behind when it is bopped away. */
export const DUST: Record<MobKind, string[]> = {
  zombie: [Z_SKIN, Z_DARK, "#8d938c", "#5d635d", Z_SKIN, "#b9c0b6"],
  sheep: ["#f1eee6", "#d6d2c8", "#a9a7a0"],
  pig: ["#f0a3a3", "#d6d2c8", "#a9a7a0"],
  chicken: ["#f4f1e6", "#d6d2c8", "#a9a7a0"],
  cow: ["#6f4a2c", "#e8e2d4", "#a9a7a0"],
  horse: ["#8a5a30", "#d6d2c8", "#a9a7a0"],
  bunny: ["#9a8672", "#d6d2c8", "#a9a7a0"],
  trader: ["#2e5a88", "#d6d2c8", "#a9a7a0"],
};

/** Box-built, pixel-art creatures for the Dark Blocks theme. Same hitboxes as the plush ones. */
export function createBlockyMob(kind: MobKind): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  const parts: MobParts = {};

  if (kind === "zombie") {
    const k = skinOf(kind, 0.064);
    const r = new Rig(k);
    const S = Z_SKIN, D = Z_DARK, SH = Z_SHIRT, PA = Z_PANTS;
    const shD = shade(SH, -0.22), paD = shade(PA, -0.22), paL = shade(PA, 0.16);

    // --- legs: purple-blue trousers, one leg torn off at the knee ---
    const legFaces = (torn: boolean): Faces => ({
      all: (p, w, h) => {
        p.base(PA);
        p.f(paD, 0, 0, w, 1);
        if (torn) {
          p.grain(S, 0, 6, w, h - 6);
          p.dots(PA, [0, 6, 2, 6, 3, 7]);
          p.dots(D, [1, 8, 2, 9]);
        } else {
          p.grain(S, 0, h - 2, w, 2);
          p.dots(PA, [1, h - 2, 3, h - 2]);
        }
        p.f(D, 0, h - 1, w, 1);
      },
      front: (p, w, h) => {
        p.base(PA);
        p.f(paD, 0, 0, w, 1);
        if (torn) {
          p.grain(S, 0, 6, w, h - 6);
          p.dots(PA, [0, 6, 1, 6, 3, 6, 3, 7]);
          p.dots(D, [2, 8, 1, 9]);
        } else {
          // a stitched-on knee patch
          p.f(paL, 1, 4, 2, 2);
          p.dots(paD, [0, 4, 3, 5]);
          p.grain(S, 0, h - 2, w, 2);
          p.dots(PA, [0, h - 2, 2, h - 2]);
        }
        p.f(D, 0, h - 1, w, 1);
      },
      bottom: (p) => p.base(D),
      top: (p) => p.base(paD),
    });
    parts.legL = r.mesh("legL", () => k.mv(k.box(4, 11, 4, legFaces(false)), 0, -5.5, 0), 2.1, 11, 0);
    parts.legR = r.mesh("legR", () => k.mv(k.box(4, 11, 4, legFaces(true)), 0, -5.5, 0), -2.1, 11, 0);

    // --- torso: torn teal shirt over a green belly ---
    const hem = (p: Pen, w: number, h: number, pts: number[]) => {
      p.f(paD, 0, h - 2, w, 2);
      p.grain(PA, 0, h - 1, w, 1);
      for (let i = 0; i < pts.length; i++) if (pts[i]) p.f(i % 2 ? SH : shD, i, h - 2, 1, pts[i]);
    };
    const torso = r.mesh("torso", () => k.box(8.4, 11, 4.6, {
      front: (p, w, h) => {
        p.base(SH);
        p.dots(shD, [0, 3, 8, 5, 1, 7, 7, 2]);
        // open collar
        p.f(S, 3, 0, 3, 1).f(S, 4, 1, 1, 1).dots(shD, [2, 0, 6, 0, 3, 1, 5, 1]);
        // a rip showing the tummy
        p.f(S, 5, 5, 2, 2).f(D, 5, 6).dots(shD, [4, 5, 7, 6, 5, 4]).dots(S, [6, 7]);
        // a clumsy patch with stitches
        p.f(shade(SH, 0.18), 1, 4, 2, 2).dots(shD, [1, 3, 3, 4, 0, 5, 2, 6]);
        hem(p, w, h, [1, 0, 2, 1, 0, 0, 1, 2, 0]);
      },
      back: (p, w, h) => {
        p.base(SH);
        p.dots(shD, [2, 2, 6, 4, 3, 6, 7, 7]);
        p.f(S, 1, 6, 2, 1).dots(shD, [0, 6, 3, 6]);
        hem(p, w, h, [0, 2, 1, 0, 1, 2, 0, 1, 1]);
      },
      side: (p, w, h) => {
        p.base(SH);
        hem(p, w, h, [1, 0, 2, 0, 1]);
      },
      top: (p) => p.base(shD),
      bottom: (p) => p.base(paD),
    }), 0, 16.4, 0);

    // --- arms: short ragged sleeves, bare green arms held straight out ---
    const armFaces = (flip: boolean): Faces => ({
      all: (p, w, h) => {
        p.base(S);
        p.grain(SH, 0, 0, w, 4);
        p.dots(shD, flip ? [0, 4, 2, 3] : [1, 4, 2, 3]);
        p.dots(S, flip ? [1, 3] : [0, 3]);
        p.dots(D, [1, 6]);
        p.dots(D, [0, h - 1, 2, h - 1]);
      },
      top: (p) => p.base(shD),
      bottom: (p) => { p.base(D); p.dots(S, [1, 1]); },
    });
    parts.armL = r.mesh("armL", () => k.mv(k.box(3, 11, 3, armFaces(false)), 0, -4.5, 0), 5.8, 20.4, 0, -Math.PI / 2 + 0.1, 0, 0);
    parts.armR = r.mesh("armR", () => k.mv(k.box(3, 11, 3, armFaces(true)), 0, -4.5, 0), -5.8, 20.4, 0, -Math.PI / 2 + 0.34, 0, 0);

    // --- head: scruffy hair, deep eye sockets, a goofy lopsided grin ---
    const HAIR = "#27402a";
    const head = new THREE.Group();
    r.place(head, 0, 21.9, 0, 0, 0, 0.1);
    head.add(r.mesh("head", () => k.mv(k.box(9, 9, 9, {
      front: (p) => {
        p.base(S, 0.035);
        p.dots(D, [0, 6, 8, 3]);
        // messy fringe
        p.f(HAIR, 0, 0, 9, 1).dots(HAIR, [0, 1, 1, 1, 3, 1, 6, 1, 8, 1, 8, 2]);
        // wonky brows: one up, one down
        p.f(D, 1, 2, 3, 1).f(D, 5, 3, 3, 1);
        // sockets
        p.f("#12261a", 1, 3, 3, 2).f("#12261a", 5, 4, 3, 2);
        // nose
        p.dots(D, [4, 5]);
        // lopsided mouth with two snaggle teeth
        p.f("#16280f", 1, 8, 5, 1).f("#16280f", 4, 7, 4, 1);
        p.dots("#f3f0dc", [2, 8, 6, 7]);
        p.dots(shade(S, 0.16), [1, 6, 2, 6, 0, 4]);
      },
      side: (p) => {
        p.base(S);
        p.f(HAIR, 0, 0, 9, 2).dots(HAIR, [8, 2, 7, 2, 5, 2, 8, 3, 2, 2]);
        // ear
        p.f(D, 4, 4, 2, 2).dots(shade(S, 0.12), [4, 4]);
        p.dots(D, [1, 7, 6, 7, 7, 6]);
      },
      back: (p) => {
        p.base(S);
        p.f(HAIR, 0, 0, 9, 3).dots(HAIR, [0, 3, 2, 3, 3, 3, 5, 3, 8, 3, 8, 4, 4, 4]);
        p.dots(D, [2, 6, 6, 7]);
      },
      top: (p) => {
        p.base(HAIR);
        // a bald spot
        p.f(S, 5, 3, 2, 2).dots(S, [4, 4]).dots("#1b2e1d", [1, 2, 3, 6, 7, 7, 2, 7]);
      },
      bottom: (p) => p.base(D),
    }), 0, 4.5, 0)));
    // glowing eyes: one big, one small
    const u = k.unit;
    const eyeL = glowBox("#e8ff62", u * 1.25, u * 1.25, u * 0.5);
    eyeL.position.set(-2.1 * u, 5.5 * u, 4.45 * u);
    const eyeR = glowBox("#e8ff62", u * 0.95, u * 0.95, u * 0.5);
    eyeR.position.set(2.2 * u, 4.2 * u, 4.45 * u);
    parts.eyes = [eyeL, eyeR];
    head.add(eyeL, eyeR);
    parts.head = head;
    parts.body = torso;
    root.add(parts.legL, parts.legR, torso, parts.armL, parts.armR, head);
    return done(g, root, kind, 2.05, 0.42, parts, r);
  }

  if (kind === "sheep") {
    const k = skinOf(kind, PX);
    const r = new Rig(k);
    const W = "#f2efe6", WD = "#d8d3c6", F = "#5a534c", FD = "#3d3833";
    const wool: Paint = (p) => {
      p.base(W, 0.06);
      // curly tufts
      for (let y = 1; y < p.h - 1; y += 3) for (let x = (y % 2) + 1; x < p.w - 1; x += 4) p.dots(WD, [x, y, x + 1, y + 1]);
    };
    const leg = () => k.mv(k.box(3, 7, 3, {
      all: (p, w, h) => { p.base(F); p.grain(W, 0, 0, w, 2, 0.06); p.dots(WD, [1, 2]); p.f(FD, 0, h - 1, w, 1); },
      bottom: (p) => p.base(FD),
    }), 0, -3.5, 0);
    parts.legL = r.mesh("leg", leg, 4, 7, 5.5);
    parts.legR = r.mesh("leg", leg, -4, 7, 5.5);
    parts.legBL = r.mesh("leg", leg, 4, 7, -5.5);
    parts.legBR = r.mesh("leg", leg, -4, 7, -5.5);
    // one big block of wool
    const body = r.mesh("body", () => k.box(13, 10, 17, { all: wool }), 0, 11, 0);
    parts.body = body;
    const head = new THREE.Group();
    r.place(head, 0, 13.5, 8, 0, 0, 0);
    head.add(r.mesh("head", () => k.fuse([
      k.mv(k.box(7, 7, 6, {
        all: (p) => p.base(F),
        front: (p) => {
          p.base(F);
          p.f("#ffffff", 0, 2, 2, 2).f("#16130f", 1, 2, 1, 2);
          p.f("#ffffff", 5, 2, 2, 2).f("#16130f", 5, 2, 1, 2);
          p.f(shade(F, 0.2), 2, 4, 3, 3);
          p.f("#e29a9a", 3, 4, 1, 1).dots(FD, [2, 6, 3, 6, 4, 6, 3, 5]);
        },
        side: (p) => { p.base(F); p.dots(FD, [1, 5, 4, 2]); },
      }), 0, 0.5, 3),
      // woolly cap
      k.mv(k.box(8, 4, 6, { all: wool, front: (p) => { p.base(W, 0.06); p.dots(WD, [1, 2, 4, 1, 6, 2]); p.f(WD, 0, 3, 8, 1); } }), 0, 5, 1.5),
      // ears
      k.mv(k.box(2, 2, 1, { all: (p) => { p.base(F); p.dots("#c98f8f", [0, 0]); } }), 4.4, 2.2, 2.5, 0, 0, -0.35),
      k.mv(k.box(2, 2, 1, { all: (p) => { p.base(F); p.dots("#c98f8f", [1, 0]); } }), -4.4, 2.2, 2.5, 0, 0, 0.35),
    ])));
    parts.head = head;
    parts.tail = r.mesh("tail", () => k.mv(k.box(3, 3, 2, { all: wool }), 0, -1, -1), 0, 13.5, -8.5);
    root.add(parts.legL, parts.legR, parts.legBL, parts.legBR, body, head, parts.tail);
    return done(g, root, kind, 1.25, 0.55, parts, r);
  }

  if (kind === "pig") {
    const k = skinOf(kind, PX);
    const r = new Rig(k);
    const P = "#f0a3a3", PD = "#d78585", PH = "#b96a6a", PL = "#f8bcba";
    const leg = () => k.mv(k.box(4, 5, 4, {
      all: (p, w, h) => { p.base(P); p.f(PH, 0, h - 1, w, 1); },
      front: (p, w, h) => { p.base(P); p.f(PH, 0, h - 1, w, 1); p.dots(P, [1, h - 1]); p.dots(PH, [2, h - 1]); p.f(PD, 1, h - 1, 2, 1); },
      bottom: (p) => p.base(PH),
    }), 0, -2.5, 0);
    parts.legL = r.mesh("leg", leg, 3.5, 5, 5);
    parts.legR = r.mesh("leg", leg, -3.5, 5, 5);
    parts.legBL = r.mesh("leg", leg, 3.5, 5, -5);
    parts.legBR = r.mesh("leg", leg, -3.5, 5, -5);
    const body = r.mesh("body", () => k.box(11, 8, 15, {
      all: (p) => p.base(P),
      side: (p) => { p.base(P); p.f(PD, 9, 2, 3, 2).dots(PD, [8, 3, 10, 4, 3, 5, 4, 5]); p.f(PL, 2, 1, 4, 1); },
      top: (p) => { p.base(P); p.f(PD, 3, 4, 3, 2).dots(PD, [6, 5, 7, 10, 8, 10]); },
      bottom: (p) => p.base(PL),
    }), 0, 8.5, 0);
    parts.body = body;
    const head = new THREE.Group();
    r.place(head, 0, 9.5, 7, 0, 0, 0);
    head.add(r.mesh("head", () => k.fuse([
      k.mv(k.box(9, 8, 8, {
        all: (p) => p.base(P),
        front: (p) => {
          p.base(P);
          p.f("#ffffff", 0, 2, 2, 2).f("#1c1414", 1, 2, 1, 2);
          p.f("#ffffff", 7, 2, 2, 2).f("#1c1414", 7, 2, 1, 2);
          p.f(PD, 2, 3, 5, 4);
          p.dots(PH, [2, 7, 6, 7, 3, 7, 5, 7]);
        },
        side: (p) => { p.base(P); p.dots(PD, [2, 5, 3, 5, 6, 2]); },
      }), 0, 1.5, 3.5),
      // snout
      k.mv(k.box(5, 3, 2, {
        all: (p) => p.base(PL),
        front: (p) => { p.base(PL, 0.04); p.f(PH, 1, 1, 1, 1).f(PH, 3, 1, 1, 1); p.f(PD, 0, 2, 5, 1); },
      }), 0, 0.5, 8),
    ])));
    const ear = (key: string, sx: number) => r.mesh(key, () => k.mv(k.box(3, 3, 1, {
      all: (p) => { p.base(PD); p.f(P, 0, 0, 3, 1); },
      back: (p) => p.base(P),
    }), 0, -1, 0.3), 3.4 * sx, 5.6, 6.6, 0.55, 0, -0.25 * sx);
    parts.earL = ear("earL", 1);
    parts.earR = ear("earR", -1);
    head.add(parts.earL, parts.earR);
    parts.head = head;
    // curly tail
    parts.tail = r.mesh("tail", () => k.fuse([
      k.mv(k.box(1, 3, 1, { all: (p) => p.base(PD) }), 0, 0.5, -0.5),
      k.mv(k.box(2, 1, 1, { all: (p) => p.base(PD) }), 0.5, 2.5, -0.5),
      k.mv(k.box(1, 1, 1, { all: (p) => p.base(PH) }), 1.5, 1.5, -0.5),
    ]), 0, 9.5, -7.5);
    root.add(parts.legL, parts.legR, parts.legBL, parts.legBR, body, head, parts.tail);
    return done(g, root, kind, 1.0, 0.48, parts, r);
  }

  if (kind === "chicken") {
    const k = skinOf(kind, PX);
    const r = new Rig(k);
    const W = "#f5f2e8", WD = "#d9d5c8", O = "#eea22b", OD = "#c57f1c", R = "#d93a2e", RD = "#a82a22";
    const leg = () => k.fuse([
      k.mv(k.box(1, 4, 1, { all: (p) => p.base(O, 0.05) }), 0, -2, 0),
      k.mv(k.box(3, 1, 3, { all: (p) => p.base(O, 0.05), top: (p) => { p.base(O, 0.05); p.dots(OD, [1, 0, 0, 1, 2, 1]); } }), 0, -4.5, 0.8),
    ]);
    parts.legL = r.mesh("leg", leg, 1.6, 5, 0);
    parts.legR = r.mesh("leg", leg, -1.6, 5, 0);
    const feathers: Paint = (p) => { p.base(W, 0.05); for (let y = 2; y < p.h; y += 3) for (let x = y % 2; x < p.w; x += 3) p.dots(WD, [x, y]); };
    const body = r.mesh("body", () => k.fuse([
      k.mv(k.box(6, 6, 8, { all: feathers, bottom: (p) => p.base(WD) }), 0, 0, 0),
      // perky tail feathers
      k.mv(k.box(4, 5, 2, { all: feathers, top: (p) => p.base(WD) }), 0, 3.2, -4.4, -0.45),
    ]), 0, 7.6, 0);
    parts.body = body;
    const wing = () => k.mv(k.box(1, 4, 6, {
      all: (p) => p.base(W, 0.05),
      side: (p, w, h) => { p.base(W, 0.05); p.f(WD, 0, h - 1, w, 1).dots(WD, [2, 1, 4, 2, 5, 1, 1, 2]); },
    }), 0, -2, 0);
    parts.armL = r.mesh("wing", wing, 3.5, 10, 0);
    parts.armR = r.mesh("wing", wing, -3.5, 10, 0);
    const head = new THREE.Group();
    r.place(head, 0, 9.6, 3, 0, 0, 0);
    head.add(r.mesh("head", () => k.fuse([
      k.mv(k.box(4, 6, 4, {
        all: (p) => p.base(W, 0.05),
        front: (p) => { p.base(W, 0.05); p.f("#16130f", 0, 1, 1, 2).f("#16130f", 3, 1, 1, 2); },
        side: (p) => { p.base(W, 0.05); p.f("#16130f", 0, 1, 2, 2).dots("#ffffff", [1, 1]); },
      }), 0, 3, 1),
      // comb
      k.mv(k.box(1, 2, 3, { all: (p) => p.base(R, 0.05), side: (p) => { p.base(R, 0.05); p.dots(RD, [1, 0]); } }), 0, 6.8, 1.2),
      k.mv(k.box(1, 1, 1, { all: (p) => p.base(R, 0.05) }), 0, 6.4, 3),
      // beak and wattle
      k.mv(k.box(2, 2, 2, { all: (p) => p.base(O, 0.05), front: (p) => { p.base(O, 0.05); p.f(OD, 0, 1, 2, 1); }, side: (p) => { p.base(O, 0.05); p.f(OD, 0, 1, 2, 1); } }), 0, 3, 3.9),
      k.mv(k.box(1, 2, 1, { all: (p) => p.base(R, 0.05) }), 0, 1.2, 3.3),
    ])));
    parts.head = head;
    root.add(parts.legL, parts.legR, body, parts.armL, parts.armR, head);
    return done(g, root, kind, 1.05, 0.3, parts, r);
  }

  if (kind === "cow") {
    const k = skinOf(kind, PX);
    const r = new Rig(k);
    const C = "#6f4a2c", CD = "#4d321c", Wt = "#ece6d8", MZ = "#e6bfa6", MD = "#b98a74", HO = "#2c211a";
    const leg = (sock: boolean) => () => k.mv(k.box(4, 8, 4, {
      all: (p, w, h) => { p.base(sock ? Wt : C); if (sock) p.grain(C, 0, 0, w, 3).dots(C, [1, 3, 3, 3]); p.f(HO, 0, h - 2, w, 2); },
      bottom: (p) => p.base(HO),
    }), 0, -4, 0);
    parts.legL = r.mesh("legS", leg(true), 4, 8, 7);
    parts.legR = r.mesh("leg", leg(false), -4, 8, 7);
    parts.legBL = r.mesh("leg", leg(false), 4, 8, -7);
    parts.legBR = r.mesh("legS", leg(true), -4, 8, -7);
    const body = r.mesh("body", () => k.fuse([
      k.box(12, 10, 20, {
        all: (p) => p.base(C),
        left: (p) => {
          p.base(C);
          p.grain(Wt, 3, 0, 6, 5, 0.04).grain(Wt, 4, 5, 3, 2, 0.04).grain(Wt, 13, 4, 5, 6, 0.04).grain(Wt, 12, 6, 1, 3, 0.04);
          p.dots(C, [3, 0, 8, 4, 13, 4, 17, 9]).dots(CD, [1, 7, 10, 8]);
        },
        right: (p) => {
          p.base(C);
          p.grain(Wt, 1, 2, 4, 6, 0.04).grain(Wt, 5, 4, 2, 3, 0.04).grain(Wt, 10, 0, 7, 4, 0.04).grain(Wt, 12, 4, 3, 2, 0.04);
          p.dots(C, [1, 2, 4, 7, 10, 0, 16, 3]).dots(CD, [8, 7, 18, 6]);
        },
        top: (p) => {
          p.base(C);
          p.grain(Wt, 0, 3, 3, 5, 0.04).grain(Wt, 8, 11, 4, 6, 0.04).grain(Wt, 4, 0, 5, 3, 0.04).grain(Wt, 3, 13, 3, 2, 0.04);
        },
        front: (p) => { p.base(C); p.grain(Wt, 3, 5, 6, 5, 0.04).dots(C, [3, 5, 8, 5]); },
        back: (p) => { p.base(C); p.grain(Wt, 0, 0, 4, 4, 0.04); },
        bottom: (p) => p.base(Wt),
      }),
      // udder
      k.mv(k.box(4, 2, 5, { all: (p) => p.base("#efaaa6") }), 0, -5.6, -4),
    ]), 0, 12.5, 0);
    parts.body = body;
    const head = new THREE.Group();
    r.place(head, 0, 16, 9.5, 0, 0, 0);
    head.add(r.mesh("head", () => k.fuse([
      k.mv(k.box(8, 8, 7, {
        all: (p) => p.base(C),
        front: (p) => {
          p.base(C);
          // white blaze
          p.grain(Wt, 3, 0, 2, 8, 0.04).grain(Wt, 2, 0, 4, 2, 0.04);
          p.f("#ffffff", 0, 2, 2, 2).f("#16110c", 1, 2, 1, 2);
          p.f("#ffffff", 6, 2, 2, 2).f("#16110c", 6, 2, 1, 2);
        },
        top: (p) => { p.base(C); p.grain(Wt, 2, 4, 4, 3, 0.04); p.f(CD, 2, 1, 4, 2); },
        side: (p) => { p.base(C); p.dots(CD, [3, 5, 5, 2]); },
      }), 0, 1.5, 3.2),
      // muzzle
      k.mv(k.box(6, 4, 2, {
        all: (p) => p.base(MZ, 0.05),
        front: (p) => { p.base(MZ, 0.05); p.f(MD, 1, 1, 1, 1).f(MD, 4, 1, 1, 1); p.f(MD, 1, 3, 4, 1); },
      }), 0, -0.5, 7.2),
      // horns and ears
      k.mv(k.box(1, 3, 1, { all: (p) => { p.base("#e9e4d2", 0.04); p.f("#c9c2ac", 0, 2, 1, 1); } }), 3.4, 6.6, 2.5, 0, 0, -0.25),
      k.mv(k.box(1, 3, 1, { all: (p) => { p.base("#e9e4d2", 0.04); p.f("#c9c2ac", 0, 2, 1, 1); } }), -3.4, 6.6, 2.5, 0, 0, 0.25),
      k.mv(k.box(2, 2, 1, { all: (p) => { p.base(C); p.dots("#d9a59c", [0, 1]); } }), 5, 3.6, 2, 0, 0, -0.3),
      k.mv(k.box(2, 2, 1, { all: (p) => { p.base(C); p.dots("#d9a59c", [1, 1]); } }), -5, 3.6, 2, 0, 0, 0.3),
    ])));
    parts.head = head;
    parts.tail = r.mesh("tail", () => k.mv(k.box(1, 9, 1, { all: (p, w, h) => { p.base(C); p.f(CD, 0, h - 3, w, 3); } }), 0, -4.5, 0), 0, 17, -10.2, 0.22, 0, 0);
    root.add(parts.legL, parts.legR, parts.legBL, parts.legBR, body, head, parts.tail);
    return done(g, root, kind, 1.5, 0.6, parts, r);
  }

  if (kind === "horse") {
    const k = skinOf(kind, PX);
    const r = new Rig(k);
    const H = "#8f5d32", HD = "#6d4424", M = "#3a2513", MDk = "#27180c", Wt = "#ece6d8", HO = "#231710";
    const leg = (sock: boolean) => () => k.mv(k.box(3, 12, 3, {
      all: (p, w, h) => { p.base(H); p.dots(HD, [1, 5]); if (sock) p.grain(Wt, 0, h - 5, w, 3, 0.04).dots(Wt, [1, h - 6]); p.f(HO, 0, h - 2, w, 2); },
      bottom: (p) => p.base(HO),
    }), 0, -6, 0);
    parts.legL = r.mesh("legS", leg(true), 3, 12, 8.5);
    parts.legR = r.mesh("leg", leg(false), -3, 12, 8.5);
    parts.legBL = r.mesh("leg", leg(false), 3, 12, -8.5);
    parts.legBR = r.mesh("leg", leg(false), -3, 12, -8.5);
    const body = r.mesh("body", () => k.fuse([
      k.box(9, 9, 22, {
        all: (p) => p.base(H),
        side: (p) => { p.base(H); p.f(shade(H, 0.1), 3, 1, 9, 1); p.dots(HD, [4, 6, 12, 7, 18, 3, 19, 4, 8, 4]); p.f(HD, 0, 8, 22, 1); },
        top: (p) => { p.base(H); p.f(HD, 4, 0, 1, 22); },
        bottom: (p) => p.base(HD),
      }),
      // neck, leaning forward, with the mane running down the back of it
      k.mv(k.box(4, 11, 6, { all: (p) => p.base(H), side: (p) => { p.base(H); p.dots(HD, [1, 3, 3, 7]); } }), 0, 6.6, 11.4, 0.5),
      k.mv(k.box(2, 12, 2, { all: (p) => { p.base(M); p.dots(MDk, [0, 2, 1, 5, 0, 8, 1, 10]); } }), 0, 7.6, 8.0, 0.5),
    ]), 0, 15.5, 0);
    parts.body = body;
    const head = new THREE.Group();
    r.place(head, 0, 26.2, 13.2, 0.3, 0, 0);
    head.add(r.mesh("head", () => k.fuse([
      k.mv(k.box(5, 5, 10, {
        all: (p) => p.base(H),
        side: (p) => {
          p.base(H);
          // eye, then the darker muzzle
          p.f("#16110c", 5, 1, 2, 2).dots("#ffffff", [6, 1]);
          p.grain(HD, 0, 0, 3, 5).dots(HO, [1, 3]);
        },
        top: (p) => { p.base(H); p.grain(Wt, 2, 2, 1, 8, 0.04).grain(Wt, 1, 5, 3, 2, 0.04); p.grain(HD, 0, 7, 5, 3); p.grain(Wt, 2, 7, 1, 3, 0.04); },
        front: (p) => { p.base(HD); p.f(HO, 1, 3, 1, 1).f(HO, 3, 3, 1, 1); p.grain(Wt, 2, 0, 1, 2, 0.04); },
        bottom: (p) => p.base(HD),
      }), 0, 0.5, 2.5),
      // forelock and ears
      k.mv(k.box(3, 2, 3, { all: (p) => { p.base(M); p.dots(MDk, [1, 1]); } }), 0, 3.6, -0.6),
      k.mv(k.box(1, 2, 1, { all: (p) => p.base(HD) }), 1.8, 4, -2),
      k.mv(k.box(1, 2, 1, { all: (p) => p.base(HD) }), -1.8, 4, -2),
    ])));
    parts.head = head;
    parts.tail = r.mesh("tail", () => k.mv(k.box(2, 11, 2, { all: (p) => { p.base(M); p.dots(MDk, [0, 3, 1, 6, 0, 9]); } }), 0, -5.5, 0), 0, 19.5, -11.2, 0.3, 0, 0);
    root.add(parts.legL, parts.legR, parts.legBL, parts.legBR, body, head, parts.tail);
    return done(g, root, kind, 1.9, 0.55, parts, r);
  }

  if (kind === "trader") {
    const k = skinOf(kind, 0.071);
    const r = new Rig(k);
    const RB = "#2e5a88", RD = "#234569", RL = "#3f71a6", GO = "#e3b743", GD = "#b78a25";
    const SK = "#d9a877", SD = "#b98558", BT = "#4a3220", LE = "#7b5330", LD = "#5b3b20", GR = "#d6d6cf", GRD = "#aeaea6";
    const boot = () => k.mv(k.box(3, 3, 4, { all: (p, w, h) => { p.base(BT); p.f(shade(BT, -0.3), 0, h - 1, w, 1); } }), 0, -1.5, 0.5);
    parts.legL = r.mesh("boot", boot, 2.3, 3, 0);
    parts.legR = r.mesh("boot", boot, -2.3, 3, 0);
    const robe = (front: boolean): Paint => (p, w, h) => {
      p.base(RB);
      p.f(RL, 0, 0, w, 1);
      // belt
      p.f(LE, 0, 6, w, 1).f(LD, 0, 7, w, 1);
      if (front) {
        p.f(GO, 4, 6, 2, 2).dots(GD, [4, 7, 5, 6]);
        p.f(RD, 4, 8, 1, 5).dots(RD, [4, 2, 4, 4]);
        // coin pouch
        p.f(LE, 6, 8, 2, 2).dots(GO, [7, 8]);
      } else {
        for (let x = 2; x < w; x += 3) p.f(RD, x, 8, 1, 5);
      }
      // gold hem
      p.f(GO, 0, h - 3, w, 1).f(RD, 0, h - 1, w, 1);
      for (let x = 0; x < w; x += 2) p.dots(GD, [x, h - 3]);
    };
    const body = r.mesh("body", () => k.fuse([
      k.box(9, 15, 6, { front: robe(true), all: robe(false), top: (p) => p.base(RD), bottom: (p) => p.base(RD) }),
      // pack with a bedroll on top
      k.mv(k.box(7, 8, 3, {
        all: (p) => { p.base(LE); p.f(LD, 0, 0, p.w, 1).f(LD, 0, 7, p.w, 1); },
        back: (p) => { p.base(LE); p.f(LD, 0, 0, 7, 1).f(LD, 1, 3, 5, 3).f(GO, 3, 4, 1, 1).f(LD, 0, 7, 7, 1); },
      }), 0, 1.5, -4.5),
      k.mv(k.box(9, 3, 3, {
        all: (p) => { p.base("#b4443a"); p.f("#e8dcc0", 2, 0, 1, 3).f("#e8dcc0", 6, 0, 1, 3); },
        side: (p) => { p.base("#8f342c"); p.dots("#e8dcc0", [1, 1]); },
      }), 0, 7, -4.5),
    ]), 0, 10, 0);
    parts.body = body;
    // a lantern swinging from the pack
    const lamp = glowBox("#ffd45a", k.unit * 2, k.unit * 2.6, k.unit * 2);
    r.place(lamp, -4.8, 9.6, -4.6);
    const arm = () => k.mv(k.box(3, 10, 3, {
      all: (p, w, h) => { p.base(RB); p.f(RL, 0, 0, w, 1); p.f(GO, 0, h - 3, w, 1); p.grain(SK, 0, h - 2, w, 2, 0.05); },
      bottom: (p) => p.base(SD),
    }), 0, -4.2, 0);
    parts.armL = r.mesh("arm", arm, 6, 16.8, 0, 0, 0, 0.06);
    parts.armR = r.mesh("arm", arm, -6, 16.8, 0, 0, 0, -0.06);
    const head = new THREE.Group();
    r.place(head, 0, 17.5, 0, 0, 0, 0);
    const hood: Paint = (p) => { p.base(RD); p.dots(RB, [1, 2, 5, 4, 3, 6]); };
    head.add(r.mesh("head", () => k.fuse([
      k.mv(k.box(8, 8, 8, {
        all: hood,
        front: (p) => {
          p.base(SK, 0.05);
          // hood frames the face
          p.f(RD, 0, 0, 8, 1).f(RD, 0, 1, 1, 7).f(RD, 7, 1, 1, 7).f(GO, 1, 1, 6, 1);
          p.dots(GD, [2, 1, 5, 1]);
          // bushy brows, kind eyes
          p.f(GRD, 1, 2, 2, 1).f(GRD, 5, 2, 2, 1);
          p.f("#ffffff", 1, 3, 2, 1).f("#2a3d6b", 2, 3, 1, 1);
          p.f("#ffffff", 5, 3, 2, 1).f("#2a3d6b", 5, 3, 1, 1);
          p.f(SD, 3, 4, 2, 1).dots("#d98f7c", [1, 5, 6, 5]);
          // a big friendly moustache
          p.f(GR, 2, 5, 4, 1).dots(GR, [1, 6, 2, 6, 5, 6, 6, 6]).dots("#7a4a3a", [3, 6, 4, 6]);
          p.f(GR, 2, 7, 4, 1);
        },
        side: (p) => { p.base(RD); p.f(GO, 0, 1, 1, 7).dots(GD, [0, 3, 0, 6]).dots(RB, [3, 3, 5, 5]); },
      }), 0, 4, 0),
      // beard
      k.mv(k.box(4, 3, 1, { all: (p) => { p.base(GR, 0.05); p.dots(GRD, [1, 1, 2, 2]); } }), 0, 0.6, 4.3),
      // the floppy tip of the hood
      k.mv(k.box(5, 2, 5, { all: hood }), 0, 8.6, -1.2, -0.25),
      k.mv(k.box(3, 2, 3, { all: hood }), 0, 9.6, -3.2, -0.7),
    ])));
    parts.head = head;
    root.add(parts.legL, parts.legR, body, lamp, parts.armL, parts.armR, head);
    return done(g, root, kind, 2.0, 0.42, parts, r);
  }

  // bunny (pet companion): grey-brown with a cream tummy and a white bobtail
  const k = skinOf(kind, 0.066);
  const r = new Rig(k);
  const F = "#9a8672", FD = "#7b6957", CR = "#e6dccb", PK = "#e7a3a8";
  const foot = () => k.mv(k.box(2, 2, 4, { all: (p) => p.base(F), front: (p) => p.base(CR, 0.04), bottom: (p) => p.base(CR, 0.04) }), 0, -1, 0.5);
  parts.legL = r.mesh("foot", foot, 2.4, 2, -1.5);
  parts.legR = r.mesh("foot", foot, -2.4, 2, -1.5);
  const body = r.mesh("body", () => k.fuse([
    k.box(6, 5, 8, {
      all: (p) => p.base(F),
      side: (p) => { p.base(F); p.dots(FD, [2, 1, 5, 3, 6, 1]); p.grain(CR, 0, 4, 3, 1, 0.04); },
      front: (p) => { p.base(F); p.grain(CR, 1, 2, 4, 3, 0.04); },
      top: (p) => { p.base(F); p.f(FD, 2, 0, 2, 5); },
      bottom: (p) => p.base(CR, 0.04),
    }),
    // front paws
    k.mv(k.box(2, 2, 2, { all: (p) => p.base(CR, 0.04), top: (p) => p.base(F) }), 1.8, -2.6, 3.6),
    k.mv(k.box(2, 2, 2, { all: (p) => p.base(CR, 0.04), top: (p) => p.base(F) }), -1.8, -2.6, 3.6),
  ]), 0, 3.6, 0);
  parts.body = body;
  const head = new THREE.Group();
  r.place(head, 0, 5.6, 3, 0, 0, 0);
  head.add(r.mesh("head", () => k.mv(k.box(5, 5, 5, {
    all: (p) => p.base(F),
    front: (p) => {
      p.base(F);
      p.f("#17120e", 0, 1, 1, 2).f("#17120e", 4, 1, 1, 2).dots("#ffffff", [0, 1, 4, 1]);
      p.grain(CR, 1, 3, 3, 2, 0.04);
      p.dots(PK, [2, 2]).dots("#ffffff", [2, 4]).dots(FD, [2, 3]);
    },
    side: (p) => { p.base(F); p.f("#17120e", 0, 1, 1, 2); p.dots(FD, [3, 3]); p.grain(CR, 0, 3, 1, 2, 0.04); },
    top: (p) => { p.base(F); p.f(FD, 2, 0, 1, 4); },
  }), 0, 2.2, 1.5)));
  const ear = () => k.mv(k.box(2, 6, 1, {
    all: (p) => p.base(F),
    front: (p) => { p.base(F); p.f(PK, 0, 1, 1, 4).f(shade(PK, -0.12), 1, 2, 1, 3); p.f(F, 1, 1, 1, 1); },
    top: (p) => p.base(FD),
  }), 0, 3, 0);
  parts.earL = r.mesh("ear", ear, 1.4, 4.5, 0.6, -0.1, 0, -0.12);
  parts.earR = r.mesh("ear", ear, -1.4, 4.5, 0.6, -0.1, 0, 0.12);
  parts.earR.scale.x = -1; // mirror, so the pink faces inwards on both
  head.add(parts.earL, parts.earR);
  parts.head = head;
  parts.tail = r.mesh("tail", () => k.box(2, 2, 2, { all: (p) => p.base("#f4f0e6", 0.04) }), 0, 4.2, -4.6);
  root.add(parts.legL, parts.legR, body, head, parts.tail);
  return done(g, root, kind, 1.0, 0.28, parts, r);
}
