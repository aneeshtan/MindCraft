import * as THREE from "three";
import { Sculpt, PLUSH } from "./mobs";
import { isDark } from "./theme";
import { Skin, Rig, shade, PX, type Faces } from "./mobsBlocky";

/**
 * The chibi kid a friend shows up as, plus the floating name above it.
 *
 * Friends wear their own colour (hair + shirt) so a 5-year-old can tell "the
 * yellow one is Dad" from across a valley, and the name tag never rotates away
 * because it is a sprite.
 */

export interface AvatarParts {
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  body: THREE.Object3D;   // everything that turns with yaw
  tag: THREE.Sprite;
  head: THREE.Object3D;
  torso: THREE.Object3D;
  eyes: THREE.Object3D[];
}

export interface Avatar {
  group: THREE.Group;
  parts: AvatarParts;
  dispose: () => void;
  anim: { t: number; blinkT: number; blink: number; wave: number };
  /** Dark Blocks: a box-built pixel kid (stiff limbs, no squish) */
  blocky?: boolean;
}

const SKINS = ["#ffe1cf", "#ffd2b3", "#f0bb92", "#d39a70", "#a9744f"];
const INK = "#4b3168";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Keep the player's hue but make sure it sits in the bright candy range. */
function candy(color: string, lift = 0): string {
  const c = new THREE.Color();
  try {
    c.set(color);
  } catch {
    c.set("#8fd3ff");
  }
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  c.setHSL(hsl.h, Math.min(1, Math.max(0.55, hsl.s)), Math.min(0.8, Math.max(0.6, hsl.l)) + lift, THREE.SRGBColorSpace);
  return `#${c.getHexString(THREE.SRGBColorSpace)}`;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Soft cream pill with plum ink and a heart in the player's colour, drawn at 3x for retina. */
export function makeNameTag(name: string, color: string): THREE.Sprite {
  if (isDark()) return makeDarkNameTag(name, color);
  const S = 3; // supersampling
  const font = `800 ${22 * S}px Nunito, ui-rounded, "Segoe UI", system-ui, sans-serif`;
  const c = document.createElement("canvas");
  const g0 = c.getContext("2d")!;
  g0.font = font;
  const textW = Math.ceil(g0.measureText(name).width);
  const padL = 34 * S, padR = 15 * S, m = 5 * S;
  const pillH = 34 * S;
  c.width = Math.max(64 * S, textW + padL + padR + m * 2);
  c.height = pillH + m * 2 + 3 * S;
  const g = c.getContext("2d")!;
  const pw = c.width - m * 2;
  const tint = candy(color);
  // lavender drop shadow, never grey
  g.fillStyle = "rgba(90,62,122,0.28)";
  roundRect(g, m, m + 3 * S, pw, pillH, pillH / 2);
  g.fill();
  g.fillStyle = "#fff8fc";
  roundRect(g, m, m, pw, pillH, pillH / 2);
  g.fill();
  g.lineWidth = 2.5 * S;
  g.strokeStyle = tint;
  roundRect(g, m + 1.25 * S, m + 1.25 * S, pw - 2.5 * S, pillH - 2.5 * S, pillH / 2 - 1.25 * S);
  g.stroke();
  // heart badge
  const hx = m + 19 * S, hy = m + pillH / 2 + 0.5 * S, hs = 0.165 * S;
  g.save();
  g.translate(hx, hy);
  g.scale(hs, hs);
  g.translate(-64, -64);
  g.beginPath();
  g.moveTo(64, 108);
  g.bezierCurveTo(8, 70, 10, 22, 40, 22);
  g.bezierCurveTo(54, 22, 62, 32, 64, 40);
  g.bezierCurveTo(66, 32, 74, 22, 88, 22);
  g.bezierCurveTo(118, 22, 120, 70, 64, 108);
  g.closePath();
  g.fillStyle = tint;
  g.fill();
  g.restore();
  g.font = font;
  g.textBaseline = "middle";
  g.fillStyle = "#5a3e7a";
  g.fillText(name, m + padL, m + pillH / 2 + 1.5 * S);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  // Drawn on top of the world: a friend behind a hill still shows their name,
  // which is most of how you find each other.
  sprite.renderOrder = 999;
  const scale = 0.62;
  sprite.scale.set((c.width / c.height) * scale, scale, 1);
  return sprite;
}

/** Dark Blocks: a dark see-through plate with chunky white pixel lettering. */
function makeDarkNameTag(name: string, color: string): THREE.Sprite {
  const font = `bold 20px ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace`;
  const c = document.createElement("canvas");
  const g0 = c.getContext("2d")!;
  g0.font = font;
  const textW = Math.ceil(g0.measureText(name).width);
  const padX = 7;
  c.width = Math.max(28, textW + padX * 2);
  c.height = 30;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = font;
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText(name, padX, 14);
  // snap the lettering to hard pixels, then lay the plate in behind it
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const ink = new Uint8Array(c.width * c.height);
  for (let i = 0; i < ink.length; i++) ink[i] = d[i * 4 + 3] > 105 ? 1 : 0;
  const tint = new THREE.Color();
  try {
    tint.set(color);
  } catch {
    tint.set("#ffd83d");
  }
  const tr = Math.round(tint.r * 255), tg = Math.round(tint.g * 255), tb = Math.round(tint.b * 255);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = y * c.width + x;
      const o = i * 4;
      const edge = x < 2 || y < 2 || x >= c.width - 2;
      if (y >= c.height - 3) { d[o] = tr; d[o + 1] = tg; d[o + 2] = tb; d[o + 3] = 255; } // the friend's colour
      else if (ink[i]) { d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255; }
      else if (ink[i - c.width - 1]) { d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = 235; } // pixel drop shadow
      else if (edge) { d[o] = 8; d[o + 1] = 10; d[o + 2] = 16; d[o + 3] = 225; }
      else { d[o] = 14; d[o + 1] = 17; d[o + 2] = 26; d[o + 3] = 178; }
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  sprite.renderOrder = 999;
  const scale = 0.5;
  sprite.scale.set((c.width / c.height) * scale, scale, 1);
  return sprite;
}

const B_SKINS = ["#f0c39c", "#e0ac82", "#c98f63", "#a06a44", "#7a4d30"];
const B_HAIR = ["#3a2616", "#1d1a18", "#8a5a2b", "#d9b25a", "#b5522a"];

/** Dark Blocks: a blocky pixel kid in the friend's colour, with a square face. */
function createBlockyAvatar(name: string, color: string): Avatar {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const h = hash(name + "|" + color);
  const skin = B_SKINS[h % B_SKINS.length];
  const skinD = shade(skin, -0.18);
  const hair = B_HAIR[(h >>> 3) % B_HAIR.length];
  const hairD = shade(hair, -0.25);
  const style = (h >>> 6) % 3;
  const tc = new THREE.Color();
  try {
    tc.set(color);
  } catch {
    tc.set("#ffd83d");
  }
  const main = `#${tc.getHexString(THREE.SRGBColorSpace)}`;
  const mainD = shade(main, -0.25), mainL = shade(main, 0.3);
  const jeans = "#3b4a6b", jeansD = "#2b3650", shoe = "#2a2a30";

  const k = new Skin(64, h, PX);
  const r = new Rig(k);

  const legFaces: Faces = {
    all: (p, w, hh) => { p.base(jeans); p.f(jeansD, 0, 0, w, 1); p.f(shoe, 0, hh - 2, w, 2); },
    front: (p, w, hh) => { p.base(jeans); p.f(jeansD, 0, 0, w, 1); p.f(shoe, 0, hh - 2, w, 2); p.f("#e8e8e8", 1, hh - 2, 2, 1); },
    bottom: (p) => p.base(shoe),
  };
  const leg = () => k.mv(k.box(4, 11, 4, legFaces), 0, -5.5, 0);
  const legL = r.mesh("leg", leg, 2.05, 11, 0);
  const legR = r.mesh("leg", leg, -2.05, 11, 0);

  const torso = r.mesh("torso", () => k.box(8.2, 11, 4.4, {
    all: (p, w, hh) => { p.base(main, 0.05); p.f(mainL, 0, 4, w, 2); p.f(mainD, 0, hh - 1, w, 1); },
    front: (p, w, hh) => {
      p.base(main, 0.05);
      p.f(mainL, 0, 4, w, 2);
      // collar and a little pocket
      p.f(skin, 3, 0, 3, 1).dots(mainD, [2, 0, 6, 0, 4, 1]);
      p.f(mainD, 6, 7, 2, 2).dots(mainL, [6, 7, 7, 7]);
      p.f(mainD, 0, hh - 1, w, 1);
    },
    top: (p) => p.base(mainD, 0.05),
    bottom: (p) => p.base(jeansD),
  }), 0, 16.5, 0);

  const armFaces: Faces = {
    all: (p, w, hh) => { p.base(skin, 0.05); p.grain(main, 0, 0, w, 5, 0.05); p.f(mainD, 0, 4, w, 1); p.f(skinD, 0, hh - 1, w, 1); },
    top: (p) => p.base(mainD, 0.05),
    bottom: (p) => p.base(skinD, 0.05),
  };
  const arm = () => k.mv(k.box(3, 11, 3, armFaces), 0, -4.5, 0);
  const armL = r.mesh("arm", arm, 5.7, 20.5, 0);
  const armR = r.mesh("arm", arm, -5.7, 20.5, 0);

  // +Z is "forward" for the face, matching how yaw is applied in the engine.
  const head = new THREE.Group();
  r.place(head, 0, 22, 0);
  const cap = style === 2;
  const top = cap ? main : hair, topD = cap ? mainD : hairD;
  head.add(r.mesh("head", () => {
    const parts = [k.mv(k.box(8, 8, 8, {
      front: (p) => {
        p.base(skin, 0.05);
        if (cap) p.f(main, 0, 0, 8, 2).f(mainD, 0, 1, 8, 1);
        else if (style === 0) p.f(hair, 0, 0, 8, 2).dots(hair, [0, 2, 7, 2, 1, 2, 4, 2]).dots(hairD, [2, 1, 5, 0]);
        else p.f(hair, 0, 0, 8, 1).f(hair, 0, 1, 3, 2).dots(hair, [7, 1, 7, 2, 3, 1, 0, 3]).dots(hairD, [1, 1]);
        // square eyes with a glint, rosy cheeks, a little smile
        p.f("#ffffff", 1, 3, 2, 2).f("#26313f", 2, 3, 1, 2);
        p.f("#ffffff", 5, 3, 2, 2).f("#26313f", 5, 3, 1, 2);
        p.dots("#e79a8a", [0, 5, 7, 5]);
        p.f("#8a4a3a", 3, 6, 2, 1).dots("#8a4a3a", [2, 5, 5, 5]);
      },
      side: (p) => {
        p.base(skin, 0.05);
        p.f(top, 0, 0, 8, 2).f(top, 3, 2, 5, cap ? 1 : 2).dots(topD, [5, 1, 2, 0]);
        if (!cap) p.dots(hair, [2, 2, 7, 4, 6, 4]);
        p.f(skinD, 3, 4, 1, 2);
      },
      back: (p) => { p.base(skin, 0.05); p.f(top, 0, 0, 8, cap ? 3 : 5).dots(topD, [1, 2, 5, 1, 3, 3]); if (!cap) p.dots(hair, [0, 5, 2, 5, 5, 5, 7, 5]); else p.f(hair, 0, 3, 8, 2); },
      top: (p) => { p.base(top); p.dots(topD, [1, 1, 5, 2, 3, 5, 6, 6]); if (cap) p.f(mainL, 3, 3, 2, 2); },
      bottom: (p) => p.base(skinD),
    }), 0, 4, 0)];
    // a cap gets a peak
    if (cap) parts.push(k.mv(k.box(8, 1, 3, { all: (p) => p.base(mainD, 0.05), top: (p) => p.base(main, 0.05) }), 0, 6.5, 5.2));
    return k.fuse(parts);
  }));

  body.add(legL, legR, torso, armL, armR, head);
  group.add(body);

  const tag = makeNameTag(name, color);
  tag.position.y = 2.36;
  group.add(tag);

  return {
    group,
    blocky: true,
    parts: { legL, legR, armL, armR, body, tag, head, torso, eyes: [] },
    anim: { t: (h % 100) / 10, blinkT: 99, blink: 0, wave: 1.6 },
    dispose: () => {
      (tag.material as THREE.SpriteMaterial).map?.dispose();
      (tag.material as THREE.SpriteMaterial).dispose();
      r.mat.dispose();
      k.dispose();
    },
  };
}

export function createAvatar(name: string, color: string): Avatar {
  if (isDark()) return createBlockyAvatar(name, color);
  const group = new THREE.Group();
  const body = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const h = hash(name + "|" + color);
  const skin = SKINS[h % SKINS.length];
  const style = (h >>> 4) % 4;
  const main = candy(color);
  const hair = candy(color, -0.06);
  const light = candy(color, 0.12);
  const shorts = "#b9a2f5";
  const cream = "#fff8ee";

  const mesh = (make: (s: Sculpt) => void): THREE.Mesh => {
    const s = new Sculpt();
    make(s);
    const g = s.build();
    geos.push(g);
    return new THREE.Mesh(g, PLUSH);
  };

  const leg = (sx: number) => {
    const m = mesh((s) => {
      s.limb(skin, 0.125, 0.5);
      s.cap(shorts, 0, -0.06, 0, 0.142, 0.3);
      s.ball(cream, 0, -0.46, 0.05, 0.145, 0.09, 0.2);
      s.dot(main, 0, -0.42, 0.13, 0.07, 0.04, 0.07);
    });
    m.position.set(0.16 * sx, 0.55, 0);
    return m;
  };
  const legL = leg(-1);
  const legR = leg(1);

  const torso = mesh((s) => {
    s.ball(shorts, 0, -0.24, 0, 0.3, 0.17, 0.26);
    s.ball(main, 0, 0, 0, 0.34, 0.38, 0.28);
    s.ball(light, 0, 0.3, 0.01, 0.2, 0.08, 0.18);
    // a little cream heart on the tummy
    s.dot(cream, -0.04, 0.05, 0.268, 0.05, 0.05, 0.022);
    s.dot(cream, 0.04, 0.05, 0.268, 0.05, 0.05, 0.022);
    s.dot(cream, 0, 0.01, 0.272, 0.055, 0.055, 0.022, [0, 0, Math.PI / 4]);
  });
  torso.position.y = 0.9;

  const arm = (sx: number) => {
    const m = mesh((s) => {
      s.limb(main, 0.105, 0.42);
      s.ball(skin, 0, -0.43, 0, 0.115);
    });
    m.position.set(0.37 * sx, 1.16, 0);
    m.rotation.z = 0.2 * sx;
    return m;
  };
  const armL = arm(-1);
  const armR = arm(1);

  // +Z is "forward" for the face, matching how yaw is applied in the engine.
  const head = new THREE.Group();
  head.position.y = 1.24;
  const H = { cy: 0.38, cz: 0.02, rx: 0.44, ry: 0.4, rz: 0.4 };
  const surf = (x: number, y: number) => H.cz + H.rz * Math.sqrt(Math.max(0.02, 1 - (x / H.rx) ** 2 - ((y - H.cy) / H.ry) ** 2));
  head.add(
    mesh((s) => {
      s.ball(skin, 0, H.cy, H.cz, H.rx, H.ry, H.rz);
      s.dot(skin, -0.43, 0.33, 0.02, 0.075, 0.095, 0.06);
      s.dot(skin, 0.43, 0.33, 0.02, 0.075, 0.095, 0.06);
      const cz = surf(0.27, 0.23);
      s.ink("#ff8fbd", -0.27, 0.23, cz - 0.01, 0.08, 0.055, 0.025, [0, -0.5, 0]);
      s.ink("#ff8fbd", 0.27, 0.23, cz - 0.01, 0.08, 0.055, 0.025, [0, 0.5, 0]);
      s.smile(INK, 0, 0.14, surf(0, 0.14) + 0.004, 0.065, 0.016);
      // hair: a soft cap that sits back off the face, plus a fringe
      s.ball(hair, 0, 0.47, -0.07, 0.465, 0.385, 0.41);
      s.ball(hair, -0.19, 0.66, 0.2, 0.22, 0.13, 0.17, [0, 0, 0.45], true);
      s.ball(hair, 0.17, 0.67, 0.2, 0.24, 0.13, 0.17, [0, 0, -0.4], true);
      if (style === 0) {
        s.ball(hair, -0.34, 0.86, -0.04, 0.17, 0.17, 0.17, undefined, true);
        s.ball(hair, 0.34, 0.86, -0.04, 0.17, 0.17, 0.17, undefined, true);
      } else if (style === 1) {
        s.ball(hair, -0.52, 0.3, -0.08, 0.13, 0.2, 0.14, [0, 0, -0.3], true);
        s.ball(hair, 0.52, 0.3, -0.08, 0.13, 0.2, 0.14, [0, 0, 0.3], true);
        s.dot(cream, -0.46, 0.46, -0.06, 0.06);
        s.dot(cream, 0.46, 0.46, -0.06, 0.06);
      } else if (style === 2) {
        s.cone(hair, 0, 0.9, 0.0, 0.11, 0.26, [0.2, 0, 0]);
        s.cone(hair, -0.16, 0.86, -0.02, 0.1, 0.22, [0.1, 0, 0.5]);
        s.cone(hair, 0.16, 0.86, -0.02, 0.1, 0.22, [0.1, 0, -0.5]);
      } else {
        // a cap with a cream pom-pom
        s.ball(light, 0, 0.6, -0.04, 0.45, 0.28, 0.42);
        s.ball(cream, 0, 0.9, -0.04, 0.11);
        s.ball(light, 0, 0.56, 0.36, 0.22, 0.04, 0.16);
      }
    })
  );
  const eyeGeo = (() => {
    const s = new Sculpt();
    const r = 0.074;
    s.ink(INK, 0, 0, 0, r, r * 1.14, r * 0.55);
    s.ink("#ffffff", r * 0.3, r * 0.42, r * 0.42, r * 0.36, r * 0.36, r * 0.22);
    s.ink("#ffffff", -r * 0.34, -r * 0.38, r * 0.46, r * 0.17, r * 0.17, r * 0.12);
    const g = s.build();
    geos.push(g);
    return g;
  })();
  const eyes: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, PLUSH);
    e.position.set(0.165 * sx, 0.34, surf(0.165, 0.34) - 0.015);
    e.rotation.y = 0.2 * sx;
    eyes.push(e);
    head.add(e);
  }

  body.add(legL, legR, torso, armL, armR, head);
  group.add(body);

  const tag = makeNameTag(name, color);
  tag.position.y = 2.62;
  group.add(tag);

  return {
    group,
    parts: { legL, legR, armL, armR, body, tag, head, torso, eyes },
    anim: { t: (h % 100) / 10, blinkT: 1 + (h % 30) / 10, blink: 0, wave: 1.6 },
    dispose: () => {
      (tag.material as THREE.SpriteMaterial).map?.dispose();
      (tag.material as THREE.SpriteMaterial).dispose();
      geos.forEach((g) => g.dispose());
    },
  };
}

/**
 * Springy walk, idle breathing, blinking and a hello-wave when a friend first
 * appears. `swing` is the engine's smoothed stride value (about -0.7..0.7).
 */
export function animateAvatar(av: Avatar, dt: number, swing: number, moving: boolean): void {
  const a = av.anim;
  const P = av.parts;
  dt = Math.min(dt, 0.05);
  a.t += dt;
  const t = a.t;
  if (av.blocky) {
    // stiff block limbs swinging from the hip and shoulder, a small head bob
    const st = Math.min(1, Math.abs(swing) / 0.72);
    if (a.wave > 0) a.wave = Math.max(0, a.wave - dt);
    const wv = Math.min(1, a.wave * 3);
    P.legL.rotation.x = swing * 1.05;
    P.legR.rotation.x = -swing * 1.05;
    P.armL.rotation.x = -swing * 0.95;
    P.armL.rotation.z = 0.04 + Math.sin(t * 1.6) * 0.02;
    P.armR.rotation.x = swing * 0.95 * (1 - wv) - wv * 2.6;
    P.armR.rotation.z = -0.04 - Math.sin(t * 1.6) * 0.02 - wv * (0.25 + Math.sin(t * 11) * 0.3);
    P.body.position.y = st * 0.05 * (moving ? 1 : 0.5);
    P.head.rotation.x = Math.sin(t * 0.9) * 0.03 + st * 0.03;
    P.head.rotation.y = Math.sin(t * 0.47) * 0.12 * (1 - st);
    return;
  }
  const stride = Math.min(1, Math.abs(swing) / 0.72);
  const breathe = Math.sin(t * 2.2) * 0.5 + 0.5;

  P.legL.rotation.x = swing;
  P.legR.rotation.x = -swing;
  if (a.wave > 0) a.wave = Math.max(0, a.wave - dt);
  const wv = Math.min(1, a.wave * 3);
  P.armL.rotation.x = -swing * 0.9;
  P.armL.rotation.z = -0.2 - breathe * 0.04;
  P.armR.rotation.x = swing * 0.9 * (1 - wv);
  P.armR.rotation.z = 0.2 + breathe * 0.04 + wv * (2.3 + Math.sin(t * 11) * 0.35);

  // bounce twice per stride, lean into the walk, sway side to side
  P.body.position.y = stride * 0.07 * (moving ? 1 : 0.6);
  P.torso.scale.set(1 + breathe * 0.02, 1 + breathe * 0.028, 1 + breathe * 0.02);
  P.torso.rotation.z = swing * 0.07;
  P.head.rotation.z = -swing * 0.06 + Math.sin(t * 1.1) * 0.04 * (1 - stride);
  P.head.rotation.x = Math.sin(t * 0.9) * 0.03 + stride * 0.04;
  P.head.position.y = 1.24 + breathe * 0.012;

  a.blinkT -= dt;
  if (a.blinkT <= 0) {
    a.blink = 0.15;
    a.blinkT = 1.8 + Math.random() * 3.6;
  }
  let open = 1;
  if (a.blink > 0) {
    a.blink -= dt;
    open = 0.1;
  }
  for (const e of P.eyes) e.scale.y += (open - e.scale.y) * Math.min(1, dt * 30);
}
