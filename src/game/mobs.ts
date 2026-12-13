import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MobTextures } from "./textures";
import { isDark } from "./theme";
import { createBlockyMob, DUST } from "./mobsBlocky";

export type MobKind = "zombie" | "sheep" | "pig" | "chicken" | "cow" | "horse" | "bunny" | "trader";

export interface MobParts {
  /** everything that squashes, bobs and waddles (pivot at the feet) */
  root?: THREE.Object3D;
  body?: THREE.Object3D;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  legBL?: THREE.Object3D;
  legBR?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  head?: THREE.Object3D;
  eyes?: THREE.Object3D[];
  earL?: THREE.Object3D;
  earR?: THREE.Object3D;
  tail?: THREE.Object3D;
  /** floppy bit on top of the head (nightcap) */
  cap?: THREE.Object3D;
}

// ---------------------------------------------------------------------------
// Plush sculpting: every creature is a handful of merged, vertex-coloured blobs
// (ellipsoids, capsules, cones) so a whole animal costs ~10 draw calls and one
// shared material, yet reads as a soft rounded toy rather than a stack of boxes.
// ---------------------------------------------------------------------------

type V3 = [number, number, number];

const BASE = {
  hi: new THREE.SphereGeometry(1, 18, 12),
  lo: new THREE.SphereGeometry(1, 12, 8),
};
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _col = new THREE.Color();

export class Sculpt {
  private geos: THREE.BufferGeometry[] = [];

  /** Take ownership of `g`, move it into place and paint it. */
  private put(g: THREE.BufferGeometry, col: string, pos: V3, rot?: V3, scale?: V3, flat = false): this {
    _euler.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0);
    _quat.setFromEuler(_euler);
    _pos.set(pos[0], pos[1], pos[2]);
    _scl.set(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
    g.applyMatrix4(_mat4.compose(_pos, _quat, _scl));
    const n = g.getAttribute("normal");
    const colors = new Float32Array(n.count * 3);
    _col.set(col);
    for (let i = 0; i < n.count; i++) {
      // Baked "plush" shading: undersides lean lavender, tops get a kiss of light,
      // so nothing ever goes grey no matter what the scene lights are doing.
      const ny = flat ? 1 : n.getY(i);
      const under = Math.max(0, -ny * 0.5 + 0.35) * 0.42;
      const top = Math.max(0, ny) * 0.07;
      colors[i * 3] = _col.r * (1 - under * 0.34) + top * (1 - _col.r);
      colors[i * 3 + 1] = _col.g * (1 - under * 0.44) + top * (1 - _col.g);
      colors[i * 3 + 2] = _col.b * (1 - under * 0.1) + top * (1 - _col.b);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.geos.push(g);
    return this;
  }

  /** Ellipsoid. */
  ball(col: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, rot?: V3, lo = false): this {
    return this.put((lo ? BASE.lo : BASE.hi).clone(), col, [x, y, z], rot, [rx, ry, rz]);
  }

  /** Small low-poly ellipsoid for details. */
  dot(col: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, rot?: V3): this {
    return this.ball(col, x, y, z, rx, ry, rz, rot, true);
  }

  /** Unshaded detail (eyes, highlights): keeps its exact colour. */
  ink(col: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, rot?: V3): this {
    return this.put(BASE.lo.clone(), col, [x, y, z], rot, [rx, ry, rz], true);
  }

  /** Capsule centred on (x,y,z), `len` is the full tip-to-tip length along its local Y. */
  cap(col: string, x: number, y: number, z: number, r: number, len: number, rot?: V3): this {
    return this.put(new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2), 4, 10), col, [x, y, z], rot);
  }

  /** Capsule hanging down from the origin — a limb with its pivot at the hip/shoulder. */
  limb(col: string, r: number, len: number): this {
    return this.cap(col, 0, -len / 2 + r * 0.5, 0, r, len);
  }

  cone(col: string, x: number, y: number, z: number, r: number, h: number, rot?: V3): this {
    return this.put(new THREE.ConeGeometry(r, h, 10, 1), col, [x, y, z], rot);
  }

  /** A little "u" smile (or any torus arc) facing +Z. */
  smile(col: string, x: number, y: number, z: number, w: number, tube = 0.012, arc = Math.PI * 0.8, rot?: V3): this {
    const g = new THREE.TorusGeometry(w, tube, 5, 10, arc);
    g.rotateZ(Math.PI + (Math.PI - arc) / 2);
    g.translate(0, w * 0.6, 0);
    return this.put(g, col, [x, y, z], rot, undefined, true);
  }

  ring(col: string, x: number, y: number, z: number, R: number, tube: number, rot?: V3): this {
    return this.put(new THREE.TorusGeometry(R, tube, 6, 14), col, [x, y, z], rot);
  }

  /** Any indexed geometry, already positioned. */
  raw(g: THREE.BufferGeometry, col: string): this {
    return this.put(g, col, [0, 0, 0], undefined, undefined, true);
  }

  build(): THREE.BufferGeometry {
    const out = mergeGeometries(this.geos, false)!;
    this.geos.forEach((g) => g.dispose());
    this.geos = [];
    return out;
  }
}

/**
 * Plush shading: ordinary Lambert lighting pushed through a soft square-root
 * curve with a faint violet floor. Lit sides stay candy-bright, shaded sides
 * fall off gently instead of going dark, and night just dims everything a bit —
 * whatever the scene's light intensities happen to be.
 */
function plushMaterial(map?: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: map ?? null });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `{
        vec3 plushL = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.001));
        outgoingLight = diffuseColor.rgb * (sqrt(max(plushL, vec3(0.0))) * 1.26 + vec3(0.05, 0.035, 0.09)) + totalEmissiveRadiance;
      }
      #include <opaque_fragment>`
    );
  };
  m.customProgramCacheKey = () => "plush-v1";
  return m;
}

/** One shared material for every vertex-coloured plush part in the game. */
export const PLUSH = plushMaterial();

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: (s: Sculpt) => void): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    const s = new Sculpt();
    make(s);
    g = s.build();
    geoCache.set(key, g);
  }
  return g;
}

const texMats = new WeakMap<THREE.Texture, THREE.MeshLambertMaterial>();
function texMat(tex: THREE.Texture): THREE.MeshLambertMaterial {
  let m = texMats.get(tex);
  if (!m) {
    m = plushMaterial(tex);
    texMats.set(tex, m);
  }
  return m;
}

function part(key: string, make: (s: Sculpt) => void, mat: THREE.Material = PLUSH): THREE.Mesh {
  return new THREE.Mesh(geo(key, make), mat);
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.userData.r0 = [rx, ry, rz];
  return o;
}

// ---- palette ----
const INK = "#4b3168";
const BLUSH = "#ff8fbd";
const CREAM = "#fff8ee";
const PINK = "#ff9ecb";
const PINK_DEEP = "#ff6fae";
const LAV = "#c9b3ff";
const MINT = "#9eecc4";
const LEMON = "#fff3a6";
const SUN = "#ffc857";
const SKY = "#8fd3ff";
const CORAL = "#ff8a80";

export const WOOL_COLORS = ["#ffc9e4", "#c6e8ff", "#dccdff", "#c8f6de", "#fff7ea", "#fff2b3"];

interface HeadShape { cx: number; cy: number; cz: number; rx: number; ry: number; rz: number }

/** Z of the front surface of an ellipsoid head at (x, y) in head space. */
function surf(h: HeadShape, x: number, y: number): number {
  const k = 1 - ((x - h.cx) / h.rx) ** 2 - ((y - h.cy) / h.ry) ** 2;
  return h.cz + h.rz * Math.sqrt(Math.max(0.02, k));
}

/** Big shiny eye: plum ball, one large and one tiny sparkle. */
function eyeGeo(r: number): THREE.BufferGeometry {
  return geo(`eye|${r}`, (s) => {
    s.ink(INK, 0, 0, 0, r, r * 1.14, r * 0.55);
    s.ink("#ffffff", r * 0.3, r * 0.42, r * 0.42, r * 0.36, r * 0.36, r * 0.22);
    s.ink("#ffffff", -r * 0.34, -r * 0.38, r * 0.46, r * 0.17, r * 0.17, r * 0.12);
  });
}

function addEyes(headG: THREE.Object3D, parts: MobParts, h: HeadShape, ex: number, ey: number, r: number, toe = 0.28): void {
  const z = surf(h, ex, ey) - r * 0.2;
  const g = eyeGeo(r);
  const l = at(new THREE.Mesh(g, PLUSH), -ex, ey, z, 0, -toe, 0);
  const rr = at(new THREE.Mesh(g, PLUSH), ex, ey, z, 0, toe, 0);
  headG.add(l, rr);
  parts.eyes = [l, rr];
}

/** Rosy cheeks + tiny smile, sculpted straight onto the head blob. */
function addFace(s: Sculpt, h: HeadShape, cheekX: number, cheekY: number, cheekR: number, mouthY: number, mouthW: number, blush = BLUSH): void {
  const cz = surf(h, cheekX, cheekY);
  s.ink(blush, -cheekX, cheekY, cz - cheekR * 0.12, cheekR, cheekR * 0.7, cheekR * 0.3, [0, -0.5, 0]);
  s.ink(blush, cheekX, cheekY, cz - cheekR * 0.12, cheekR, cheekR * 0.7, cheekR * 0.3, [0, 0.5, 0]);
  if (mouthW > 0) s.smile(INK, 0, mouthY, surf(h, 0, mouthY) + 0.004, mouthW, Math.max(0.009, mouthW * 0.24));
}

function legGeo(key: string, col: string, hoof: string, r: number, len: number): THREE.BufferGeometry {
  return geo(key, (s) => {
    s.limb(col, r, len);
    s.dot(hoof, 0, -len + r * 0.62, 0.005, r * 1.12, r * 0.66, r * 1.16);
  });
}

function fourLegs(parts: MobParts, root: THREE.Object3D, g: THREE.BufferGeometry, x: number, y: number, zf: number, zb: number): void {
  const mk = (px: number, pz: number) => at(new THREE.Mesh(g, PLUSH), px, y, pz);
  parts.legL = mk(-x, zf);
  parts.legR = mk(x, zf);
  parts.legBL = mk(-x, zb);
  parts.legBR = mk(x, zb);
  root.add(parts.legL, parts.legR, parts.legBL, parts.legBR);
}

function finish(g: THREE.Group, root: THREE.Group, kind: MobKind, h: number, radius: number, parts: MobParts): THREE.Group {
  parts.root = root;
  g.add(root);
  g.userData = { kind, h, radius, parts };
  return g;
}

// Soft, chubby, original plush-toy creatures.
export function createMob(kind: MobKind, tex: MobTextures): THREE.Group {
  // Dark Blocks: box-built pixel-art creatures instead (same hitboxes and parts)
  if (isDark()) return createBlockyMob(kind);
  const g = new THREE.Group();
  const root = new THREE.Group();
  const parts: MobParts = {};

  if (kind === "zombie") {
    // A sleepy mint goofball out sleepwalking in stripy pyjamas and a nightcap.
    const skin = "#b9f2d6";
    const pj = texMat(tex.pyjama);
    const leg = () => {
      const lg = new THREE.Group();
      lg.add(
        part("z-leg", (s) => s.limb("#ffffff", 0.14, 0.44), pj),
        part("z-slipper", (s) => {
          s.ball(PINK, 0, -0.43, 0.06, 0.15, 0.1, 0.21);
          s.dot("#ffffff", 0, -0.37, 0.2, 0.06);
          s.dot(PINK, -0.06, -0.3, 0.12, 0.03, 0.07, 0.025, [0.3, 0, 0.3]);
          s.dot(PINK, 0.06, -0.3, 0.12, 0.03, 0.07, 0.025, [0.3, 0, -0.3]);
        })
      );
      return lg;
    };
    parts.legL = at(leg(), -0.16, 0.52, 0);
    parts.legR = at(leg(), 0.16, 0.52, 0);
    const body = at(part("z-body", (s) => s.ball("#ffffff", 0, 0, 0, 0.37, 0.45, 0.31), pj), 0, 0.88, 0);
    const trim = part("z-trim", (s) => {
      s.dot(LEMON, 0, 1.02, 0.29, 0.04, 0.04, 0.025);
      s.dot(LEMON, 0, 0.86, 0.31, 0.04, 0.04, 0.025);
      s.dot(LEMON, 0, 0.7, 0.29, 0.04, 0.04, 0.025);
      s.ball(CREAM, 0, 1.24, 0.02, 0.25, 0.08, 0.22);
    });
    const arm = () => {
      const ag = new THREE.Group();
      ag.add(
        part("z-arm", (s) => s.limb("#ffffff", 0.115, 0.44), pj),
        part("z-hand", (s) => s.ball(skin, 0, -0.45, 0, 0.125, 0.125, 0.125))
      );
      return ag;
    };
    parts.armL = at(arm(), -0.37, 1.13, 0.04, -Math.PI / 2 + 0.3, 0, 0);
    parts.armR = at(arm(), 0.37, 1.13, 0.04, -Math.PI / 2 + 0.3, 0, 0);

    const H: HeadShape = { cx: 0, cy: 0.36, cz: 0.02, rx: 0.45, ry: 0.4, rz: 0.4 };
    const headG = at(new THREE.Group(), 0, 1.26, 0);
    headG.add(
      part("z-head", (s) => {
        s.ball(skin, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        s.dot(skin, -0.44, 0.34, 0, 0.09, 0.11, 0.07);
        s.dot(skin, 0.44, 0.34, 0, 0.09, 0.11, 0.07);
        addFace(s, H, 0.27, 0.2, 0.085, 0.13, 0.055);
        // heavy, droopy eyelids = permanently half asleep
        for (const sx of [-1, 1]) {
          const ex = 0.17 * sx;
          s.dot("#8fe3bf", ex, 0.395, surf(H, ex, 0.37) + 0.012, 0.1, 0.045, 0.05, [0.25, 0, -0.3 * sx]);
        }
        // nightcap: snug beanie with a creamy brim
        s.ball(LAV, 0, 0.5, -0.02, 0.43, 0.31, 0.4);
        s.ring(CREAM, 0, 0.5, -0.01, 0.415, 0.06, [Math.PI / 2 - 0.12, 0, 0]);
      })
    );
    addEyes(headG, parts, H, 0.17, 0.3, 0.072, 0.2);
    parts.cap = at(
      part("z-cap", (s) => {
        s.cone(LAV, 0, 0.25, 0, 0.29, 0.62);
        s.ring(PINK, 0, 0.1, 0, 0.215, 0.04, [Math.PI / 2, 0, 0]);
        s.ring(PINK, 0, 0.3, 0, 0.125, 0.035, [Math.PI / 2, 0, 0]);
        s.ball("#ffffff", 0, 0.58, 0, 0.115);
      }),
      0.05, 0.7, -0.04, -0.15, 0, -0.85
    );
    headG.add(parts.cap);
    parts.head = headG;
    parts.body = body;
    root.add(parts.legL, parts.legR, body, trim, parts.armL, parts.armR, headG);
    return finish(g, root, kind, 2.05, 0.42, parts);
  }

  if (kind === "sheep") {
    // A walking puff of cotton candy; every sheep picks its own pastel.
    const wi = Math.floor(Math.random() * WOOL_COLORS.length);
    const wool = WOOL_COLORS[wi];
    const face = "#fff0e4";
    fourLegs(parts, root, legGeo("sheep-leg", face, LAV, 0.095, 0.42), 0.23, 0.42, 0.3, -0.34);
    const body = at(
      part(`sheep-wool|${wi}`, (s) => {
        s.ball(wool, 0, 0, 0, 0.45, 0.4, 0.57);
        const puffs: [number, number, number, number][] = [
          [0, 0.3, 0.12, 0.24], [0.2, 0.28, -0.22, 0.23], [-0.2, 0.28, -0.22, 0.23], [0, 0.26, -0.42, 0.2],
          [0.36, 0.08, 0.22, 0.2], [-0.36, 0.08, 0.22, 0.2], [0.37, 0.06, -0.26, 0.21], [-0.37, 0.06, -0.26, 0.21],
          [0, 0.04, -0.52, 0.22], [0.2, 0.02, 0.44, 0.2], [-0.2, 0.02, 0.44, 0.2], [0.26, -0.2, 0.05, 0.22], [-0.26, -0.2, 0.05, 0.22],
        ];
        for (const [x, y, z, r] of puffs) s.ball(wool, x, y, z, r, r * 0.95, r, undefined, true);
      }),
      0, 0.76, -0.03
    );
    parts.tail = at(part(`sheep-tail|${wi}`, (s) => s.ball(wool, 0, 0, -0.14, 0.13, 0.13, 0.13, undefined, true)), 0, 0.8, -0.5);

    const H: HeadShape = { cx: 0, cy: 0.03, cz: 0.2, rx: 0.24, ry: 0.22, rz: 0.22 };
    const headG = at(new THREE.Group(), 0, 0.93, 0.5);
    headG.add(
      part(`sheep-head|${wi}`, (s) => {
        s.ball(face, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        addFace(s, H, 0.15, -0.03, 0.05, -0.09, 0.035);
        s.ink(PINK_DEEP, 0, -0.035, surf(H, 0, -0.035), 0.03, 0.02, 0.015);
        s.ball(wool, 0, 0.22, 0.14, 0.17, 0.13, 0.15, undefined, true);
        s.ball(wool, 0.14, 0.18, 0.08, 0.12, 0.11, 0.12, undefined, true);
        s.ball(wool, -0.14, 0.18, 0.08, 0.12, 0.11, 0.12, undefined, true);
        s.ball(wool, 0, 0.12, -0.02, 0.24, 0.2, 0.2, undefined, true);
      })
    );
    addEyes(headG, parts, H, 0.105, 0.05, 0.046);
    const ear = (sx: number) =>
      at(
        part(`sheep-ear|${sx}`, (s) => {
          s.dot(face, 0.11 * sx, 0, 0, 0.13, 0.06, 0.08);
          s.dot(PINK, 0.12 * sx, -0.012, 0.03, 0.09, 0.035, 0.05);
        }),
        0.19 * sx, 0.07, 0.14, 0, 0, -0.45 * sx
      );
    parts.earL = ear(-1);
    parts.earR = ear(1);
    headG.add(parts.earL, parts.earR);
    parts.head = headG;
    parts.body = body;
    root.add(body, parts.tail, headG);
    return finish(g, root, kind, 1.25, 0.55, parts);
  }

  if (kind === "pig") {
    const skin = "#ffadd2";
    const deep = "#ff7fb8";
    fourLegs(parts, root, legGeo("pig-leg", skin, PINK_DEEP, 0.1, 0.3), 0.22, 0.3, 0.26, -0.3);
    const body = at(
      part("pig-body", (s) => {
        s.ball(skin, 0, 0, 0, 0.4, 0.35, 0.52);
      }),
      0, 0.54, -0.06
    );
    parts.tail = at(
      part("pig-tail", (s) => {
        s.ring(deep, 0, 0.03, -0.07, 0.06, 0.022, [0, Math.PI / 2, 0]);
        s.dot(deep, 0, -0.02, -0.02, 0.03);
      }),
      0, 0.66, -0.54
    );
    const H: HeadShape = { cx: 0, cy: 0.08, cz: 0.18, rx: 0.32, ry: 0.28, rz: 0.27 };
    const headG = at(new THREE.Group(), 0, 0.6, 0.32);
    headG.add(
      part("pig-head", (s) => {
        s.ball(skin, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        addFace(s, H, 0.21, 0.0, 0.06, -0.12, 0.04);
        const sz = surf(H, 0, 0.03);
        s.ball(deep, 0, 0.03, sz + 0.01, 0.125, 0.095, 0.075);
        s.ink("#e0529b", -0.045, 0.035, sz + 0.075, 0.022, 0.032, 0.016);
        s.ink("#e0529b", 0.045, 0.035, sz + 0.075, 0.022, 0.032, 0.016);
      })
    );
    addEyes(headG, parts, H, 0.15, 0.17, 0.05);
    const ear = (sx: number) =>
      at(
        part(`pig-ear|${sx}`, (s) => {
          s.dot(skin, 0, 0.08, 0, 0.1, 0.12, 0.045);
          s.dot(deep, 0, 0.07, 0.02, 0.065, 0.085, 0.035);
        }),
        0.2 * sx, 0.27, 0.14, 0.55, 0, -0.5 * sx
      );
    parts.earL = ear(-1);
    parts.earR = ear(1);
    headG.add(parts.earL, parts.earR);
    parts.head = headG;
    parts.body = body;
    root.add(body, parts.tail, headG);
    return finish(g, root, kind, 1.0, 0.48, parts);
  }

  if (kind === "chicken") {
    const feather = "#fff5cc";
    const wingC = "#ffe793";
    const mkLeg = (sx: number) =>
      at(
        part("chick-leg", (s) => {
          s.limb(SUN, 0.026, 0.2);
          s.dot(SUN, 0, -0.185, 0.04, 0.06, 0.022, 0.085);
        }),
        0.1 * sx, 0.2, 0
      );
    parts.legL = mkLeg(-1);
    parts.legR = mkLeg(1);
    const body = at(
      part("chick-body", (s) => {
        s.ball(feather, 0, 0, 0, 0.25, 0.25, 0.29);
        s.ball("#fffdf2", 0, -0.05, 0.13, 0.18, 0.18, 0.19);
      }),
      0, 0.42, -0.03
    );
    parts.tail = at(
      part("chick-tail", (s) => {
        s.dot(wingC, 0, 0.1, -0.03, 0.05, 0.13, 0.04);
        s.dot(feather, -0.07, 0.08, -0.01, 0.045, 0.11, 0.035, [0, 0, 0.4]);
        s.dot(feather, 0.07, 0.08, -0.01, 0.045, 0.11, 0.035, [0, 0, -0.4]);
      }),
      0, 0.5, -0.26, -0.6, 0, 0
    );
    const wing = (sx: number) =>
      at(part("chick-wing", (s) => s.ball(wingC, 0, -0.12, -0.02, 0.05, 0.15, 0.19, undefined, true)), 0.235 * sx, 0.54, -0.02, 0, 0, 0.12 * sx);
    parts.armL = wing(-1);
    parts.armR = wing(1);
    const H: HeadShape = { cx: 0, cy: 0.17, cz: 0.06, rx: 0.21, ry: 0.2, rz: 0.2 };
    const headG = at(new THREE.Group(), 0, 0.6, 0.1);
    headG.add(
      part("chick-head", (s) => {
        s.ball(feather, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        addFace(s, H, 0.14, 0.11, 0.042, 0, 0);
        s.dot(CORAL, 0, 0.385, 0.12, 0.05, 0.06, 0.055);
        s.dot(CORAL, 0, 0.4, 0.04, 0.055, 0.075, 0.06);
        s.dot(CORAL, 0, 0.37, -0.04, 0.045, 0.055, 0.05);
        const bz = surf(H, 0, 0.13);
        s.cone(SUN, 0, 0.13, bz + 0.035, 0.055, 0.12, [Math.PI / 2, 0, 0]);
        s.dot(CORAL, 0, 0.055, bz - 0.005, 0.03, 0.045, 0.03);
      })
    );
    addEyes(headG, parts, H, 0.1, 0.2, 0.042);
    parts.head = headG;
    parts.body = body;
    root.add(parts.legL, parts.legR, body, parts.tail, parts.armL, parts.armR, headG);
    return finish(g, root, kind, 1.05, 0.3, parts);
  }

  if (kind === "cow") {
    const hide = "#fff6e9";
    const muzzle = "#ffc3dc";
    fourLegs(parts, root, legGeo("cow-leg", hide, LAV, 0.12, 0.5), 0.27, 0.5, 0.4, -0.44);
    const body = at(part("cow-body", (s) => s.ball("#ffffff", 0, 0, 0, 0.47, 0.42, 0.68), texMat(tex.cowHide)), 0, 0.9, -0.04);
    const trim = part("cow-trim", (s) => {
      s.ball(muzzle, 0, 0.52, -0.26, 0.15, 0.11, 0.17);
      s.dot(PINK_DEEP, -0.06, 0.43, -0.24, 0.025, 0.04, 0.025);
      s.dot(PINK_DEEP, 0.06, 0.43, -0.24, 0.025, 0.04, 0.025);
    });
    parts.tail = at(
      part("cow-tail", (s) => {
        s.cap(hide, 0, -0.2, 0, 0.025, 0.42);
        s.dot(PINK, 0, -0.42, 0, 0.065, 0.085, 0.065);
      }),
      0, 1.08, -0.68, 0.35, 0, 0
    );
    const H: HeadShape = { cx: 0, cy: 0.14, cz: 0.24, rx: 0.32, ry: 0.28, rz: 0.27 };
    const headG = at(new THREE.Group(), 0, 1.0, 0.5);
    headG.add(
      part("cow-head", (s) => {
        s.ball(hide, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        // lilac patch around one eye
        s.dot(LAV, 0.16, 0.21, surf(H, 0.16, 0.21) - 0.075, 0.125, 0.135, 0.09, [0, 0.4, 0]);
        addFace(s, H, 0.24, 0.07, 0.055, 0, 0);
        const mz = surf(H, 0, 0.02);
        s.ball(muzzle, 0, 0.02, mz - 0.03, 0.2, 0.13, 0.12);
        s.ink(PINK_DEEP, -0.07, 0.045, mz + 0.083, 0.024, 0.034, 0.016);
        s.ink(PINK_DEEP, 0.07, 0.045, mz + 0.083, 0.024, 0.034, 0.016);
        s.smile(INK, 0, -0.065, mz + 0.068, 0.04, 0.01);
        s.cone(LEMON, -0.15, 0.42, 0.2, 0.05, 0.14, [0, 0, 0.35]);
        s.cone(LEMON, 0.15, 0.42, 0.2, 0.05, 0.14, [0, 0, -0.35]);
        s.dot(PINK, 0, 0.4, 0.24, 0.09, 0.07, 0.08);
        // golden bell on a pink ribbon
        s.dot(PINK_DEEP, 0, -0.14, 0.26, 0.17, 0.035, 0.15);
        s.dot(SUN, 0, -0.2, 0.4, 0.065, 0.07, 0.065);
      })
    );
    addEyes(headG, parts, H, 0.16, 0.21, 0.056, 0.3);
    const ear = (sx: number) =>
      at(
        part(`cow-ear|${sx}`, (s) => {
          s.dot(hide, 0.1 * sx, 0, 0, 0.13, 0.065, 0.05);
          s.dot(PINK, 0.11 * sx, 0, 0.025, 0.085, 0.04, 0.035);
        }),
        0.27 * sx, 0.26, 0.2, 0, 0, -0.2 * sx
      );
    parts.earL = ear(-1);
    parts.earR = ear(1);
    headG.add(parts.earL, parts.earR);
    parts.head = headG;
    parts.body = body;
    root.add(body, trim, parts.tail, headG);
    return finish(g, root, kind, 1.5, 0.6, parts);
  }

  if (kind === "horse") {
    // A lavender pony with a rainbow mane.
    const coat = "#cfbfff";
    const sock = "#fff8ee";
    const rainbow = [PINK, SUN, LEMON, MINT, SKY, LAV];
    fourLegs(
      parts, root,
      geo("pony-leg", (s) => {
        s.limb(coat, 0.125, 0.76);
        s.cap(sock, 0, -0.55, 0, 0.132, 0.34);
        s.dot(PINK_DEEP, 0, -0.69, 0.005, 0.145, 0.075, 0.15);
      }),
      0.21, 0.76, 0.4, -0.46
    );
    const body = at(
      part("pony-body", (s) => {
        s.ball(coat, 0, 0, 0, 0.39, 0.4, 0.7);
        s.cap(coat, 0, 0.3, 0.56, 0.22, 0.7, [0.6, 0, 0]);
        // rainbow mane tumbling down the neck
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          s.ball(rainbow[i + 1], 0, 0.62 - t * 0.36, 0.5 - t * 0.3, 0.09, 0.14, 0.14, [0.6, 0, 0], true);
        }
        // little pink mark on each flank
        s.dot(PINK, 0.355, 0.06, -0.36, 0.04, 0.08, 0.08);
        s.dot(PINK, -0.355, 0.06, -0.36, 0.04, 0.08, 0.08);
      }),
      0, 1.08, -0.06
    );
    parts.tail = at(
      part("pony-tail", (s) => {
        s.cap(PINK, -0.08, -0.3, 0, 0.085, 0.64, [0, 0, -0.16]);
        s.cap(SKY, 0.08, -0.3, 0, 0.085, 0.64, [0, 0, 0.16]);
        s.cap(SUN, 0, -0.32, -0.04, 0.09, 0.7);
      }),
      0, 1.26, -0.72, 0.5, 0, 0
    );
    const H: HeadShape = { cx: 0, cy: 0.16, cz: 0.1, rx: 0.22, ry: 0.22, rz: 0.24 };
    const headG = at(new THREE.Group(), 0, 1.5, 0.64);
    headG.scale.setScalar(1.3);
    headG.add(
      part("pony-head", (s) => {
        s.ball(coat, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        s.ball(sock, 0, 0.07, 0.31, 0.16, 0.14, 0.17);
        s.ink(PINK_DEEP, -0.055, 0.1, 0.468, 0.02, 0.028, 0.014);
        s.ink(PINK_DEEP, 0.055, 0.1, 0.468, 0.02, 0.028, 0.014);
        s.smile(INK, 0, 0.0, 0.452, 0.04, 0.01);
        const cz = surf(H, 0.17, 0.09);
        s.ink(BLUSH, -0.17, 0.09, cz, 0.05, 0.035, 0.02, [0, -0.8, 0]);
        s.ink(BLUSH, 0.17, 0.09, cz, 0.05, 0.035, 0.02, [0, 0.8, 0]);
        s.ball(PINK, 0, 0.38, 0.14, 0.1, 0.09, 0.12, undefined, true);
        s.ball(SUN, 0.02, 0.33, 0.24, 0.08, 0.075, 0.08, undefined, true);
        s.ball(LEMON, 0, 0.36, 0.02, 0.09, 0.1, 0.1, undefined, true);
      })
    );
    addEyes(headG, parts, H, 0.125, 0.2, 0.055, 0.5);
    const ear = (sx: number) =>
      at(
        part(`pony-ear`, (s) => {
          s.cone(coat, 0, 0.09, 0, 0.065, 0.2);
          s.cone(PINK, 0, 0.08, 0.018, 0.04, 0.15);
        }),
        0.13 * sx, 0.31, 0.02, 0, 0, -0.3 * sx
      );
    parts.earL = ear(-1);
    parts.earR = ear(1);
    headG.add(parts.earL, parts.earR);
    parts.head = headG;
    parts.body = body;
    root.add(body, parts.tail, headG);
    return finish(g, root, kind, 1.9, 0.55, parts);
  }

  if (kind === "trader") {
    // The candy-shop keeper: stripy peppermint coat, cotton-candy buns, a giant lollipop.
    const skin = "#ffd9c0";
    const hair = PINK;
    const mkLeg = (sx: number) =>
      at(
        part("shop-leg", (s) => {
          s.limb("#b9a2f5", 0.135, 0.4);
          s.ball(CREAM, 0, -0.37, 0.05, 0.145, 0.09, 0.2);
        }),
        0.16 * sx, 0.46, 0
      );
    parts.legL = mkLeg(-1);
    parts.legR = mkLeg(1);
    const body = at(part("shop-body", (s) => s.ball("#ffffff", 0, 0, 0, 0.39, 0.48, 0.33), texMat(tex.apron)), 0, 0.88, 0);
    const trim = part("shop-trim", (s) => {
      // cream apron with a heart pocket and a bow tie
      s.ball(CREAM, 0, 0.78, 0.235, 0.25, 0.3, 0.125);
      s.dot(PINK_DEEP, -0.035, 0.74, 0.37, 0.045, 0.045, 0.02);
      s.dot(PINK_DEEP, 0.035, 0.74, 0.37, 0.045, 0.045, 0.02);
      s.dot(PINK_DEEP, 0, 0.705, 0.37, 0.05, 0.05, 0.02, [0, 0, Math.PI / 4]);
      s.dot(MINT, -0.09, 1.22, 0.24, 0.085, 0.06, 0.04, [0, 0, 0.3]);
      s.dot(MINT, 0.09, 1.22, 0.24, 0.085, 0.06, 0.04, [0, 0, -0.3]);
      s.dot("#5fd6a2", 0, 1.22, 0.26, 0.04);
    });
    const arm = (sx: number) => {
      const ag = new THREE.Group();
      ag.add(
        part("shop-arm", (s) => {
          s.limb("#ffd3e8", 0.11, 0.42);
          s.ball(skin, 0, -0.43, 0, 0.115);
        })
      );
      return at(ag, 0.41 * sx, 1.14, 0.02, 0, 0, 0.18 * sx);
    };
    parts.armL = arm(-1);
    parts.armR = arm(1);
    // lollipop in the right hand
    const lolly = new THREE.Group();
    const disc = new THREE.Mesh(
      geo("shop-lolly", (s) => {
        const c = new THREE.CylinderGeometry(0.19, 0.19, 0.07, 20);
        c.rotateX(Math.PI / 2);
        s.raw(c, "#ffffff");
      }),
      texMat(tex.swirl)
    );
    disc.position.set(0, 0.36, 0);
    lolly.add(part("shop-stick", (s) => s.cap(CREAM, 0, 0.1, 0, 0.022, 0.4)), disc);
    lolly.position.set(0, -0.45, 0.02);
    lolly.rotation.set(0.9, 0, 0);
    parts.armR.add(lolly);
    parts.armR.rotation.x = -0.9;
    parts.armR.userData.r0 = [-0.9, 0, 0.18];

    const H: HeadShape = { cx: 0, cy: 0.34, cz: 0.02, rx: 0.41, ry: 0.37, rz: 0.37 };
    const headG = at(new THREE.Group(), 0, 1.3, 0);
    headG.add(
      part("shop-head", (s) => {
        s.ball(skin, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
        s.dot(skin, -0.4, 0.3, 0.02, 0.07, 0.09, 0.06);
        s.dot(skin, 0.4, 0.3, 0.02, 0.07, 0.09, 0.06);
        addFace(s, H, 0.25, 0.2, 0.075, 0.12, 0.075);
        s.ink("#ffb59a", 0, 0.24, surf(H, 0, 0.24), 0.035, 0.03, 0.025);
        // cotton-candy hair: cap, fringe swoops and two big buns
        s.ball(hair, 0, 0.42, -0.06, 0.43, 0.36, 0.38);
        s.ball(hair, -0.2, 0.6, 0.2, 0.2, 0.12, 0.16, [0, 0, 0.5], true);
        s.ball(hair, 0.2, 0.6, 0.2, 0.2, 0.12, 0.16, [0, 0, -0.5], true);
        s.ball(hair, -0.4, 0.72, -0.04, 0.17, 0.17, 0.17, undefined, true);
        s.ball(hair, 0.4, 0.72, -0.04, 0.17, 0.17, 0.17, undefined, true);
        // little paper shop hat
        s.ball(CREAM, 0, 0.78, 0.0, 0.2, 0.1, 0.17);
        s.ring(PINK_DEEP, 0, 0.74, 0.0, 0.185, 0.03, [Math.PI / 2, 0, 0]);
      })
    );
    addEyes(headG, parts, H, 0.155, 0.32, 0.068, 0.2);
    parts.head = headG;
    parts.body = body;
    root.add(parts.legL, parts.legR, body, trim, parts.armL, parts.armR, headG);
    return finish(g, root, kind, 2.0, 0.42, parts);
  }

  // bunny (pet companion): white fluff, lilac patches, pink ears
  const fur = "#ffffff";
  const lil = "#d9c9ff";
  const body = at(
    part("bun-body", (s) => {
      s.ball(fur, 0, 0, 0, 0.21, 0.2, 0.27);
      s.ball(lil, 0, 0.07, -0.08, 0.17, 0.15, 0.19);
      s.dot(fur, -0.09, -0.19, 0.2, 0.06, 0.05, 0.075);
      s.dot(fur, 0.09, -0.19, 0.2, 0.06, 0.05, 0.075);
    }),
    0, 0.25, -0.06
  );
  const foot = (sx: number) =>
    at(part("bun-foot", (s) => s.dot(fur, 0, 0, 0.1, 0.07, 0.05, 0.14)), 0.15 * sx, 0.05, -0.12);
  parts.legL = foot(-1);
  parts.legR = foot(1);
  parts.tail = at(part("bun-tail", (s) => s.ball(fur, 0, 0, -0.2, 0.095, 0.095, 0.095, undefined, true)), 0, 0.26, -0.14);
  const H: HeadShape = { cx: 0, cy: 0.17, cz: 0.08, rx: 0.23, ry: 0.21, rz: 0.21 };
  const headG = at(new THREE.Group(), 0, 0.4, 0.1);
  headG.add(
    part("bun-head", (s) => {
      s.ball(fur, H.cx, H.cy, H.cz, H.rx, H.ry, H.rz);
      addFace(s, H, 0.15, 0.1, 0.045, 0.065, 0.03);
      s.ink(PINK_DEEP, 0, 0.125, surf(H, 0, 0.125), 0.026, 0.02, 0.016);
      s.dot(fur, -0.05, 0.085, surf(H, 0.05, 0.085) - 0.03, 0.06, 0.05, 0.05);
      s.dot(fur, 0.05, 0.085, surf(H, 0.05, 0.085) - 0.03, 0.06, 0.05, 0.05);
    })
  );
  addEyes(headG, parts, H, 0.11, 0.2, 0.046);
  const ear = (sx: number) =>
    at(
      part("bun-ear", (s) => {
        s.ball(fur, 0, 0.2, 0, 0.065, 0.22, 0.04, undefined, true);
        s.dot(lil, 0, 0.34, -0.003, 0.05, 0.09, 0.038);
        s.dot(PINK, 0, 0.19, 0.02, 0.038, 0.16, 0.03);
      }),
      0.09 * sx, 0.31, 0.04, -0.1, 0, -0.16 * sx
    );
  parts.earL = ear(-1);
  parts.earR = ear(1);
  headG.add(parts.earL, parts.earR);
  parts.head = headG;
  parts.body = body;
  root.add(body, parts.legL, parts.legR, parts.tail, headG);
  return finish(g, root, kind, 1.0, 0.28, parts);
}

// ---------------------------------------------------------------------------
// Animation
// ---------------------------------------------------------------------------

interface MobAnim {
  t: number;
  phase: number;
  walk: number;
  yaw: number;
  lx: number; ly: number; lz: number;
  air: boolean;
  sq: number; sqV: number;
  blinkT: number; blink: number;
  lookY: number; lookP: number;
  tilt: number; tiltT: number; tiltTo: number;
  flick: number; flickT: number;
  happy: number; fxT: number;
  wave: number;
  /** blocky rigs only: red hurt flash, zombie groan-lurch, was-chasing latch */
  hurt: number; lurch: number; chasing: boolean;
}

interface Gait { cadence: number; nominal: number; bob: number; waddle: number; leg: number }
const GAIT: Record<MobKind, Gait> = {
  zombie: { cadence: 5.2, nominal: 1.5, bob: 0.05, waddle: 0.14, leg: 0.5 },
  sheep: { cadence: 8.5, nominal: 1, bob: 0.035, waddle: 0.05, leg: 0.6 },
  pig: { cadence: 10.5, nominal: 1, bob: 0.03, waddle: 0.08, leg: 0.65 },
  chicken: { cadence: 12, nominal: 1, bob: 0.1, waddle: 0.12, leg: 0.8 },
  cow: { cadence: 7, nominal: 1, bob: 0.03, waddle: 0.045, leg: 0.5 },
  horse: { cadence: 7.5, nominal: 1, bob: 0.05, waddle: 0.025, leg: 0.6 },
  bunny: { cadence: 8, nominal: 3.4, bob: 0, waddle: 0, leg: 0 },
  trader: { cadence: 7, nominal: 0.9, bob: 0.045, waddle: 0.07, leg: 0.55 },
};

function wrapPi(a: number): number {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

function animOf(g: THREE.Object3D, dir: number): MobAnim {
  let a = g.userData.anim as MobAnim | undefined;
  if (!a) {
    const p = g.position;
    a = {
      t: Math.random() * 20, phase: Math.random() * 6, walk: 0, yaw: dir,
      lx: p.x, ly: p.y, lz: p.z, air: false, sq: -0.35, sqV: 0,
      blinkT: 0.5 + Math.random() * 3, blink: 0, lookY: 0, lookP: 0,
      tilt: 0, tiltT: 2 + Math.random() * 5, tiltTo: 0,
      flick: 0, flickT: 1 + Math.random() * 4, happy: 0, fxT: 1.5 + Math.random() * 2, wave: 0,
      hurt: 0, lurch: 0, chasing: false,
    };
    if (g.userData.blocky) a.sq = -0.12; // blocks pop in with less wobble
    g.userData.anim = a;
  }
  return a;
}

function setRot(o: THREE.Object3D | undefined, dx: number, dy: number, dz: number): void {
  if (!o) return;
  const r0 = (o.userData.r0 as V3 | undefined) ?? [0, 0, 0];
  o.rotation.set(r0[0] + dx, r0[1] + dy, r0[2] + dz);
}

/**
 * Per-frame plush animation: springy walk cycle, breathing, blinking, ear and
 * tail wiggles, looking at the player, hop squash-and-stretch. Purely visual —
 * it reads the mob's position/heading and never moves the mob itself.
 * `riding` snaps the heading (the pony under the player must not lag).
 */
export function animateMob(
  g: THREE.Group, dt: number, moving: boolean, dir: number,
  px: number, py: number, pz: number, opts?: { riding?: boolean; pet?: boolean }
): void {
  const ud = g.userData as { kind: MobKind; h: number; parts: MobParts; blocky?: boolean };
  if (ud.blocky) {
    animateBlocky(g, dt, moving, dir, px, py, pz, opts);
    return;
  }
  const kind = ud.kind;
  const P = ud.parts;
  if (!P.root) return;
  const a = animOf(g, dir);
  dt = Math.min(dt, 0.05);
  a.t += dt;
  const t = a.t;
  const gait = GAIT[kind];
  const p = g.position;

  // --- measured motion (no foot sliding: the cycle follows real travel) ---
  const dx = p.x - a.lx, dz = p.z - a.lz;
  let hs = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
  let vy = dt > 0 ? (p.y - a.ly) / dt : 0;
  if (hs > 14 || Math.abs(vy) > 30) { hs = 0; vy = 0; } // teleported
  a.lx = p.x; a.ly = p.y; a.lz = p.z;
  const going = (moving && kind !== "bunny") || hs > 0.25;
  a.walk += ((going ? 1 : 0) - a.walk) * Math.min(1, dt * 8);
  const pace = Math.min(2.1, Math.max(0.75, hs / gait.nominal));
  a.phase += dt * gait.cadence * pace * (0.25 + 0.75 * a.walk);
  const w = a.walk;
  const sw = Math.sin(a.phase);

  const ddx = px - p.x, ddz = pz - p.z;
  const dist = Math.hypot(ddx, ddz);
  const toPlayer = Math.atan2(ddx, ddz);

  // --- heading ---
  let want = dir;
  if (kind === "trader") {
    // the shopkeeper walks where they are going and turns to greet you
    if (hs > 0.2) want = Math.atan2(dx, dz);
    else if (dist < 6) want = toPlayer;
    else want = a.yaw;
  }
  if (opts?.riding) a.yaw = dir;
  else a.yaw += wrapPi(want - a.yaw) * Math.min(1, dt * 9);
  g.rotation.y = a.yaw;

  // --- squash & stretch spring (pokes, hops, landings, spawn pop-in) ---
  const airborne = Math.abs(vy) > 0.8;
  if (a.air && !airborne) a.sqV += 2.6; // landed: squish
  a.air = airborne;
  const sqTarget = airborne ? -Math.min(0.16, Math.abs(vy) * 0.03) : 0;
  a.sqV += (-(a.sq - sqTarget) * 190 - a.sqV * 13) * dt;
  a.sq += a.sqV * dt;
  a.sq = Math.max(-0.5, Math.min(0.5, a.sq));

  // --- happy bounce (pet says hello) ---
  let happyY = 0;
  if (a.happy > 0) {
    a.happy = Math.max(0, a.happy - dt);
    const k = 1 - a.happy / 0.9;
    happyY = Math.abs(Math.sin(k * Math.PI * 2)) * 0.2 * (1 - k * 0.5);
  }

  const breathe = Math.sin(t * 2.1) * 0.5 + 0.5;
  const root = P.root;
  const bob = Math.abs(sw) * gait.bob * w;
  root.position.y = bob + happyY;
  root.rotation.z = sw * gait.waddle * w + (kind === "zombie" ? Math.sin(t * 1.1) * 0.035 : 0);
  root.rotation.x = kind === "zombie" ? 0.05 + Math.sin(t * 0.9) * 0.02 : w * 0.03;
  const sy = 1 - a.sq;
  const sxz = 1 + a.sq * 0.55;
  root.scale.set(sxz, sy, sxz);
  if (P.body) {
    const b = 1 + breathe * 0.022;
    P.body.scale.set(b, 1 + breathe * 0.03, b);
  }

  // --- legs / arms ---
  const amp = gait.leg * w;
  if (P.legBL || P.legBR) {
    setRot(P.legL, sw * amp, 0, 0);
    setRot(P.legR, -sw * amp, 0, 0);
    setRot(P.legBL, -sw * amp, 0, 0);
    setRot(P.legBR, sw * amp, 0, 0);
  } else if (kind === "bunny") {
    // feet kick back while in the air
    const kick = airborne ? 0.9 : 0;
    setRot(P.legL, kick, 0, 0);
    setRot(P.legR, kick, 0, 0);
  } else {
    setRot(P.legL, sw * amp, 0, 0);
    setRot(P.legR, -sw * amp, 0, 0);
  }

  const near = dist < 7 && Math.abs(py - p.y) < 5;
  if (kind === "zombie") {
    // sleepwalker arms: held out front, bobbing lazily and out of sync
    setRot(P.armL, Math.sin(t * 1.7) * 0.1 + sw * 0.12 * w, 0, Math.sin(t * 1.3) * 0.06);
    setRot(P.armR, Math.sin(t * 1.7 + 1.4) * 0.1 - sw * 0.12 * w, 0, Math.sin(t * 1.3 + 2) * 0.06);
  } else if (kind === "chicken") {
    const flap = (w > 0.3 || airborne ? Math.abs(Math.sin(a.phase * 1.5)) * 0.9 : 0) + Math.max(0, Math.sin(t * 0.7) - 0.93) * 9 * Math.abs(Math.sin(t * 22));
    setRot(P.armL, 0, 0, -flap);
    setRot(P.armR, 0, 0, flap);
  } else if (kind === "trader") {
    a.wave += ((near && dist < 5.5 ? 1 : 0) - a.wave) * Math.min(1, dt * 5);
    setRot(P.armL, -sw * amp * 0.8 - a.wave * 2.3, 0, -a.wave * (0.35 + Math.sin(t * 9) * 0.3));
    setRot(P.armR, sw * amp * 0.3 + Math.sin(t * 2.2) * 0.05, 0, 0);
  }

  // --- head: look at the player when they are near, curious little tilts ---
  const rel = wrapPi(toPlayer - a.yaw);
  const canLook = near && Math.abs(rel) < 2.0 && !opts?.riding;
  const maxTurn = kind === "horse" || kind === "cow" ? 0.7 : 1.0;
  const lookY = canLook ? Math.max(-maxTurn, Math.min(maxTurn, rel)) : 0;
  const lookP = canLook ? Math.max(-0.45, Math.min(0.3, -Math.atan2(py + 1.5 - (p.y + ud.h * 0.75), Math.max(1.2, dist)) * 0.8)) : 0;
  const hk = Math.min(1, dt * 6);
  a.lookY += (lookY - a.lookY) * hk;
  a.lookP += (lookP - a.lookP) * hk;
  a.tiltT -= dt;
  if (a.tiltT <= 0) {
    a.tiltT = 2.5 + Math.random() * 5;
    a.tiltTo = near && Math.random() < 0.7 ? (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.14) : 0;
  }
  a.tilt += (a.tiltTo - a.tilt) * Math.min(1, dt * 5);
  if (kind === "zombie") {
    // nodding off… then lolling the other way
    const nod = Math.sin(t * 0.8);
    setRot(P.head, 0.1 + Math.max(0, nod) * 0.16 + a.lookP * 0.4, a.lookY * 0.5, Math.sin(t * 0.63) * 0.2 + sw * 0.05 * w);
    setRot(P.cap, Math.sin(t * 1.9) * 0.1, 0, Math.sin(t * 1.5) * 0.16 - sw * 0.18 * w - a.sqV * 0.04);
  } else {
    const peck = kind === "chicken" && w > 0.3 ? Math.sin(a.phase * 2) * 0.16 : 0;
    setRot(P.head, a.lookP + Math.sin(a.phase * 2) * 0.05 * w + peck + breathe * 0.02 - (a.happy > 0 ? 0.25 : 0), a.lookY, a.tilt + Math.sin(t * 1.3) * 0.03 - sw * gait.waddle * 0.6 * w);
  }

  // --- blink ---
  a.blinkT -= dt;
  if (a.blinkT <= 0) {
    a.blink = kind === "zombie" ? 0.5 : 0.15;
    a.blinkT = (kind === "zombie" ? 2.5 : 1.6) + Math.random() * 3.8 + (Math.random() < 0.18 ? -1.3 : 0);
    if (a.blinkT < 0.28) a.blinkT = 0.28;
  }
  let open = kind === "zombie" ? 0.86 - Math.max(0, Math.sin(t * 0.8)) * 0.3 : 1;
  if (a.blink > 0) {
    a.blink -= dt;
    open = 0.1;
  }
  if (a.happy > 0) open = Math.min(open, 0.32); // happy squint
  if (P.eyes) for (const e of P.eyes) e.scale.y += (open - e.scale.y) * Math.min(1, dt * 30);

  // --- ears & tail ---
  a.flickT -= dt;
  if (a.flickT <= 0) {
    a.flickT = 1.5 + Math.random() * 4.5;
    a.flick = 1;
  }
  a.flick = Math.max(0, a.flick - dt * 2.6);
  const fl = Math.sin(a.flick * Math.PI * 3) * a.flick;
  if (kind === "bunny") {
    const lag = Math.max(-0.5, Math.min(0.7, vy * 0.09));
    setRot(P.earL, lag + Math.sin(t * 2.3) * 0.05 + fl * 0.25, 0, Math.sin(t * 1.7) * 0.06 - fl * 0.15);
    setRot(P.earR, lag + Math.sin(t * 2.3 + 1) * 0.05, 0, Math.sin(t * 1.7 + 2) * 0.06 + (a.happy > 0 ? fl * 0.3 : 0));
    if (P.tail) setRot(P.tail, 0, Math.sin(t * (a.happy > 0 ? 26 : 9)) * (a.happy > 0 ? 0.5 : near ? 0.22 : 0.06), 0);
  } else {
    setRot(P.earL, 0, fl * 0.3, fl * 0.45 + sw * 0.08 * w);
    setRot(P.earR, 0, -fl * 0.2, -Math.sin(a.flick * Math.PI * 2) * a.flick * 0.3 + sw * 0.08 * w);
    if (P.tail) {
      if (kind === "horse") setRot(P.tail, Math.sin(t * 2.4) * 0.08 + w * 0.14, 0, Math.sin(t * 1.9) * 0.22 + sw * 0.2 * w);
      else if (kind === "cow") setRot(P.tail, w * 0.2, 0, Math.sin(t * 2.2) * 0.35);
      else if (kind === "chicken") setRot(P.tail, Math.sin(a.phase * 2) * 0.12 * w, Math.sin(t * 3) * 0.08, 0);
      else setRot(P.tail, 0, Math.sin(t * (near ? 13 : 7)) * (near ? 0.5 : 0.25), 0);
    }
  }

  // --- little extras ---
  a.fxT -= dt;
  if (a.fxT <= 0) {
    if (kind === "zombie") {
      a.fxT = 2.2 + Math.random() * 1.6;
      if (dist < 26 && g.parent) emitFx(g.parent, "z", p.x + Math.sin(a.yaw + 0.9) * 0.45, p.y + 2.15, p.z + Math.cos(a.yaw + 0.9) * 0.45, 0.2);
    } else if (opts?.pet) {
      a.fxT = 5 + Math.random() * 4;
      if (dist < 3.2 && !airborne) cheerMob(g);
    } else a.fxT = 99;
  }
}

/**
 * The same job for the Dark Blocks rigs: stiff limbs swinging from their
 * pivots, a shambling zombie, head turns, hops, a red hurt flash. No squishy
 * breathing — blocks stay blocks.
 */
function animateBlocky(
  g: THREE.Group, dt: number, moving: boolean, dir: number,
  px: number, py: number, pz: number, opts?: { riding?: boolean; pet?: boolean }
): void {
  const ud = g.userData as { kind: MobKind; h: number; parts: MobParts; mat?: THREE.MeshLambertMaterial; chasing?: boolean };
  const kind = ud.kind;
  const P = ud.parts;
  if (!P.root) return;
  const a = animOf(g, dir);
  dt = Math.min(dt, 0.05);
  a.t += dt;
  const t = a.t;
  const gait = GAIT[kind];
  const p = g.position;
  const zombie = kind === "zombie";

  const dx = p.x - a.lx, dz = p.z - a.lz;
  let hs = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
  let vy = dt > 0 ? (p.y - a.ly) / dt : 0;
  if (hs > 14 || Math.abs(vy) > 30) { hs = 0; vy = 0; } // teleported
  a.lx = p.x; a.ly = p.y; a.lz = p.z;
  const going = (moving && kind !== "bunny") || hs > 0.25;
  a.walk += ((going ? 1 : 0) - a.walk) * Math.min(1, dt * 8);
  const pace = Math.min(2.1, Math.max(0.75, hs / gait.nominal));
  a.phase += dt * gait.cadence * pace * (0.25 + 0.75 * a.walk);
  const w = a.walk;
  const sw = Math.sin(a.phase);

  const ddx = px - p.x, ddz = pz - p.z;
  const dist = Math.hypot(ddx, ddz);
  const toPlayer = Math.atan2(ddx, ddz);

  let want = dir;
  if (kind === "trader") {
    if (hs > 0.2) want = Math.atan2(dx, dz);
    else if (dist < 6) want = toPlayer;
    else want = a.yaw;
  }
  if (opts?.riding) a.yaw = dir;
  else a.yaw += wrapPi(want - a.yaw) * Math.min(1, dt * 9);
  g.rotation.y = a.yaw;

  // a stiffer version of the squash spring: knocks, hops and landings
  const airborne = Math.abs(vy) > 0.8;
  if (a.air && !airborne) a.sqV += 1.6;
  a.air = airborne;
  a.sqV += (-a.sq * 230 - a.sqV * 17) * dt;
  a.sq += a.sqV * dt;
  a.sq = Math.max(-0.3, Math.min(0.3, a.sq));

  let happyY = 0;
  if (a.happy > 0) {
    a.happy = Math.max(0, a.happy - dt);
    const k = 1 - a.happy / 0.9;
    happyY = Math.abs(Math.sin(k * Math.PI * 2)) * 0.22 * (1 - k * 0.5);
  }

  // hurt: flash red and rock back
  if (a.hurt > 0) a.hurt = Math.max(0, a.hurt - dt);
  const hurtK = a.hurt / 0.28;
  if (ud.mat) ud.mat.emissive.setRGB(0.85 * hurtK, 0.1 * hurtK, 0.08 * hurtK);

  // zombie: "uuurgh!" — rear back, then lunge when it first spots the player
  if (zombie) {
    const chasing = ud.chasing === true;
    if (chasing && !a.chasing) a.lurch = 0.75;
    a.chasing = chasing;
  }
  let rear = 0, lunge = 0;
  if (a.lurch > 0) {
    a.lurch = Math.max(0, a.lurch - dt);
    const k = 1 - a.lurch / 0.75;
    rear = k < 0.3 ? Math.sin((k / 0.3) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.3) / 0.2);
    lunge = k > 0.3 ? Math.sin(((k - 0.3) / 0.7) * Math.PI) : 0;
  }

  const root = P.root;
  root.position.y = Math.abs(sw) * gait.bob * w * 0.8 + happyY + lunge * 0.1;
  if (zombie) {
    // shamble: rolls from foot to foot, leaning into it
    root.rotation.z = sw * 0.075 * w + Math.sin(t * 1.1) * 0.03;
    root.rotation.x = 0.07 + w * 0.05 + Math.sin(t * 0.9) * 0.02 - rear * 0.2 + lunge * 0.26 - hurtK * 0.22;
  } else {
    root.rotation.z = sw * gait.waddle * w * (P.legBL ? 0.4 : 0.8);
    root.rotation.x = -hurtK * 0.16;
  }
  root.scale.set(1 + a.sq * 0.4, 1 - a.sq * 0.7, 1 + a.sq * 0.4);

  // --- legs / arms ---
  const amp = (gait.leg + 0.12) * w;
  if (P.legBL || P.legBR) {
    setRot(P.legL, sw * amp, 0, 0);
    setRot(P.legR, -sw * amp, 0, 0);
    setRot(P.legBL, -sw * amp, 0, 0);
    setRot(P.legBR, sw * amp, 0, 0);
  } else if (kind === "bunny") {
    const kick = airborne ? 0.9 : 0;
    setRot(P.legL, kick, 0, 0);
    setRot(P.legR, kick, 0, 0);
  } else if (zombie) {
    // one good leg, one that drags
    setRot(P.legL, sw * 0.62 * w, 0, 0);
    setRot(P.legR, -sw * 0.34 * w - 0.08 * w, 0, 0.05 * w);
  } else {
    setRot(P.legL, sw * amp, 0, 0);
    setRot(P.legR, -sw * amp, 0, 0);
  }

  const near = dist < 7 && Math.abs(py - p.y) < 5;
  if (zombie) {
    const reach = -rear * 0.75 + lunge * 0.3;
    setRot(P.armL, Math.sin(t * 1.7) * 0.09 + sw * 0.13 * w + reach, 0, Math.sin(t * 1.3) * 0.05 - rear * 0.2);
    setRot(P.armR, Math.sin(t * 1.7 + 1.4) * 0.11 - sw * 0.13 * w + reach * 0.8, 0, Math.sin(t * 1.3 + 2) * 0.05 + rear * 0.2);
  } else if (kind === "chicken") {
    const flap = (w > 0.3 || airborne ? Math.abs(Math.sin(a.phase * 1.5)) * 0.9 : 0) + Math.max(0, Math.sin(t * 0.7) - 0.93) * 9 * Math.abs(Math.sin(t * 22));
    setRot(P.armL, 0, 0, flap);
    setRot(P.armR, 0, 0, -flap);
  } else if (kind === "trader") {
    a.wave += ((near && dist < 5.5 ? 1 : 0) - a.wave) * Math.min(1, dt * 5);
    setRot(P.armL, -sw * amp * 0.8 - a.wave * 2.5, 0, a.wave * (0.3 + Math.sin(t * 9) * 0.28));
    setRot(P.armR, sw * amp * 0.8 + Math.sin(t * 2.2) * 0.04, 0, 0);
  }

  // --- head ---
  const rel = wrapPi(toPlayer - a.yaw);
  const canLook = near && Math.abs(rel) < 2.0 && !opts?.riding;
  const maxTurn = kind === "horse" || kind === "cow" ? 0.6 : 0.9;
  const lookY = canLook ? Math.max(-maxTurn, Math.min(maxTurn, rel)) : 0;
  const lookP = canLook ? Math.max(-0.45, Math.min(0.3, -Math.atan2(py + 1.5 - (p.y + ud.h * 0.75), Math.max(1.2, dist)) * 0.8)) : 0;
  const hk = Math.min(1, dt * 6);
  a.lookY += (lookY - a.lookY) * hk;
  a.lookP += (lookP - a.lookP) * hk;
  a.tiltT -= dt;
  if (a.tiltT <= 0) {
    a.tiltT = 2.5 + Math.random() * 5;
    a.tiltTo = near && Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.1) : 0;
  }
  a.tilt += (a.tiltTo - a.tilt) * Math.min(1, dt * 5);
  if (zombie) {
    // head lolls to one side, snaps back for the groan
    setRot(P.head, Math.sin(t * 0.8) * 0.07 + a.lookP * 0.5 - rear * 0.5 + lunge * 0.3 - hurtK * 0.3, a.lookY * 0.6, Math.sin(t * 0.63) * 0.13 + sw * 0.06 * w);
  } else {
    const peck = kind === "chicken" && w > 0.3 ? Math.sin(a.phase * 2) * 0.18 : 0;
    // grazing animals dip their heads now and then when left alone
    const graze = (kind === "sheep" || kind === "cow" || kind === "horse") && !near && w < 0.2 ? Math.max(0, Math.sin(t * 0.35 + a.tiltT)) * 0.35 : 0;
    setRot(P.head, a.lookP + Math.sin(a.phase * 2) * 0.04 * w + peck + graze - (a.happy > 0 ? 0.25 : 0) - hurtK * 0.25, a.lookY, a.tilt);
  }

  // --- blink (only rigs with separate eyes: the zombie's glowing ones) ---
  a.blinkT -= dt;
  if (a.blinkT <= 0) {
    a.blink = 0.14;
    a.blinkT = 2 + Math.random() * 4;
  }
  let open = 1;
  if (a.blink > 0) {
    a.blink -= dt;
    open = 0.12;
  }
  if (P.eyes) for (const e of P.eyes) e.scale.y += (open - e.scale.y) * Math.min(1, dt * 30);

  // --- ears & tail ---
  a.flickT -= dt;
  if (a.flickT <= 0) {
    a.flickT = 1.5 + Math.random() * 4.5;
    a.flick = 1;
  }
  a.flick = Math.max(0, a.flick - dt * 2.6);
  const fl = Math.sin(a.flick * Math.PI * 3) * a.flick;
  if (kind === "bunny") {
    const lag = Math.max(-0.5, Math.min(0.7, vy * 0.09));
    setRot(P.earL, lag + fl * 0.25, 0, -fl * 0.12);
    setRot(P.earR, lag + Math.sin(t * 2.3 + 1) * 0.04, 0, a.happy > 0 ? fl * 0.3 : 0);
    setRot(P.tail, 0, Math.sin(t * (a.happy > 0 ? 26 : 9)) * (a.happy > 0 ? 0.5 : near ? 0.2 : 0.05), 0);
  } else {
    setRot(P.earL, fl * 0.3, 0, -fl * 0.3);
    setRot(P.earR, -fl * 0.2, 0, fl * 0.3);
    if (kind === "horse") setRot(P.tail, Math.sin(t * 2.4) * 0.06 + w * 0.25, 0, Math.sin(t * 1.9) * 0.16 + sw * 0.14 * w);
    else if (kind === "cow") setRot(P.tail, w * 0.2, 0, Math.sin(t * 2.2) * 0.3);
    else setRot(P.tail, 0, Math.sin(t * (near ? 13 : 7)) * (near ? 0.45 : 0.2), 0);
  }

  if (opts?.pet) {
    a.fxT -= dt;
    if (a.fxT <= 0) {
      a.fxT = 5 + Math.random() * 4;
      if (dist < 3.2 && !airborne) cheerMob(g);
    }
  }
}

/** Squash-and-stretch wobble for a mob that has just been bopped. */
export function pokeMob(g: THREE.Group): void {
  const a = animOf(g, g.rotation.y);
  a.hurt = 0.28;
  a.sqV += 4.2;
  a.blink = 0.3;
  a.flick = 1;
}

/** A happy hop with floating hearts (the pet saying "I love you"). */
export function cheerMob(g: THREE.Group): void {
  const a = animOf(g, g.rotation.y);
  a.happy = 0.9;
  a.flick = 1;
  a.fxT = 5 + Math.random() * 4;
  const h = (g.userData as { h?: number }).h ?? 1;
  if (!g.parent) return;
  for (let i = 0; i < 3; i++) {
    emitFx(g.parent, g.userData.blocky ? "pxheart" : "heart", g.position.x + (Math.random() - 0.5) * 0.5, g.position.y + h * 0.75 + Math.random() * 0.25, g.position.z + (Math.random() - 0.5) * 0.5, 0.22 + Math.random() * 0.1, i * 0.14);
  }
}

// ---------------------------------------------------------------------------
// Tiny sprite effects: hearts, sleepy z's, poof clouds and stars
// ---------------------------------------------------------------------------

export type FxKind = "heart" | "z" | "puff" | "star" | "dust" | "pxheart";

interface Fx {
  obj: THREE.Object3D;
  kind: FxKind | "shrink" | "crumble";
  age: number;
  life: number;
  size: number;
  vx: number; vy: number; vz: number;
  seed: number;
}

const fxTex = new Map<string, THREE.CanvasTexture>();
function fxTexture(kind: FxKind, tint = "#ffffff"): THREE.CanvasTexture {
  const key = `${kind}|${tint}`;
  let tex = fxTex.get(key);
  if (tex) return tex;
  if (kind === "dust" || kind === "pxheart") {
    // Dark Blocks: chunky pixel sprites, never smoothed
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    if (kind === "dust") {
      c.width = c.height = 4;
      g.fillStyle = tint;
      g.fillRect(0, 0, 4, 4);
      g.fillStyle = "rgba(255,255,255,0.28)";
      g.fillRect(0, 0, 3, 1);
      g.fillRect(0, 1, 1, 2);
      g.fillStyle = "rgba(0,0,0,0.3)";
      g.fillRect(1, 3, 3, 1);
      g.fillRect(3, 1, 1, 2);
    } else {
      c.width = 7;
      c.height = 7;
      const rows = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
      g.fillStyle = "#e8342c";
      rows.forEach((row, y) => { for (let x = 0; x < 7; x++) if (row[x] === "X") g.fillRect(x, y, 1, 1); });
      g.fillStyle = "#ff8a80";
      g.fillRect(1, 1, 1, 1);
      g.fillStyle = "#a81f1a";
      g.fillRect(5, 2, 1, 1);
      g.fillRect(4, 3, 1, 1);
      g.fillRect(3, 4, 1, 1);
    }
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    fxTex.set(key, tex);
    return tex;
  }
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  if (kind === "heart") {
    const path = () => {
      g.beginPath();
      g.moveTo(64, 108);
      g.bezierCurveTo(8, 70, 10, 22, 40, 22);
      g.bezierCurveTo(54, 22, 62, 32, 64, 40);
      g.bezierCurveTo(66, 32, 74, 22, 88, 22);
      g.bezierCurveTo(118, 22, 120, 70, 64, 108);
      g.closePath();
    };
    path();
    g.lineJoin = "round";
    g.lineWidth = 12;
    g.strokeStyle = "#ffffff";
    g.stroke();
    const gr = g.createLinearGradient(0, 20, 0, 110);
    gr.addColorStop(0, "#ffa3cf");
    gr.addColorStop(1, "#ff5fa6");
    g.fillStyle = gr;
    path();
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath();
    g.ellipse(42, 44, 9, 6, -0.6, 0, Math.PI * 2);
    g.fill();
  } else if (kind === "z") {
    g.font = "900 96px Nunito, ui-rounded, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 16;
    g.strokeStyle = "#ffffff";
    g.strokeText("z", 64, 60);
    g.fillStyle = "#9b7bf0";
    g.fillText("z", 64, 60);
  } else if (kind === "star") {
    g.translate(64, 66);
    const star = () => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 22 : 50;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
    };
    g.lineJoin = "round";
    star();
    g.lineWidth = 20;
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.lineWidth = 10;
    g.strokeStyle = "#fff3a6";
    g.fillStyle = "#fff3a6";
    star();
    g.stroke();
    g.fill();
  } else {
    // puff: a soft little cloud
    const blob = (x: number, y: number, r: number) => {
      const gr = g.createRadialGradient(x, y - r * 0.2, r * 0.2, x, y, r);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.75, tint);
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    blob(44, 74, 34);
    blob(84, 76, 32);
    blob(64, 50, 38);
  }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  fxTex.set(key, tex);
  return tex;
}

function fxList(scene: THREE.Object3D): Fx[] {
  return (scene.userData.mobFx ??= []) as Fx[];
}

const PUFF_TINTS = ["#ffffff", "#ffd3ea", "#d6f8e6", "#e2d6ff", "#cfeaff"];

export function emitFx(scene: THREE.Object3D, kind: FxKind, x: number, y: number, z: number, size = 0.25, delay = 0, tint?: string): void {
  const list = fxList(scene);
  if (list.length > 90) return;
  const mat = new THREE.SpriteMaterial({ map: fxTexture(kind, kind === "puff" || kind === "dust" ? tint ?? "#ffffff" : "#ffffff"), transparent: true, depthWrite: false, opacity: 0 });
  const s = new THREE.Sprite(mat);
  s.position.set(x, y, z);
  s.scale.setScalar(0.001);
  s.renderOrder = 5;
  scene.add(s);
  const r = Math.random;
  const f: Fx = { obj: s, kind, age: -delay, life: 1.3, size, vx: 0, vy: 0.6, vz: 0, seed: r() * 10 };
  if (kind === "heart" || kind === "pxheart") { f.life = 1.5; f.vy = 0.75 + r() * 0.3; }
  else if (kind === "dust") { f.life = 0.55 + r() * 0.45; f.vy = 1.2 + r() * 2.4; }
  else if (kind === "z") { f.life = 2.1; f.vy = 0.42; f.vx = (r() - 0.5) * 0.2; f.vz = (r() - 0.5) * 0.2; }
  else if (kind === "puff") { f.life = 0.65 + r() * 0.25; f.vy = 0.5 + r() * 0.6; }
  else { f.life = 0.8 + r() * 0.3; f.vy = 1.6 + r() * 1.2; }
  list.push(f);
}

/**
 * Bop! The mob pops up a touch, then shrinks away inside a ring of pastel puffs
 * and a few stars. Takes care of removing the group from the scene.
 */
export function poofAway(g: THREE.Group, scene: THREE.Object3D): void {
  if (g.userData.dying) return;
  g.userData.dying = true;
  const ud = g.userData as { h?: number; radius?: number };
  const h = ud.h ?? 1;
  const rad = (ud.radius ?? 0.4) + 0.15;
  const p = g.position;
  if (g.userData.blocky) {
    // Dark Blocks: the creature crumbles into a burst of square dust
    const cols = DUST[(g.userData as { kind: MobKind }).kind] ?? DUST.sheep;
    const list = fxList(scene);
    const nd = 16;
    for (let i = 0; i < nd; i++) {
      const a = (i / nd) * Math.PI * 2 + Math.random() * 0.6;
      const rr = rad * (0.2 + Math.random() * 0.8);
      const before = list.length;
      emitFx(scene, "dust", p.x + Math.cos(a) * rr, p.y + h * (0.15 + Math.random() * 0.75), p.z + Math.sin(a) * rr, 0.1 + Math.random() * 0.12, Math.random() * 0.1, cols[i % cols.length]);
      if (list.length > before) {
        const f = list[list.length - 1];
        const sp = 0.8 + Math.random() * 1.6;
        f.vx = Math.cos(a) * sp;
        f.vz = Math.sin(a) * sp;
      }
    }
    list.push({ obj: g, kind: "crumble", age: 0, life: 0.2, size: 1, vx: 0, vy: 0, vz: 0, seed: 0 });
    setTimeout(() => {
      g.removeFromParent();
      (g.userData as { mat?: THREE.Material }).mat?.dispose();
    }, 900);
    return;
  }
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    emitFx(scene, "puff", p.x + Math.cos(a) * rad, p.y + h * (0.25 + Math.random() * 0.5), p.z + Math.sin(a) * rad, 0.5 + Math.random() * 0.35, Math.random() * 0.08, PUFF_TINTS[i % PUFF_TINTS.length]);
    const f = fxList(scene)[fxList(scene).length - 1];
    if (f) { f.vx = Math.cos(a) * 1.5; f.vz = Math.sin(a) * 1.5; }
  }
  emitFx(scene, "puff", p.x, p.y + h * 0.55, p.z, 0.95, 0, "#ffffff");
  for (let i = 0; i < 3; i++) {
    emitFx(scene, "star", p.x + (Math.random() - 0.5) * 0.4, p.y + h * 0.7, p.z + (Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.1, 0.05);
    const f = fxList(scene)[fxList(scene).length - 1];
    if (f) { f.vx = (Math.random() - 0.5) * 2.4; f.vz = (Math.random() - 0.5) * 2.4; }
  }
  fxList(scene).push({ obj: g, kind: "shrink", age: 0, life: 0.26, size: 1, vx: 0, vy: 0, vz: 0, seed: 0 });
  // If the game stops ticking (pause, leaving the world) never leave a ghost behind.
  setTimeout(() => g.removeFromParent(), 900);
}

/** Advance hearts / z's / poofs. Call once per frame. */
export function updateMobFx(scene: THREE.Object3D, dt: number): void {
  const list = scene.userData.mobFx as Fx[] | undefined;
  if (!list || !list.length) return;
  dt = Math.min(dt, 0.05);
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.age += dt;
    if (f.age < 0) continue;
    const k = Math.min(1, f.age / f.life);
    const o = f.obj;
    if (f.kind === "shrink") {
      // quick anticipation pop, then whoosh down to nothing with a twirl
      const s = k < 0.3 ? 1 + (k / 0.3) * 0.18 : 1.18 * (1 - (k - 0.3) / 0.7) ** 2;
      o.scale.set(s, Math.max(0.001, s * (1 + k * 0.4)), s);
      o.rotation.y += dt * 14 * k;
      if (k >= 1) {
        o.removeFromParent();
        list.splice(i, 1);
      }
      continue;
    }
    if (f.kind === "crumble") {
      // no twirl for blocks: a quick flash-pop, then flat to the ground
      const s = 1 + Math.sin(Math.min(1, k * 2) * Math.PI) * 0.1;
      o.scale.set(s, Math.max(0.001, (1 - k) ** 2), s);
      if (k >= 1) {
        o.removeFromParent();
        list.splice(i, 1);
      }
      continue;
    }
    const mat = (o as THREE.Sprite).material;
    o.position.x += f.vx * dt;
    o.position.y += f.vy * dt;
    o.position.z += f.vz * dt;
    // springy pop-in
    const pop = k < 0.18 ? (k / 0.18) * 1.2 : k < 0.3 ? 1.2 - ((k - 0.18) / 0.12) * 0.2 : 1;
    let size = f.size * pop;
    let alpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
    if (f.kind === "heart") {
      o.position.x += Math.sin(f.age * 5 + f.seed) * 0.25 * dt;
      mat.rotation = Math.sin(f.age * 4 + f.seed) * 0.25;
    } else if (f.kind === "pxheart") {
      o.position.x += Math.sin(f.age * 5 + f.seed) * 0.2 * dt;
    } else if (f.kind === "dust") {
      // little squares that fly out, fall and shrink
      f.vy -= 7.5 * dt;
      f.vx *= 1 - dt * 2;
      f.vz *= 1 - dt * 2;
      size = f.size * (1 - k * 0.55);
      alpha = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
    } else if (f.kind === "z") {
      size *= 0.6 + k * 0.9;
      mat.rotation = -0.2 + Math.sin(f.age * 2 + f.seed) * 0.15;
      alpha *= 0.95;
    } else if (f.kind === "puff") {
      size *= 0.7 + k * 0.9;
      f.vx *= 1 - dt * 3.5;
      f.vz *= 1 - dt * 3.5;
      alpha = k > 0.35 ? 1 - (k - 0.35) / 0.65 : 1;
    } else {
      f.vy -= 6 * dt;
      mat.rotation += dt * 5;
    }
    mat.opacity = Math.max(0, alpha);
    o.scale.setScalar(Math.max(0.001, size));
    if (k >= 1) {
      o.removeFromParent();
      mat.dispose();
      list.splice(i, 1);
    }
  }
}
