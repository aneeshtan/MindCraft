import * as THREE from "three";

/**
 * The blocky body a friend shows up as, plus the floating name above it.
 *
 * Friends are drawn in their own random colour so a 5-year-old can tell "the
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
}

export interface Avatar {
  group: THREE.Group;
  parts: AvatarParts;
  dispose: () => void;
}

const SKIN = "#e0b18a";
const geoCache = new Map<string, THREE.BoxGeometry>();

function box(w: number, h: number, d: number, mat: THREE.Material, pivotTop = false): THREE.Mesh {
  const key = `${w}|${h}|${d}|${pivotTop ? 1 : 0}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    if (pivotTop) g.translate(0, -h / 2, 0);
    geoCache.set(key, g);
  }
  return new THREE.Mesh(g, mat);
}

/** A friendly face on the front of the head, in the player's own colour scheme. */
function faceTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const g = c.getContext("2d")!;
  g.fillStyle = SKIN;
  g.fillRect(0, 0, 16, 16);
  // hair in the player's colour, so head and shirt read as one character
  g.fillStyle = color;
  g.fillRect(0, 0, 16, 4);
  g.fillStyle = "#ffffff";
  g.fillRect(3, 7, 3, 3);
  g.fillRect(10, 7, 3, 3);
  g.fillStyle = "#26313f";
  g.fillRect(4, 8, 2, 2);
  g.fillRect(11, 8, 2, 2);
  g.fillStyle = "#b9765a";
  g.fillRect(6, 12, 4, 1); // little smile
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

export function makeNameTag(name: string, color: string): THREE.Sprite {
  const c = document.createElement("canvas");
  const pad = 16;
  const g0 = c.getContext("2d")!;
  g0.font = "bold 44px system-ui, sans-serif";
  const w = Math.ceil(g0.measureText(name).width) + pad * 2;
  c.width = Math.max(64, w);
  c.height = 76;
  const g = c.getContext("2d")!;
  g.font = "bold 44px system-ui, sans-serif";
  g.textBaseline = "middle";
  g.fillStyle = "rgba(10,12,18,0.82)";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = color;
  g.lineWidth = 5;
  g.strokeRect(2.5, 2.5, c.width - 5, c.height - 5);
  g.fillStyle = "#ffffff";
  g.fillText(name, pad, c.height / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  // Drawn on top of the world: a friend behind a hill still shows their name,
  // which is most of how you find each other.
  sprite.renderOrder = 999;
  const scale = 0.6;
  sprite.scale.set((c.width / c.height) * scale, scale, 1);
  return sprite;
}

export function createAvatar(name: string, color: string): Avatar {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const faceTex = faceTexture(color);
  const skin = new THREE.MeshLambertMaterial({ color: SKIN });
  const shirt = new THREE.MeshLambertMaterial({ color });
  const pants = new THREE.MeshLambertMaterial({ color: "#3b4a6b" });
  const headSide = new THREE.MeshLambertMaterial({ color: SKIN });
  const headTop = new THREE.MeshLambertMaterial({ color });
  const face = new THREE.MeshLambertMaterial({ map: faceTex });
  disposables.push(faceTex, skin, shirt, pants, headSide, headTop, face);

  const legL = box(0.3, 0.78, 0.3, pants, true);
  legL.position.set(-0.17, 0.78, 0);
  const legR = box(0.3, 0.78, 0.3, pants, true);
  legR.position.set(0.17, 0.78, 0);

  const torso = box(0.64, 0.74, 0.36, shirt);
  torso.position.y = 0.78 + 0.37;

  const armL = box(0.26, 0.7, 0.26, shirt, true);
  armL.position.set(-0.46, 1.46, 0);
  const armR = box(0.26, 0.7, 0.26, shirt, true);
  armR.position.set(0.46, 1.46, 0);

  // +Z is "forward" for the face, matching how yaw is applied below.
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), [
    headSide, headSide, headTop, headSide, face, headSide,
  ]);
  head.position.y = 1.52 + 0.34;

  body.add(legL, legR, torso, armL, armR, head);
  group.add(body);

  const tag = makeNameTag(name, color);
  tag.position.y = 2.46;
  group.add(tag);

  return {
    group,
    parts: { legL, legR, armL, armR, body, tag },
    dispose: () => {
      (tag.material as THREE.SpriteMaterial).map?.dispose();
      (tag.material as THREE.SpriteMaterial).dispose();
      head.geometry.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
