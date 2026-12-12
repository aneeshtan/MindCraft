import * as THREE from "three";
import { TILE, tileFor, simpleTile, B, CROSS } from "./blocks";

// ---------- procedural 16x16 tile painters (all original art) ----------
type Px = (x: number, y: number, color: string) => void;
type Painter = (px: Px, rnd: () => number) => void;

function makeRnd(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function speckle(px: Px, rnd: () => number, base: string, dark: string, light: string, n = 42): void {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, base);
  for (let i = 0; i < n; i++) {
    px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), rnd() > 0.5 ? dark : light);
  }
}

function oreTile(base: [string, string, string], nugget: string, shine: string): Painter {
  return (px, rnd) => {
    speckle(px, rnd, base[0], base[1], base[2], 46);
    for (let i = 0; i < 5; i++) {
      const x = 1 + Math.floor(rnd() * 13);
      const y = 1 + Math.floor(rnd() * 13);
      px(x, y, nugget);
      px(x + 1, y, nugget);
      px(x, y + 1, nugget);
      px(x + 1, y + 1, shine);
    }
  };
}

function flowerTile(petal: string, petal2: string, center: string): Painter {
  return (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (let y = 8; y < 15; y++) {
      px(7, y, "#3e7a1f");
      px(8, y, "#4c9128");
    }
    px(5, 10, "#4c9128");
    px(6, 9, "#3e7a1f");
    const petals: [number, number][] = [
      [6, 3], [7, 2], [8, 2], [9, 3], [6, 4], [9, 4], [5, 4], [10, 4], [6, 5], [9, 5], [7, 6], [8, 6],
    ];
    petals.forEach(([x, y]) => px(x, y, petal));
    [[7, 3], [8, 3], [7, 4], [8, 4], [7, 5], [8, 5], [6, 4], [9, 5]].forEach(([x, y]) => px(x, y, petal2));
    px(7, 4, center);
    px(8, 4, center);
    px(7, 5, center);
    px(8, 5, center);
  };
}

const STONE_BASE: [string, string, string] = ["#8a8a8a", "#747474", "#9c9c9c"];

const painters: Record<number, Painter> = {
  [TILE.GRASS_TOP]: (px, rnd) => speckle(px, rnd, "#6faf4a", "#5c9a3c", "#82c258", 60),
  [TILE.GRASS_SIDE]: (px, rnd) => {
    speckle(px, rnd, "#8a5f3c", "#75502f", "#9a6d45", 40);
    for (let x = 0; x < 16; x++) {
      const h = 2 + Math.floor(rnd() * 3);
      for (let y = 0; y < h; y++) px(x, y, rnd() > 0.5 ? "#6faf4a" : "#5c9a3c");
    }
  },
  [TILE.DIRT]: (px, rnd) => speckle(px, rnd, "#8a5f3c", "#6f4a2c", "#9a6d45", 50),
  [TILE.STONE]: (px, rnd) => speckle(px, rnd, ...STONE_BASE, 46),
  [TILE.SAND]: (px, rnd) => speckle(px, rnd, "#d9cf9f", "#c4b988", "#e8e0b4", 40),
  [TILE.LOG_SIDE]: (px, rnd) => {
    for (let x = 0; x < 16; x++) {
      const stripe = x % 4 === 0 ? "#55401f" : x % 4 === 2 ? "#7a5c32" : "#6b4f2a";
      for (let y = 0; y < 16; y++) px(x, y, rnd() > 0.92 ? "#55401f" : stripe);
    }
  },
  [TILE.LOG_TOP]: (px, rnd) => {
    speckle(px, rnd, "#b09055", "#9a7c46", "#c2a165", 20);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d > 6.5) px(x, y, "#6b4f2a");
        else if (Math.floor(d) % 2 === 0) px(x, y, "#8f7240");
      }
  },
  [TILE.LEAVES]: (px, rnd) => speckle(px, rnd, "#3e7a1f", "#2f6214", "#4c9128", 70),
  [TILE.WATER]: (px, rnd) => {
    speckle(px, rnd, "#3f6fd1", "#3763bd", "#4a7ce0", 30);
    for (let i = 0; i < 8; i++) {
      const y = Math.floor(rnd() * 16);
      const x = Math.floor(rnd() * 12);
      px(x, y, "#6b98e8");
      px(x + 1, y, "#6b98e8");
    }
  },
  [TILE.PLANK]: (px, rnd) => {
    speckle(px, rnd, "#b08a4f", "#9a763f", "#c09a5f", 30);
    for (let y = 0; y < 16; y++) if (y % 4 === 3) for (let x = 0; x < 16; x++) px(x, y, "#8f6f3a");
    px(2, 1, "#7a5c2c");
    px(13, 5, "#7a5c2c");
    px(4, 9, "#7a5c2c");
    px(11, 13, "#7a5c2c");
  },
  [TILE.COBBLE]: (px, rnd) => {
    speckle(px, rnd, "#7d7d7d", "#666666", "#949494", 40);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        if (x % 5 === 4 || y % 4 === 3) px(x, y, "#5a5a5a");
      }
  },
  [TILE.GLASS]: (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (let i = 0; i < 16; i++) {
      px(i, 0, "#d8f0f4");
      px(i, 15, "#d8f0f4");
      px(0, i, "#d8f0f4");
      px(15, i, "#d8f0f4");
    }
    px(3, 3, "#e8f8fa");
    px(4, 4, "#e8f8fa");
    px(5, 5, "#e8f8fa");
  },
  [TILE.SNOW]: (px, rnd) => speckle(px, rnd, "#f2f7fd", "#dde8f2", "#ffffff", 34),
  [TILE.SNOW_SIDE]: (px, rnd) => {
    speckle(px, rnd, "#8a5f3c", "#75502f", "#9a6d45", 40);
    for (let x = 0; x < 16; x++) {
      const h = 3 + Math.floor(rnd() * 3);
      for (let y = 0; y < h; y++) px(x, y, rnd() > 0.5 ? "#f2f7fd" : "#e2ecf6");
    }
  },
  [TILE.BRICK]: (px, rnd) => {
    speckle(px, rnd, "#96503f", "#7f4234", "#a65c48", 24);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const row = Math.floor(y / 4);
        const off = row % 2 === 0 ? 0 : 4;
        if (y % 4 === 3 || (x + off) % 8 === 7) px(x, y, "#b7b7b7");
      }
  },
  [TILE.BEDROCK]: (px, rnd) => speckle(px, rnd, "#3a3a3a", "#252525", "#565656", 60),
  [TILE.COAL]: oreTile(STONE_BASE, "#26262b", "#3d3d44"),
  [TILE.IRON]: oreTile(STONE_BASE, "#c9987a", "#e8c4a8"),
  [TILE.GOLDORE]: oreTile(STONE_BASE, "#e8c93f", "#ffe98a"),
  [TILE.GEM]: oreTile(STONE_BASE, "#d65fd6", "#f29df2"),
  [TILE.GOLD]: (px, rnd) => speckle(px, rnd, "#f4c53d", "#d3a322", "#ffe27a", 36),
  [TILE.CHEST_FRONT]: (px, rnd) => {
    speckle(px, rnd, "#9a6b33", "#82582a", "#b07e42", 26);
    for (let i = 0; i < 16; i++) {
      px(i, 0, "#5c3d1c");
      px(i, 7, "#5c3d1c");
      px(i, 15, "#5c3d1c");
      px(0, i, "#5c3d1c");
      px(15, i, "#5c3d1c");
    }
    px(7, 6, "#ffd83d");
    px(8, 6, "#ffd83d");
    px(7, 7, "#b8860b");
    px(8, 7, "#b8860b");
    px(7, 8, "#ffd83d");
    px(8, 8, "#ffd83d");
    px(7, 9, "#8a6508");
    px(8, 9, "#8a6508");
    void rnd;
  },
  [TILE.CHEST_SIDE]: (px, rnd) => {
    speckle(px, rnd, "#8f6230", "#7a5227", "#a5743c", 26);
    for (let i = 0; i < 16; i++) {
      px(i, 0, "#5c3d1c");
      px(i, 15, "#5c3d1c");
      px(0, i, "#5c3d1c");
      px(15, i, "#5c3d1c");
    }
  },
  [TILE.CHEST_TOP]: (px, rnd) => {
    speckle(px, rnd, "#a5743c", "#8f6230", "#b8834a", 26);
    for (let i = 0; i < 16; i++) {
      px(i, 0, "#5c3d1c");
      px(i, 15, "#5c3d1c");
      px(0, i, "#5c3d1c");
      px(15, i, "#5c3d1c");
    }
    for (let i = 2; i < 14; i++) px(i, 7, "#5c3d1c");
  },
  [TILE.LAMP]: (px, rnd) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        px(x, y, d < 2.5 ? "#fffbe0" : d < 5 ? "#ffe98a" : d < 7 ? "#f4c53d" : "#c9992a");
      }
    void rnd;
  },
  [TILE.CRYSTAL]: (px, rnd) => {
    speckle(px, rnd, "#b06fe0", "#9554c9", "#cf96f2", 40);
    for (let i = 0; i < 6; i++) {
      const x = 2 + Math.floor(rnd() * 11);
      const y = 2 + Math.floor(rnd() * 11);
      px(x, y, "#f2d9ff");
      px(x + 1, y + 1, "#f2d9ff");
    }
  },
  [TILE.DIAMOND]: (px, rnd) => {
    speckle(px, rnd, "#5fd6d6", "#3fb8b8", "#8af2f2", 36);
    for (let i = 0; i < 5; i++) {
      const x = 2 + Math.floor(rnd() * 11);
      const y = 2 + Math.floor(rnd() * 11);
      px(x, y, "#e0ffff");
      px(x + 1, y, "#b8f8f8");
    }
  },
  [TILE.FLOWER_R]: flowerTile("#e04343", "#c22f2f", "#ffd83d"),
  [TILE.FLOWER_Y]: flowerTile("#ffd83d", "#f4c020", "#e07b1f"),
  [TILE.LADDER]: (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (let y = 0; y < 16; y++) {
      px(2, y, "#6b4f2a");
      px(3, y, "#7a5c32");
      px(12, y, "#7a5c32");
      px(13, y, "#6b4f2a");
    }
    for (const ry of [1, 5, 9, 13]) {
      for (let x = 3; x <= 12; x++) px(x, ry, "#8f7240");
      for (let x = 3; x <= 12; x++) px(x, ry + 1, "#6b4f2a");
    }
  },
  [TILE.FARMLAND_TOP]: (px, rnd) => {
    speckle(px, rnd, "#5c4326", "#4a351d", "#6f5330", 40);
    for (let x = 0; x < 16; x += 4) for (let y = 0; y < 16; y++) px(x, y, "#3f2e19");
  },
  [TILE.WHEAT_0]: (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (const x of [5, 8, 11]) for (let y = 11; y < 15; y++) px(x, y, "#4c9128");
  },
  [TILE.WHEAT_1]: (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (const x of [3, 6, 9, 12]) for (let y = 6; y < 15; y++) px(x, y, y < 9 ? "#8fa83c" : "#4c9128");
  },
  [TILE.WHEAT_2]: (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (const x of [2, 5, 8, 11, 14]) {
      for (let y = 3; y < 15; y++) px(x, y, y < 8 ? "#e8c93f" : "#a68a2c");
      px(x, 2, "#f4c53d");
    }
  },
  [TILE.SEED]: (px, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    speckle((x, y, c) => { if (x >= 3 && x < 13 && y >= 3 && y < 13) px(x, y, c); }, rnd, "#c9a35a", "#a6813f", "#e0bd78", 30);
  },
  [TILE.WOOL]: (px, rnd) => speckle(px, rnd, "#f2efe6", "#dcd7c8", "#ffffff", 50),
  [TILE.BREAD]: (px, rnd) => {
    speckle(px, rnd, "#c99a52", "#b0813e", "#dcb06a", 30);
    for (let i = 3; i < 13; i++) px(i, 3, "#8f6a34");
    px(6, 7, "#8f6a34");
    px(9, 7, "#8f6a34");
    px(6, 10, "#8f6a34");
    px(9, 10, "#8f6a34");
  },
  [TILE.APPLE]: (px, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    speckle((x, y, c) => { if (Math.hypot(x - 8, y - 9) < 6) px(x, y, c); }, rnd, "#d63b2f", "#b82c22", "#ea6155", 26);
    px(8, 2, "#5c3d1c");
    px(9, 2, "#4c9128");
  },
  [TILE.EGG]: (px, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    speckle((x, y, c) => { if (Math.hypot((x - 8) / 1.15, (y - 9) / 1.5) < 5) px(x, y, c); }, rnd, "#f5f0dc", "#e8dfc0", "#ffffff", 14);
  },
  [TILE.MILK]: (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    for (let y = 3; y < 14; y++) for (let x = 4; x < 12; x++) px(x, y, "#f4f4f4");
    for (let x = 5; x < 11; x++) px(x, 3, "#dfe6ea");
    for (let y = 3; y < 6; y++) { px(4, y, "#dfe6ea"); px(11, y, "#dfe6ea"); }
  },
  [TILE.WHEAT]: (px, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, "rgba(0,0,0,0)");
    speckle((x, y, c) => { if (x >= 2 && x < 14 && y >= 4 && y < 12) px(x, y, c); }, rnd, "#e8c93f", "#c9a82e", "#f4dc6a", 40);
  },
  [TILE.BED_TOP]: (px, rnd) => {
    speckle(px, rnd, "#d63b2f", "#b82c22", "#ea6155", 24);
    for (let y = 0; y < 5; y++) for (let x = 1; x < 15; x++) px(x, y, "#f4f4f4");
    for (let i = 2; i < 14; i += 3) px(i, 2, "#dfe6ea");
    for (let i = 0; i < 16; i++) { px(i, 15, "#5c3d1c"); px(i, 14, "#7a5227"); }
  },
  [TILE.BED_SIDE]: (px, rnd) => {
    speckle(px, rnd, "#7a5227", "#5c3d1c", "#8f6230", 30);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) px(x, y, "#d63b2f");
    for (let x = 0; x < 16; x++) px(x, 4, "#b82c22");
  },
};

const tileCanvases: Record<number, HTMLCanvasElement> = {};

export function getTileCanvas(t: number): HTMLCanvasElement {
  if (tileCanvases[t]) return tileCanvases[t];
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const g = c.getContext("2d")!;
  const painter = painters[t] ?? painters[TILE.STONE];
  painter((x, y, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  }, makeRnd(t * 977 + 13));
  tileCanvases[t] = c;
  return c;
}

// Atlas: 8 x 6 tiles of 16px = 128x96
export function createAtlasTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 96;
  const g = c.getContext("2d")!;
  for (const key of Object.keys(painters)) {
    const t = Number(key);
    g.drawImage(getTileCanvas(t), (t % 8) * 16, Math.floor(t / 8) * 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function atlasUV(t: number): [number, number, number, number] {
  const u0 = ((t % 8) * 16) / 128;
  const v0 = 1 - ((Math.floor(t / 8) + 1) * 16) / 96;
  return [u0, v0, u0 + 16 / 128, v0 + 16 / 96];
}

export function tileOf(id: number, face: number): number {
  const s = simpleTile(id);
  if (s !== undefined && face !== 2 && face !== 3) return s;
  if (s !== undefined && (face === 2 || face === 3)) return s;
  return tileFor(id, face);
}

export function tileOfFace(id: number, face: number): number {
  const s = simpleTile(id);
  return s !== undefined ? s : tileFor(id, face);
}

export { CROSS };

// ---------- isometric hotbar icons ----------
const iconCache: Record<number, string> = {};

function shadedTile(t: number, amount: number): HTMLCanvasElement {
  const src = getTileCanvas(t);
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const g = c.getContext("2d")!;
  g.drawImage(src, 0, 0);
  g.fillStyle = `rgba(0,0,0,${amount})`;
  g.fillRect(0, 0, 16, 16);
  return c;
}

export function getBlockIcon(id: number): string {
  if (iconCache[id]) return iconCache[id];
  const size = 48;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  const topT = tileOfFace(id, 3);
  const sideT = tileOfFace(id, 0);
  const top = getTileCanvas(topT);
  const left = shadedTile(sideT, 0.34);
  const right = shadedTile(sideT, 0.18);
  g.setTransform(1.25, 0.625, -1.25, 0.625, 24, 4);
  g.drawImage(top, 0, 0);
  g.setTransform(1.25, 0.625, 0, 1.375, 4, 14.5);
  g.drawImage(left, 0, 0);
  g.setTransform(1.25, -0.625, 0, 1.375, 24, 25.5);
  g.drawImage(right, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const url = c.toDataURL();
  iconCache[id] = url;
  return url;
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
