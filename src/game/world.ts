import * as THREE from "three";
import { B, SOLID, UNBREAKABLE } from "./blocks";
import { fbm, fbm3, hash2, valueNoise, rand01 } from "./noise";
import { createAtlasTexture, atlasUV, tileOfFace } from "./textures";

export const CS = 16;
export const H = 64;
export const SEA = 21;

export type Biome = "plains" | "forest" | "desert" | "snow";

export interface ChunkMeshes {
  opaque: THREE.Mesh;
  cutout: THREE.Mesh | null;
  water: THREE.Mesh | null;
}

const keyOf = (cx: number, cz: number) => `${cx},${cz}`;
const idxOf = (lx: number, y: number, lz: number) => (y * CS + lz) * CS + lx;

interface FaceCorner {
  pos: [number, number, number];
  uv: [number, number];
}
interface FaceDef {
  dir: [number, number, number];
  tile: number;
  shade: number;
  corners: FaceCorner[];
}

const FACES: FaceDef[] = [
  {
    dir: [-1, 0, 0], tile: 0, shade: 0.78,
    corners: [
      { pos: [0, 1, 0], uv: [0, 1] }, { pos: [0, 0, 0], uv: [0, 0] },
      { pos: [0, 1, 1], uv: [1, 1] }, { pos: [0, 0, 1], uv: [1, 0] },
    ],
  },
  {
    dir: [1, 0, 0], tile: 0, shade: 0.82,
    corners: [
      { pos: [1, 1, 1], uv: [0, 1] }, { pos: [1, 0, 1], uv: [0, 0] },
      { pos: [1, 1, 0], uv: [1, 1] }, { pos: [1, 0, 0], uv: [1, 0] },
    ],
  },
  {
    dir: [0, -1, 0], tile: 2, shade: 0.58,
    corners: [
      { pos: [1, 0, 1], uv: [1, 0] }, { pos: [0, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 0], uv: [1, 1] }, { pos: [0, 0, 0], uv: [0, 1] },
    ],
  },
  {
    dir: [0, 1, 0], tile: 3, shade: 1.0,
    corners: [
      { pos: [0, 1, 1], uv: [1, 1] }, { pos: [1, 1, 1], uv: [0, 1] },
      { pos: [0, 1, 0], uv: [1, 0] }, { pos: [1, 1, 0], uv: [0, 0] },
    ],
  },
  {
    dir: [0, 0, -1], tile: 0, shade: 0.7,
    corners: [
      { pos: [1, 0, 0], uv: [0, 0] }, { pos: [0, 0, 0], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [0, 1] }, { pos: [0, 1, 0], uv: [1, 1] },
    ],
  },
  {
    dir: [0, 0, 1], tile: 0, shade: 0.74,
    corners: [
      { pos: [0, 0, 1], uv: [0, 0] }, { pos: [1, 0, 1], uv: [1, 0] },
      { pos: [0, 1, 1], uv: [0, 1] }, { pos: [1, 1, 1], uv: [1, 1] },
    ],
  },
];

export class World {
  seed: number;
  opened = new Set<string>();
  readonly material: THREE.MeshLambertMaterial;
  readonly cutoutMaterial: THREE.MeshLambertMaterial;
  readonly waterMaterial: THREE.MeshLambertMaterial;

  private data = new Map<string, Uint8Array>();
  private mods = new Map<string, Map<number, number>>();
  private meshes = new Map<string, ChunkMeshes>();
  private genQueue = new Set<string>();
  private meshQueue = new Set<string>();

  constructor(seed: number) {
    this.seed = seed;
    const atlas = createAtlasTexture();
    this.material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    this.cutoutMaterial = new THREE.MeshLambertMaterial({
      map: atlas, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide,
    });
    this.waterMaterial = new THREE.MeshLambertMaterial({
      map: atlas, vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false,
    });
  }

  // ---------- terrain math ----------
  biomeAt(x: number, z: number): Biome {
    const temp = fbm(x * 0.0035, z * 0.0035, this.seed + 500, 2);
    const moist = fbm(x * 0.0035, z * 0.0035, this.seed + 700, 2);
    if (temp > 0.6 && moist < 0.45) return "desert";
    if (temp < 0.3) return "snow";
    if (moist > 0.58) return "forest";
    return "plains";
  }

  terrainHeight(x: number, z: number): number {
    const continent = fbm(x * 0.006, z * 0.006, this.seed, 3);
    const mountain = fbm(x * 0.016, z * 0.016, this.seed + 7, 3);
    let h = 20 + continent * 13 + Math.pow(Math.max(0, mountain - 0.52), 1.7) * 85;
    const rv = valueNoise(x * 0.0075, z * 0.0075, this.seed + 900);
    const d = Math.abs(rv - 0.5);
    if (d < 0.02) h = Math.min(h, SEA - 3);
    else if (d < 0.05) h = Math.min(h, SEA);
    return Math.max(5, Math.min(H - 14, Math.floor(h)));
  }

  villageAt(cx: number, cz: number): boolean {
    if (hash2(cx, cz, this.seed + 1234) >= 0.05) return false;
    return this.biomeAt(cx * CS + 8, cz * CS + 8) === "plains";
  }

  // ---------- chunk data ----------
  private generateData(cx: number, cz: number): Uint8Array {
    const arr = new Uint8Array(CS * CS * H);
    const isVillage = this.villageAt(cx, cz);
    const biomeC = this.biomeAt(cx * CS + 8, cz * CS + 8);
    const heights: number[] = new Array(CS * CS);

    for (let lz = 0; lz < CS; lz++) {
      for (let lx = 0; lx < CS; lx++) {
        const wx = cx * CS + lx;
        const wz = cz * CS + lz;
        const h = this.terrainHeight(wx, wz);
        heights[lz * CS + lx] = h;
        const biome = this.biomeAt(wx, wz);
        const beach = h <= SEA + 2;
        for (let y = 0; y <= Math.max(h, SEA); y++) {
          let id: number = B.AIR;
          if (y === 0) id = B.BEDROCK;
          else if (y < h - 3) {
            id = B.STONE;
            const r = rand01(wx * 0.731 + y * 3.71 + wz * 1.93 + this.seed * 0.17);
            if (r < 0.0035 && y < 14) id = B.GEM;
            else if (r < 0.011 && y < 20) id = B.GOLDORE;
            else if (r < 0.028 && y < 32) id = B.IRON;
            else if (r < 0.065) id = B.COAL;
          } else if (y < h) {
            id = biome === "desert" || beach ? B.SAND : B.DIRT;
          } else if (y === h) {
            if (biome === "desert" || beach) id = B.SAND;
            else if (biome === "snow") id = B.SNOW;
            else id = B.GRASS;
          } else if (y <= SEA) id = B.WATER;
          // caves
          if (id !== B.AIR && id !== B.BEDROCK && id !== B.WATER && y >= 4 && y < h - 1) {
            const c = fbm3(wx * 0.06, y * 0.09, wz * 0.06, this.seed + 300, 2);
            if (c > 0.77) id = B.AIR;
          }
          if (id !== B.AIR) arr[idxOf(lx, y, lz)] = id;
        }
        // flowers
        if (!isVillage && h > SEA && (biome === "plains" || biome === "forest")) {
          const fr = hash2(wx, wz, this.seed + 77);
          if (fr < (biome === "plains" ? 0.045 : 0.02)) {
            arr[idxOf(lx, h + 1, lz)] = fr < 0.02 ? B.FLOWER_R : B.FLOWER_Y;
          }
        }
      }
    }

    // trees (kept away from chunk edges so they fit inside)
    if (!isVillage && biomeC !== "desert") {
      const tries = biomeC === "forest" ? 7 : biomeC === "snow" ? 2 : 3;
      for (let i = 0; i < tries; i++) {
        const lx = 3 + Math.floor(hash2(cx * 13 + i, cz * 7, this.seed + 500) * 10);
        const lz = 3 + Math.floor(hash2(cx * 11, cz * 17 + i, this.seed + 501) * 10);
        const wx = cx * CS + lx;
        const wz = cz * CS + lz;
        const h = heights[lz * CS + lx];
        if (h <= SEA) continue;
        if (arr[idxOf(lx, h, lz)] !== B.GRASS && arr[idxOf(lx, h, lz)] !== B.SNOW) continue;
        const th = 4 + Math.floor(hash2(wx, wz, this.seed + 502) * 2);
        for (let y = h + 1; y <= h + th; y++) arr[idxOf(lx, y, lz)] = B.LOG;
        for (let dy = th - 1; dy <= th + 1; dy++) {
          const r = dy <= th ? 2 : 1;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (Math.abs(dx) === r && Math.abs(dz) === r && rand01(dx + dz + wx + wz) > 0.5) continue;
              const nx = lx + dx;
              const nz = lz + dz;
              if (nx < 0 || nx >= CS || nz < 0 || nz >= CS) continue;
              const yy = h + dy;
              if (yy < H && arr[idxOf(nx, yy, nz)] === B.AIR) arr[idxOf(nx, yy, nz)] = B.LEAVES;
            }
          }
        }
        if (h + th + 2 < H) arr[idxOf(lx, h + th + 2, lz)] = B.LEAVES;
      }
    }

    // village hut
    if (isVillage) {
      const h = heights[8 * CS + 8];
      if (h > SEA) {
        for (let lx = 4; lx <= 12; lx++)
          for (let lz = 4; lz <= 12; lz++) {
            for (let y = h + 1; y <= h + 8; y++) if (y < H) arr[idxOf(lx, y, lz)] = B.AIR;
          }
        for (let lx = 5; lx <= 11; lx++)
          for (let lz = 5; lz <= 11; lz++) {
            const edge = lx === 5 || lx === 11 || lz === 5 || lz === 11;
            for (let y = h + 1; y <= h + 3; y++) {
              if (!edge) continue;
              const corner = (lx === 5 || lx === 11) && (lz === 5 || lz === 11);
              let id: number = corner ? B.LOG : B.PLANK;
              if (lx === 8 && lz === 5 && y <= h + 2) id = B.AIR; // door
              if ((lx === 5 || lx === 11) && lz === 8 && y === h + 2) id = B.GLASS; // windows
              arr[idxOf(lx, y, lz)] = id;
            }
            arr[idxOf(lx, h + 4, lz)] = B.PLANK; // roof
          }
        arr[idxOf(6, h + 1, 6)] = B.CHEST; // village word chest
        arr[idxOf(10, h + 1, 10)] = B.LAMP;
        arr[idxOf(10, h + 1, 6)] = B.BED;
      }
    } else if (hash2(cx, cz, this.seed + 999) < 0.05) {
      // wild word chest
      const lx = 4 + Math.floor(hash2(cx, cz, this.seed + 1000) * 8);
      const lz = 4 + Math.floor(hash2(cx, cz, this.seed + 1001) * 8);
      const h = heights[lz * CS + lx];
      if (h > SEA && arr[idxOf(lx, h, lz)] !== B.WATER) arr[idxOf(lx, h + 1, lz)] = B.CHEST;
    }

    return arr;
  }

  private getChunk(cx: number, cz: number): Uint8Array {
    const key = keyOf(cx, cz);
    let arr = this.data.get(key);
    if (!arr) {
      arr = this.generateData(cx, cz);
      const m = this.mods.get(key);
      if (m) m.forEach((id, i) => (arr![i] = id));
      this.data.set(key, arr);
    }
    return arr;
  }

  getBlock(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return B.AIR;
    const cx = Math.floor(x / CS);
    const cz = Math.floor(z / CS);
    const arr = this.data.get(keyOf(cx, cz));
    if (!arr) {
      // fast path for physics: use generated terrain approximation when chunk not loaded
      return B.AIR;
    }
    return arr[idxOf(x - cx * CS, y, z - cz * CS)];
  }

  getBlockGen(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return B.AIR;
    const cx = Math.floor(x / CS);
    const cz = Math.floor(z / CS);
    const arr = this.getChunk(cx, cz);
    return arr[idxOf(x - cx * CS, y, z - cz * CS)];
  }

  setBlock(x: number, y: number, z: number, id: number): void {
    if (y < 1 || y >= H) return;
    const cx = Math.floor(x / CS);
    const cz = Math.floor(z / CS);
    const lx = x - cx * CS;
    const lz = z - cz * CS;
    const arr = this.getChunk(cx, cz);
    const i = idxOf(lx, y, lz);
    arr[i] = id;
    const key = keyOf(cx, cz);
    if (!this.mods.has(key)) this.mods.set(key, new Map());
    this.mods.get(key)!.set(i, id);
    this.markDirty(cx, cz);
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CS - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CS - 1) this.markDirty(cx, cz + 1);
  }

  private markDirty(cx: number, cz: number): void {
    if (this.data.has(keyOf(cx, cz))) this.meshQueue.add(keyOf(cx, cz));
  }

  getHeight(x: number, z: number): number {
    const cx = Math.floor(x / CS);
    const cz = Math.floor(z / CS);
    const arr = this.getChunk(cx, cz);
    for (let y = H - 1; y >= 0; y--) {
      if (arr[idxOf(x - cx * CS, y, z - cz * CS)] !== B.AIR) return y;
    }
    return 0;
  }

  surfaceY(x: number, z: number): number {
    const cx = Math.floor(x / CS);
    const cz = Math.floor(z / CS);
    const arr = this.getChunk(cx, cz);
    for (let y = H - 1; y >= 0; y--) {
      const id = arr[idxOf(x - cx * CS, y, z - cz * CS)];
      if (SOLID[id]) return y;
    }
    return 0;
  }

  isUnbreakable(x: number, y: number, z: number): boolean {
    return UNBREAKABLE.has(this.getBlockGen(x, y, z));
  }

  // ---------- meshing ----------
  private buildChunk(cx: number, cz: number): ChunkMeshes {
    const buffers = {
      opaque: { pos: [] as number[], norm: [] as number[], col: [] as number[], uv: [] as number[], idx: [] as number[] },
      cutout: { pos: [] as number[], norm: [] as number[], col: [] as number[], uv: [] as number[], idx: [] as number[] },
      water: { pos: [] as number[], norm: [] as number[], col: [] as number[], uv: [] as number[], idx: [] as number[] },
    };
    type Buf = (typeof buffers)["opaque"];

    const pushFace = (buf: Buf, x: number, y: number, z: number, face: FaceDef, tile: number, tint: number, yTop = 1) => {
      const [u0, v0, u1, v1] = atlasUV(tile);
      const base = buf.pos.length / 3;
      for (const c of face.corners) {
        buf.pos.push(x + c.pos[0], y + c.pos[1] * yTop, z + c.pos[2]);
        buf.norm.push(face.dir[0], face.dir[1], face.dir[2]);
        buf.col.push(face.shade * tint, face.shade * tint, face.shade * tint);
        buf.uv.push(u0 + c.uv[0] * (u1 - u0), v0 + c.uv[1] * (v1 - v0));
      }
      buf.idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    };

    const pushCross = (buf: Buf, x: number, y: number, z: number, tile: number, tint: number) => {
      const [u0, v0, u1, v1] = atlasUV(tile);
      const quads: [number, number, number, number, number, number, number, number][] = [
        [x + 0.15, z + 0.15, x + 0.85, z + 0.85, 0.577, 0.577, 0.577, 0.577],
        [x + 0.85, z + 0.15, x + 0.15, z + 0.85, -0.577, 0.577, -0.577, 0.577],
      ];
      for (const [x1, z1, x2, z2, nx, ny, nz, shade] of quads) {
        const base = buf.pos.length / 3;
        const pts: [number, number, number, number, number][] = [
          [x2, y + 0.9, z2, 1, 1], [x1, y + 0.9, z1, 0, 1],
          [x2, y + 0.05, z2, 1, 0], [x1, y + 0.05, z1, 0, 0],
        ];
        for (const [px, py, pz, uu, vv] of pts) {
          buf.pos.push(px, py, pz);
          buf.norm.push(nx, ny, nz);
          buf.col.push(shade * tint, shade * tint, shade * tint);
          buf.uv.push(u0 + uu * (u1 - u0), v0 + vv * (v1 - v0));
        }
        buf.idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    };

    const get = (x: number, y: number, z: number): number => {
      const lx = x - cx * CS;
      const lz = z - cz * CS;
      if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) {
        if (y < 0) return B.BEDROCK;
        if (y >= H) return B.AIR;
        return this.getChunk(cx, cz)[idxOf(lx, y, lz)];
      }
      return this.getBlockGen(x, y, z);
    };
    const hides = (id: number, self: number): boolean => {
      if (id === B.AIR) return false;
      if (self === B.WATER) return id === B.WATER;
      if (
        id === B.WATER || id === B.GLASS || id === B.FLOWER_R || id === B.FLOWER_Y || id === B.LADDER ||
        id === B.WHEAT_0 || id === B.WHEAT_1 || id === B.WHEAT_2
      )
        return false;
      return true;
    };

    for (let lz = 0; lz < CS; lz++) {
      for (let lx = 0; lx < CS; lx++) {
        for (let y = 0; y < H; y++) {
          const id = this.getChunk(cx, cz)[idxOf(lx, y, lz)];
          if (id === B.AIR) continue;
          const wx = cx * CS + lx;
          const wz = cz * CS + lz;
          const tint = 0.94 + 0.06 * rand01(wx * 3.3 + y * 7.7 + wz * 11.1);

          if (
            id === B.FLOWER_R || id === B.FLOWER_Y || id === B.LADDER ||
            id === B.WHEAT_0 || id === B.WHEAT_1 || id === B.WHEAT_2
          ) {
            pushCross(buffers.cutout, wx, y, wz, tileOfFace(id, 0), tint);
            continue;
          }
          if (id === B.WATER) {
            if (get(wx, y + 1, wz) === B.AIR) pushFace(buffers.water, wx, y, wz, FACES[3], tileOfFace(id, 3), 0.86, 0.88);
            for (const f of [FACES[0], FACES[1], FACES[4], FACES[5]]) {
              if (get(wx + f.dir[0], y + f.dir[1], wz + f.dir[2]) === B.AIR)
                pushFace(buffers.water, wx, y, wz, f, tileOfFace(id, 0), 0.8, 0.88);
            }
            continue;
          }
          const isCut = id === B.GLASS;
          const buf = isCut ? buffers.cutout : buffers.opaque;
          for (const f of FACES) {
            const nid = get(wx + f.dir[0], y + f.dir[1], wz + f.dir[2]);
            if (hides(nid, id)) continue;
            pushFace(buf, wx, y, wz, f, tileOfFace(id, f.tile), tint);
          }
        }
      }
    }

    const make = (buf: (typeof buffers)["opaque"], mat: THREE.Material): THREE.Mesh | null => {
      if (buf.idx.length === 0) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(buf.norm, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2));
      g.setIndex(buf.idx);
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      return m;
    };

    return {
      opaque: make(buffers.opaque, this.material)!,
      cutout: make(buffers.cutout, this.cutoutMaterial),
      water: make(buffers.water, this.waterMaterial),
    };
  }

  private disposeMeshes(m: ChunkMeshes): void {
    m.opaque.geometry.dispose();
    m.cutout?.geometry.dispose();
    m.water?.geometry.dispose();
  }

  // ---------- streaming ----------
  stream(
    px: number,
    pz: number,
    radius: number,
    onChunk: (key: string, meshes: ChunkMeshes | null) => void
  ): void {
    const ccx = Math.floor(px / CS);
    const ccz = Math.floor(pz / CS);
    const needed = new Set<string>();
    for (let dx = -radius; dx <= radius; dx++)
      for (let dz = -radius; dz <= radius; dz++) needed.add(keyOf(ccx + dx, ccz + dz));

    // unload far chunks
    for (const key of Array.from(this.meshes.keys())) {
      if (!needed.has(key)) {
        onChunk(key, null);
        this.disposeMeshes(this.meshes.get(key)!);
        this.meshes.delete(key);
        this.meshQueue.delete(key);
        const [cx, cz] = key.split(",").map(Number);
        if (Math.abs(cx - ccx) > radius + 2 || Math.abs(cz - ccz) > radius + 2) {
          this.data.delete(key);
          this.genQueue.delete(key);
        }
      }
    }

    // queue missing
    const dist = (key: string) => {
      const [cx, cz] = key.split(",").map(Number);
      return Math.max(Math.abs(cx - ccx), Math.abs(cz - ccz));
    };
    for (const key of needed) {
      if (!this.data.has(key)) this.genQueue.add(key);
      else if (!this.meshes.has(key)) this.meshQueue.add(key);
    }

    const sortedGen = Array.from(this.genQueue).sort((a, b) => dist(a) - dist(b));
    const sortedMesh = Array.from(this.meshQueue).sort((a, b) => dist(a) - dist(b));

    let budget = 2;
    for (const key of sortedGen) {
      if (budget <= 0) break;
      this.genQueue.delete(key);
      if (this.data.has(key)) continue;
      const [cx, cz] = key.split(",").map(Number);
      this.getChunk(cx, cz);
      this.meshQueue.add(key);
      budget--;
    }
    budget = 2;
    for (const key of sortedMesh) {
      if (budget <= 0) break;
      this.meshQueue.delete(key);
      if (!this.data.has(key)) continue;
      const [cx, cz] = key.split(",").map(Number);
      const old = this.meshes.get(key);
      const m = this.buildChunk(cx, cz);
      this.meshes.set(key, m);
      if (old) this.disposeMeshes(old);
      onChunk(key, m);
      budget--;
    }
  }

  meshCount(): number {
    return this.meshes.size;
  }

  // ---------- persistence ----------
  saveMods(): string {
    const mods: Record<string, [number, number][]> = {};
    this.mods.forEach((m, k) => {
      mods[k] = Array.from(m.entries());
    });
    return JSON.stringify({ mods, opened: Array.from(this.opened) });
  }

  /**
   * Every block a player changed, in world coordinates — the payload a friend
   * needs to see the same houses and tunnels as the host.
   */
  exportEdits(): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    this.mods.forEach((m, key) => {
      const [cxs, czs] = key.split(",");
      const cx = Number(cxs);
      const cz = Number(czs);
      m.forEach((id, i) => {
        const lx = i % CS;
        const lz = ((i - lx) / CS) % CS;
        const y = Math.floor(i / (CS * CS));
        out.push([cx * CS + lx, y, cz * CS + lz, id]);
      });
    });
    return out;
  }

  /** The other half of exportEdits: stamp a whole world's changes on at once. */
  applyEdits(edits: [number, number, number, number][]): void {
    for (const [x, y, z, id] of edits) {
      if (y < 0 || y >= H) continue;
      const cx = Math.floor(x / CS);
      const cz = Math.floor(z / CS);
      const key = keyOf(cx, cz);
      if (!this.mods.has(key)) this.mods.set(key, new Map());
      this.mods.get(key)!.set(idxOf(x - cx * CS, y, z - cz * CS), id);
    }
    // Chunks pick the changes up the next time they are generated.
    this.data.clear();
  }

  loadMods(json: string): void {
    try {
      const o = JSON.parse(json);
      this.mods.clear();
      for (const k of Object.keys(o.mods ?? {})) {
        this.mods.set(k, new Map(o.mods[k]));
      }
      this.opened = new Set(o.opened ?? []);
      // regenerate any loaded chunk data with mods applied
      for (const key of Array.from(this.data.keys())) this.data.delete(key);
    } catch {
      /* corrupt save — start clean */
    }
  }

  disposeAll(): void {
    this.meshes.forEach((m) => this.disposeMeshes(m));
    this.meshes.clear();
    this.data.clear();
    this.material.map?.dispose();
    this.material.dispose();
    this.cutoutMaterial.dispose();
    this.waterMaterial.dispose();
  }
}
