import * as THREE from "three";
import type { MobTextures } from "./textures";

export type MobKind = "zombie" | "sheep" | "pig" | "chicken" | "cow" | "horse" | "bunny" | "trader";

export interface MobParts {
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  head?: THREE.Object3D;
}

const boxGeoCache = new Map<string, THREE.BoxGeometry>();

function box(w: number, h: number, d: number, mat: THREE.Material, pivotTop = false): THREE.Mesh {
  const key = `${w}|${h}|${d}`;
  let g = boxGeoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    boxGeoCache.set(key, g);
  }
  const mesh = new THREE.Mesh(g, mat);
  if (pivotTop) mesh.geometry = g.clone().translate(0, -h / 2, 0);
  return mesh;
}

function lam(tex: THREE.Texture): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ map: tex });
}

function color(hex: string): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: hex });
}

// Goofy, friendly, cartoon-style creatures — all original designs.
export function createMob(kind: MobKind, tex: MobTextures): THREE.Group {
  const g = new THREE.Group();
  const parts: MobParts = {};

  if (kind === "zombie") {
    const skin = lam(tex.zSkin);
    const shirt = lam(tex.zShirt);
    const pants = lam(tex.zPants);
    const legL = box(0.3, 0.72, 0.3, pants, true);
    legL.position.set(-0.17, 0.72, 0);
    const legR = box(0.3, 0.72, 0.3, pants, true);
    legR.position.set(0.17, 0.72, 0);
    const torso = box(0.64, 0.72, 0.34, shirt);
    torso.position.y = 0.72 + 0.36;
    const armL = box(0.26, 0.68, 0.26, skin, true);
    armL.position.set(-0.46, 1.38, 0);
    armL.rotation.x = -Math.PI / 2 + 0.25; // silly arms-out pose
    const armR = box(0.26, 0.68, 0.26, skin, true);
    armR.position.set(0.46, 1.38, 0);
    armR.rotation.x = -Math.PI / 2 + 0.25;
    const headMats = [skin, skin, skin, skin, lam(tex.zFace), skin];
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), headMats);
    head.position.y = 1.44 + 0.34;
    parts.legL = legL;
    parts.legR = legR;
    parts.armL = armL;
    parts.armR = armR;
    parts.head = head;
    g.add(legL, legR, torso, armL, armR, head);
    g.userData = { kind, h: 2.05, radius: 0.42, parts };
    return g;
  }

  if (kind === "sheep") {
    const wool = lam(tex.wool);
    const dark = color("#6b6560");
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.3, 0.4], [0.3, 0.4], [-0.3, -0.4], [0.3, -0.4]]) {
      const leg = box(0.22, 0.46, 0.22, dark, true);
      leg.position.set(x, 0.46, z);
      legs.push(leg);
    }
    const body = box(0.92, 0.58, 1.18, wool);
    body.position.y = 0.74;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), [
      dark, dark, lam(tex.wool), dark, lam(tex.sheepFace), dark,
    ]);
    head.position.set(0, 0.98, 0.72);
    parts.legL = legs[0];
    parts.legR = legs[1];
    parts.head = head;
    g.add(...legs, body, head);
    g.userData = { kind, h: 1.25, radius: 0.55, parts };
    return g;
  }

  if (kind === "pig") {
    const skin = lam(tex.pigSkin);
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.26, 0.34], [0.26, 0.34], [-0.26, -0.34], [0.26, -0.34]]) {
      const leg = box(0.24, 0.36, 0.24, skin, true);
      leg.position.set(x, 0.36, z);
      legs.push(leg);
    }
    const body = box(0.82, 0.52, 1.02, skin);
    body.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), [
      skin, skin, skin, skin, lam(tex.pigFace), skin,
    ]);
    head.position.set(0, 0.78, 0.64);
    parts.legL = legs[0];
    parts.legR = legs[1];
    parts.head = head;
    g.add(...legs, body, head);
    g.userData = { kind, h: 1.0, radius: 0.48, parts };
    return g;
  }

  if (kind === "chicken") {
    const bodyMat = lam(tex.chickBody);
    const orange = color("#e8912a");
    const legL = box(0.07, 0.28, 0.07, orange, true);
    legL.position.set(-0.12, 0.28, 0);
    const legR = box(0.07, 0.28, 0.07, orange, true);
    legR.position.set(0.12, 0.28, 0);
    const body = box(0.46, 0.44, 0.58, bodyMat);
    body.position.y = 0.52;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), [
      bodyMat, bodyMat, bodyMat, bodyMat, lam(tex.chickFace), bodyMat,
    ]);
    head.position.set(0, 0.9, 0.22);
    const wingL = box(0.06, 0.26, 0.4, bodyMat);
    wingL.position.set(-0.26, 0.55, 0);
    const wingR = box(0.06, 0.26, 0.4, bodyMat);
    wingR.position.set(0.26, 0.55, 0);
    parts.legL = legL;
    parts.legR = legR;
    parts.armL = wingL;
    parts.armR = wingR;
    parts.head = head;
    g.add(legL, legR, body, head, wingL, wingR);
    g.userData = { kind, h: 1.05, radius: 0.3, parts };
    return g;
  }

  if (kind === "cow") {
    const hide = color("#5c4028");
    const patch = color("#f2ece0");
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.3, 0.44], [0.3, 0.44], [-0.3, -0.44], [0.3, -0.44]]) {
      const leg = box(0.26, 0.5, 0.26, hide, true);
      leg.position.set(x, 0.5, z);
      legs.push(leg);
    }
    const body = box(0.98, 0.66, 1.34, hide);
    body.position.y = 0.86;
    const spot = box(0.5, 0.1, 0.6, patch);
    spot.position.set(0.1, 1.2, -0.1);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.46), [
      hide, hide, hide, hide, patch, hide,
    ]);
    head.position.set(0, 1.1, 0.82);
    const eyeM = color("#2b2b2b");
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), eyeM);
    eyeL.position.set(-0.14, 1.16, 1.05);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    const snout = box(0.3, 0.14, 0.1, color("#c9a06a"));
    snout.position.set(0, 0.98, 1.06);
    parts.legL = legs[0];
    parts.legR = legs[1];
    parts.head = head;
    g.add(...legs, body, spot, head, eyeL, eyeR, snout);
    g.userData = { kind, h: 1.5, radius: 0.6, parts };
    return g;
  }

  if (kind === "horse") {
    const hide = color("#8a5a2f");
    const mane = color("#4a2f18");
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.26, 0.5], [0.26, 0.5], [-0.26, -0.5], [0.26, -0.5]]) {
      const leg = box(0.2, 0.72, 0.2, hide, true);
      leg.position.set(x, 0.72, z);
      legs.push(leg);
    }
    const body = box(0.68, 0.66, 1.42, hide);
    body.position.y = 1.08;
    const neck = box(0.34, 0.6, 0.34, hide);
    neck.position.set(0, 1.5, 0.72);
    neck.rotation.x = -0.4;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.48), [
      hide, hide, mane, hide, hide, hide,
    ]);
    head.position.set(0, 1.86, 1.02);
    const maneStrip = box(0.08, 0.5, 0.9, mane);
    maneStrip.position.set(0, 1.66, 0.5);
    const tail = box(0.1, 0.62, 0.1, mane);
    tail.position.set(0, 1.0, -0.74);
    tail.rotation.x = 0.35;
    parts.legL = legs[0];
    parts.legR = legs[1];
    parts.head = head;
    g.add(...legs, body, neck, head, maneStrip, tail);
    g.userData = { kind, h: 1.9, radius: 0.55, parts };
    return g;
  }

  // trader (friendly world guide)
  if (kind === "trader") {
    const robe = color("#8a6a4a");
    const skin = color("#d8a878");
    const legL = box(0.28, 0.5, 0.28, color("#5c4a30"), true);
    legL.position.set(-0.16, 0.5, 0);
    const legR = box(0.28, 0.5, 0.28, color("#5c4a30"), true);
    legR.position.set(0.16, 0.5, 0);
    const body = box(0.66, 0.92, 0.38, robe);
    body.position.y = 0.5 + 0.46;
    const headG = new THREE.Group();
    headG.position.y = 1.42 + 0.3;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), skin);
    headG.add(skull);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.16), color("#c9955f"));
    nose.position.set(0, -0.06, 0.36);
    headG.add(nose);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.06), color("#4a3320"));
    brow.position.set(0, 0.14, 0.32);
    headG.add(brow);
    const eyeM = color("#2b4a8a");
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.04), eyeM);
    eyeL.position.set(-0.14, 0.04, 0.32);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    headG.add(eyeL, eyeR);
    parts.legL = legL;
    parts.legR = legR;
    parts.head = headG;
    g.add(legL, legR, body, headG);
    g.userData = { kind, h: 2.0, radius: 0.42, parts };
    return g;
  }

  // bunny (pet companion)
  const fur = lam(tex.bunny);
  const body = box(0.4, 0.38, 0.56, fur);
  body.position.y = 0.32;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.32), [
    fur, fur, fur, fur, fur, fur,
  ]);
  head.position.set(0, 0.62, 0.3);
  const earL = box(0.09, 0.34, 0.06, fur);
  earL.position.set(-0.09, 0.94, 0.26);
  const earR = box(0.09, 0.34, 0.06, fur);
  earR.position.set(0.09, 0.94, 0.26);
  const tail = box(0.12, 0.12, 0.12, color("#ffffff"));
  tail.position.set(0, 0.34, -0.32);
  parts.head = head;
  g.add(body, head, earL, earR, tail);
  g.userData = { kind, h: 1.0, radius: 0.28, parts };
  return g;
}
