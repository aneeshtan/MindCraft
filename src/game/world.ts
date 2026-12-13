import * as THREE from "three";
import { B, SOLID, UNBREAKABLE, CROSS, DECOR } from "./blocks";
import { fbm, fbm3, hash2, valueNoise, rand01 } from "./noise";
import { createAtlasTexture, atlasUV, tileOfFace } from "./textures";
import { isDark } from "./theme";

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

// ---------- meshing tables ----------
// Faces: 0 -x, 1 +x, 2 -y, 3 +y, 4 -z, 5 +z. Four corners each: position (x,y,z) and uv.
const FACE_DIR = [-1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1];
// prettier-ignore
const FACE_POS = [
  0,1,0, 0,0,0, 0,1,1, 0,0,1,
  1,1,1, 1,0,1, 1,1,0, 1,0,0,
  1,0,1, 0,0,1, 1,0,0, 0,0,0,
  0,1,1, 1,1,1, 0,1,0, 1,1,0,
  1,0,0, 0,0,0, 1,1,0, 0,1,0,
  0,0,1, 1,0,1, 0,1,1, 1,1,1,
];
// prettier-ignore
const FACE_UV = [
  0,1, 0,0, 1,1, 1,0,
  0,1, 0,0, 1,1, 1,0,
  1,0, 0,0, 1,1, 0,1,
  1,1, 0,1, 1,0, 0,0,
  0,0, 1,0, 0,1, 1,1,
  0,0, 1,0, 0,1, 1,1,
];
// Soft, tinted face shading baked into vertex colours: faces turned away from
// the sky lean pink-lavender instead of grey, so shade never looks dirty.
// prettier-ignore
const FACE_SHADE = [
  0.94, 0.87, 0.94,
  0.96, 0.90, 0.95,
  0.82, 0.72, 0.88,
  1.00, 1.00, 1.00,
  0.90, 0.82, 0.92,
  0.92, 0.85, 0.93,
];
// Ambient occlusion per vertex, 0 (deep corner) .. 3 (open) — tinted the same way.
// prettier-ignore
const AO_TINT = [
  0.74, 0.62, 0.80,
  0.85, 0.77, 0.88,
  0.94, 0.90, 0.95,
  1.00, 1.00, 1.00,
];

// Dark Blocks: plain grey shading with more bite — no colour cast at all.
// prettier-ignore
const FACE_SHADE_DARK = [
  0.80, 0.80, 0.80,
  0.80, 0.80, 0.80,
  0.58, 0.58, 0.58,
  1.00, 1.00, 1.00,
  0.90, 0.90, 0.90,
  0.90, 0.90, 0.90,
];
// prettier-ignore
const AO_TINT_DARK = [
  0.52, 0.52, 0.52,
  0.70, 0.70, 0.70,
  0.86, 0.86, 0.86,
  1.00, 1.00, 1.00,
];
/** The shading tables in use; picked from the theme when a World is built. */
let faceShade = FACE_SHADE;
let aoTint = AO_TINT;
/** strength of the slow warm/cool colour drift across the land (candy only) */
let warmDrift = 0.055;

// The chunk being meshed is copied, with a one-block border from its eight
// neighbours, into this scratch volume so every lookup is plain index math.
const PW = CS + 2;
const PSLAB = PW * PW;
const pad = new Uint8Array(PSLAB * (H + 2));
const padIdx = (lx: number, y: number, lz: number) => (y + 1) * PSLAB + (lz + 1) * PW + lx + 1;
const AXIS_STRIDE = [1, PSLAB, PW];
const FACE_OFF = new Int32Array(6);
/** per face, per corner: pad offsets of the two edge neighbours and the diagonal one */
const AO_OFF = new Int32Array(6 * 4 * 3);
for (let f = 0; f < 6; f++) {
  const n = [FACE_DIR[f * 3], FACE_DIR[f * 3 + 1], FACE_DIR[f * 3 + 2]];
  const nOff = n[0] * AXIS_STRIDE[0] + n[1] * AXIS_STRIDE[1] + n[2] * AXIS_STRIDE[2];
  FACE_OFF[f] = nOff;
  const tang = [0, 1, 2].filter((a) => n[a] === 0);
  for (let c = 0; c < 4; c++) {
    const d1 = (FACE_POS[(f * 4 + c) * 3 + tang[0]] ? 1 : -1) * AXIS_STRIDE[tang[0]];
    const d2 = (FACE_POS[(f * 4 + c) * 3 + tang[1]] ? 1 : -1) * AXIS_STRIDE[tang[1]];
    AO_OFF[(f * 4 + c) * 3] = nOff + d1;
    AO_OFF[(f * 4 + c) * 3 + 1] = nOff + d2;
    AO_OFF[(f * 4 + c) * 3 + 2] = nOff + d1 + d2;
  }
}

// What a block is to the mesher: 0 air, 1 opaque cube, 2 glass, 3 water, 4 crossed quads.
const KIND = new Uint8Array(256);
for (let id = 1; id < 256; id++) {
  if (id === B.WATER) KIND[id] = 3;
  else if (id === B.GLASS) KIND[id] = 2;
  else if (CROSS.has(id)) KIND[id] = 4;
  else if (SOLID[id]) KIND[id] = 1;
}
/** 1 for blocks that hide the faces behind them and cast ambient occlusion */
const OPAQUE = new Uint8Array(256);
for (let id = 0; id < 256; id++) OPAQUE[id] = KIND[id] === 1 ? 1 : 0;

/** Growable vertex buffers reused by every chunk build — no per-face allocations. */
class GeoBuf {
  pos = new Float32Array(3 * 4096);
  col = new Float32Array(3 * 4096);
  uv = new Float32Array(2 * 4096);
  norm = new Int8Array(3 * 4096);
  idx = new Uint32Array(6 * 1024);
  nv = 0;
  ni = 0;
  reset(): void {
    this.nv = 0;
    this.ni = 0;
  }
  /** make room for one more quad */
  quad(): void {
    if ((this.nv + 4) * 3 > this.pos.length) {
      const grow = <T extends Float32Array | Int8Array>(a: T): T => {
        const b = new (a.constructor as { new (n: number): T })(a.length * 2);
        b.set(a);
        return b;
      };
      this.pos = grow(this.pos);
      this.col = grow(this.col);
      this.uv = grow(this.uv);
      this.norm = grow(this.norm);
    }
    if (this.ni + 6 > this.idx.length) {
      const b = new Uint32Array(this.idx.length * 2);
      b.set(this.idx);
      this.idx = b;
    }
  }
}
const GEO = { opaque: new GeoBuf(), cutout: new GeoBuf(), water: new GeoBuf() };
const vertWarm = new Float32Array((CS + 1) * (CS + 1));
const aoTmp = new Uint8Array(4);

/** uTime wraps here; every wave speed below is a multiple of 0.1 so the wrap is seamless */
const TIME_WRAP = Math.PI * 80;

/**
 * How strongly the scene's sun and sky lights show on blocks (it scales
 * `material.color`). Together with WORLD_GLOW it is balanced so that, under
 * lights adding up to about 3.8 at noon (hemisphere ~2.25 + sun ~1.55, see sky.ts), a sunlit
 * top face comes out as painted (~1.0) and a face in shade stays around 0.65.
 * If the scene lights get much brighter, lower this.
 */
export const WORLD_LIGHT_GAIN = 0.58;
/**
 * A floor of soft light every block gives off by itself (as a share of its own
 * colour), so faces turned away from the sun stay airy and nights stay cosy
 * instead of going grey or black. Tint it with `world.setGlow()`.
 */
export const WORLD_GLOW = 0.52;
/**
 * The same two knobs for the Dark Blocks theme. There the sky gives natural
 * light (about 3.2 in total at noon, 0.5-0.8 on a blue night), blocks barely
 * glow by themselves, and so a sunlit top face comes out as painted (~1.0)
 * while night sinks to roughly a quarter of that: dark, but you can still see
 * where you are going. Fine-tune at run time with `world.setGlow()` and
 * `world.setLightGain()`.
 */
export const WORLD_LIGHT_GAIN_DARK = 0.9;
export const WORLD_GLOW_DARK = 0.1;
/** the light gain / self-glow of the theme in use right now */
export const worldLightGain = (): number => (isDark() ? WORLD_LIGHT_GAIN_DARK : WORLD_LIGHT_GAIN);
export const worldGlow = (): number => (isDark() ? WORLD_GLOW_DARK : WORLD_GLOW);

/** flower colours, ordered so neighbouring drifts differ */
const FLOWERS = [B.FLOWER_P, B.FLOWER_Y, B.FLOWER_B, B.FLOWER_R, B.FLOWER_V, B.FLOWER_P, B.FLOWER_Y];
/** which cotton-candy colours grow where */
const TREE_FLUFF: Record<Biome, number[]> = {
  plains: [B.LEAVES, B.LEAVES_PINK, B.LEAVES, B.LEAVES_LAV, B.LEAVES_BLUE],
  forest: [B.LEAVES_PINK, B.LEAVES_BLUE, B.LEAVES_LAV, B.LEAVES, B.LEAVES_PINK, B.LEAVES_LAV],
  snow: [B.LEAVES_BLUE, B.LEAVES_PINK, B.LEAVES_BLUE, B.LEAVES_LAV],
  desert: [B.LEAVES],
};

const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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

  private timeU = { value: 0 };
  private manualTime = false;
  private autoTime = (): void => {
    if (!this.manualTime) this.timeU.value = (performance.now() / 1000) % TIME_WRAP;
  };

  constructor(seed: number) {
    this.seed = seed;
    const dark = isDark();
    faceShade = dark ? FACE_SHADE_DARK : FACE_SHADE;
    aoTint = dark ? AO_TINT_DARK : AO_TINT;
    warmDrift = dark ? 0 : 0.055;
    const atlas = createAtlasTexture();
    const timeU = this.timeU;
    this.material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    this.cutoutMaterial = new THREE.MeshLambertMaterial({
      map: atlas, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide,
    });
    this.waterMaterial = new THREE.MeshLambertMaterial({
      map: atlas, vertexColors: true, transparent: true, opacity: dark ? 0.8 : 0.74, depthWrite: false,
    });
    for (const m of [this.material, this.cutoutMaterial, this.waterMaterial]) {
      m.color.setScalar(worldLightGain());
      m.emissive.setScalar(worldGlow());
    }
    // The glow is a share of each block's own painted colour (texture x AO x
    // face tint) rather than a flat colour, so shade keeps its soft shape.
    // It follows the sky light the scene provides: dimmer (never off) at
    // night, and leaning toward the sky's colour.
    // Dark Blocks keeps it plain: a small, untinted share that does not follow
    // the sky, so the night is as dark as the sky lights say it is.
    const glow = (shader: { fragmentShader: string }) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        dark ? "totalEmissiveRadiance *= diffuseColor.rgb;" : `{
          vec3 wcSky = vec3(1.0);
          #if NUM_HEMI_LIGHTS > 0
            wcSky = hemisphereLights[0].skyColor;
          #endif
          float wcMax = max(max(wcSky.r, wcSky.g), max(wcSky.b, 0.001));
          vec3 wcTint = mix(vec3(1.0), wcSky / wcMax, 0.25);
          totalEmissiveRadiance *= diffuseColor.rgb * wcTint * (0.4 + 0.6 * min(wcMax, 1.0));
        }`
      );
    };
    this.material.onBeforeCompile = glow;

    // Plants (the only cut-out quads whose normal points straight up and whose
    // top sits inside a block) sway gently, and are lit the same from both sides.
    this.cutoutMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeU;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying float vWcUp;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vWcUp = step(0.9, normal.y);
          float wcSway = vWcUp * step(0.5, fract(position.y));
          transformed.x += wcSway * sin(uTime * 1.6 + position.x * 0.9 + position.z * 0.7) * 0.045;
          transformed.z += wcSway * cos(uTime * 1.3 + position.x * 0.6 - position.z * 0.8) * 0.035;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vWcUp;")
        .replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\nif (vWcUp > 0.5 && !gl_FrontFacing) normal = -normal;"
        );
      glow(shader);
    };

    // Water: the surface bobs a little and soft glints of light drift across it.
    this.waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeU;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec3 vWc;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float wcTop = step(0.5, fract(position.y));
          transformed.y += wcTop * (sin(position.x * 1.7 + uTime * 1.5) + cos(position.z * 1.3 + uTime * 1.2)) * 0.028;
          vWc = vec3(position.xz, normal.y);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec3 vWc;")
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          {
            vec2 wp = vWc.xy;
            float w1 = sin(wp.x * 2.9 + uTime * 1.1 + sin(wp.y * 1.9 + uTime * 0.7) * 1.6);
            float w2 = sin(wp.y * 3.3 - uTime * 0.9 + sin(wp.x * 1.7 - uTime * 0.5) * 1.6);
            float glint = smoothstep(0.7, 0.98, w1 * w2) * step(0.5, vWc.z)${dark ? " * 0.3" : ""};
            float swell = 0.5 + 0.5 * sin(wp.x * 0.45 + wp.y * 0.35 + uTime * 0.6);
            diffuseColor.rgb *= 0.95 + 0.1 * swell;
            diffuseColor.rgb += glint * 0.3;
            diffuseColor.a = min(1.0, diffuseColor.a + glint * 0.3);
          }`
        );
      glow(shader);
    };
  }

  /**
   * Optional: tint/dim the blocks' own soft glow (see WORLD_GLOW), e.g. a
   * violet 0.25 at night and a warm 0.34 by day. Components may exceed 1.
   */
  setGlow(r: number, g: number, b: number): void {
    this.material.emissive.setRGB(r, g, b);
    this.cutoutMaterial.emissive.setRGB(r, g, b);
    this.waterMaterial.emissive.setRGB(r, g, b);
  }

  /**
   * Optional: how strongly the scene's lights show on blocks (see
   * WORLD_LIGHT_GAIN); 1 means "exactly as lit".
   */
  setLightGain(v: number): void {
    this.material.color.setScalar(v);
    this.cutoutMaterial.color.setScalar(v);
    this.waterMaterial.color.setScalar(v);
  }

  /**
   * Optional: drive the water shimmer and plant sway from the game clock
   * (seconds). If the engine never calls this they run off the wall clock.
   */
  tick(timeSec: number): void {
    this.manualTime = true;
    this.timeU.value = timeSec % TIME_WRAP;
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
        // little plants: meadows of flowers on the plains, mushrooms in the
        // grove, a few friendly cacti on the dunes, candy canes in the snow
        if (!isVillage && h > SEA) {
          const top = arr[idxOf(lx, h, lz)];
          const r = hash2(wx, wz, this.seed + 77);
          const r2 = hash2(wx, wz, this.seed + 78);
          let deco: number = B.AIR;
          if (top === B.GRASS) {
            // flowers gather in drifts, each drift mostly one colour
            const drift = smooth01(0.42, 0.78, valueNoise(wx * 0.085, wz * 0.085, this.seed + 79));
            const hue = valueNoise(wx * 0.045, wz * 0.045, this.seed + 80);
            const bloom = FLOWERS[Math.floor(hue * 7 + r2 * 2.4) % FLOWERS.length];
            if (biome === "plains") {
              const dens = 0.025 + 0.2 * drift;
              if (r < dens) deco = bloom;
              else if (r < dens + 0.09) deco = B.TUFT;
              else if (r > 0.995) deco = B.LOLLIPOP;
              else if (r > 0.991) deco = B.MUSHROOM;
            } else if (biome === "forest") {
              if (r < 0.02 + 0.05 * drift) deco = bloom;
              else if (r < 0.11) deco = B.TUFT;
              else if (r > 0.972) deco = B.MUSHROOM;
              else if (r > 0.964) deco = B.LOLLIPOP;
            }
          } else if (top === B.SAND && biome === "desert" && !beach) {
            if (r < 0.014) deco = B.CACTUS;
            else if (r > 0.996) deco = r2 < 0.5 ? B.FLOWER_P : B.FLOWER_Y;
          } else if (top === B.SNOW) {
            if (r < 0.012) deco = B.CANDY_CANE;
            else if (r < 0.034) deco = r2 < 0.6 ? B.FLOWER_B : B.FLOWER_P;
          }
          if (deco !== B.AIR) arr[idxOf(lx, h + 1, lz)] = deco;
        }
      }
    }

    // trees: a candy trunk under a cloud of cotton-candy puffs. Kept away from
    // chunk edges (and every puff is clipped to the chunk) so they fit inside.
    if (!isVillage && biomeC !== "desert") {
      const tries = biomeC === "forest" ? 8 : 3;
      const fluffs = TREE_FLUFF[biomeC];
      for (let i = 0; i < tries; i++) {
        const lx = 3 + Math.floor(hash2(cx * 13 + i, cz * 7, this.seed + 500) * 10);
        const lz = 3 + Math.floor(hash2(cx * 11, cz * 17 + i, this.seed + 501) * 10);
        const wx = cx * CS + lx;
        const wz = cz * CS + lz;
        const h = heights[lz * CS + lx];
        if (h <= SEA) continue;
        const ground = arr[idxOf(lx, h, lz)];
        if (ground !== B.GRASS && ground !== B.SNOW) continue;
        const r1 = hash2(wx, wz, this.seed + 502);
        const r2 = hash2(wx, wz, this.seed + 503);
        const r3 = hash2(wx, wz, this.seed + 504);
        const th = 5 + Math.floor(r1 * 3);
        const leaf = fluffs[Math.floor(r2 * fluffs.length) % fluffs.length];
        const trunk = r3 < (biomeC === "snow" ? 0.55 : 0.3) ? B.LOG_CANDY : B.LOG;
        for (let y = h + 1; y <= h + th; y++) arr[idxOf(lx, y, lz)] = trunk;

        // the canopy: one big squashed ball plus a few smaller puffs around and on top
        const R = 2.25 + r3 * 0.75;
        const reach = Math.min(lx, CS - 1 - lx, lz, CS - 1 - lz) + 0.45;
        const balls: number[] = [0, 0.9, 0, R, 0.85];
        const nPuffs = 2 + Math.floor(r2 * 2.99);
        for (let k = 0; k < nPuffs; k++) {
          const ang = (r1 * 7 + k / nPuffs) * Math.PI * 2;
          const d = R * 0.62;
          const pr = Math.min(R * 0.68, Math.max(1.2, reach - d));
          balls.push(Math.cos(ang) * d, hash2(wx + k, wz - k, this.seed + 505) * 1.8, Math.sin(ang) * d, pr, 0.9);
        }
        balls.push((r2 - 0.5) * 1.2, 0.9 + R * 0.62, (r1 - 0.5) * 1.2, R * 0.66, 0.9);
        const span = Math.ceil(R) + 2;
        for (let dy = -span; dy <= span + 2; dy++) {
          const yy = h + th + dy;
          if (yy <= h + 2 || yy >= H) continue;
          for (let dz = -span; dz <= span; dz++) {
            const nz = lz + dz;
            if (nz < 0 || nz >= CS) continue;
            for (let dx = -span; dx <= span; dx++) {
              const nx = lx + dx;
              if (nx < 0 || nx >= CS) continue;
              let inside = false;
              for (let b = 0; b < balls.length && !inside; b += 5) {
                const ex = dx - balls[b];
                const ey = (dy - balls[b + 1]) / balls[b + 4];
                const ez = dz - balls[b + 2];
                inside = ex * ex + ey * ey + ez * ez <= balls[b + 3] * balls[b + 3];
              }
              if (!inside) continue;
              const at = idxOf(nx, yy, nz);
              if (arr[at] === B.AIR || DECOR.has(arr[at])) arr[at] = leaf;
            }
          }
        }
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
  /** copy this chunk plus a one-block rim of its eight neighbours into `pad` */
  private fillPad(cx: number, cz: number): void {
    pad.fill(B.BEDROCK, 0, PSLAB); // below the world
    pad.fill(B.AIR, PSLAB * (H + 1)); // above it
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const arr = this.getChunk(cx + dx, cz + dz);
        const x0 = dx < 0 ? CS - 1 : 0;
        const x1 = dx > 0 ? 0 : CS - 1;
        const z0 = dz < 0 ? CS - 1 : 0;
        const z1 = dz > 0 ? 0 : CS - 1;
        for (let y = 0; y < H; y++)
          for (let lz = z0; lz <= z1; lz++) {
            const src = idxOf(x0, y, lz);
            const dst = padIdx(x0 + dx * CS, y, lz + dz * CS);
            if (dx === 0) pad.set(arr.subarray(src, src + CS), dst);
            else pad[dst] = arr[src];
          }
      }
  }

  private buildChunk(cx: number, cz: number): ChunkMeshes {
    this.fillPad(cx, cz);
    const ox = cx * CS;
    const oz = cz * CS;
    GEO.opaque.reset();
    GEO.cutout.reset();
    GEO.water.reset();

    // a slow warm/cool drift across the land, sampled per vertex so it is seamless
    for (let vz = 0; vz <= CS; vz++)
      for (let vx = 0; vx <= CS; vx++) {
        const x = ox + vx;
        const z = oz + vz;
        vertWarm[vz * (CS + 1) + vx] = Math.sin(x * 0.11 + z * 0.07) * Math.sin(z * 0.13 - x * 0.05) * warmDrift;
      }

    /** one cube face; ao = false for faces that should stay evenly lit */
    const face = (buf: GeoBuf, lx: number, y: number, lz: number, f: number, tile: number, gain: number, ao: boolean, pi: number, yTop: number) => {
      buf.quad();
      const uvr = atlasUV(tile);
      const u0 = uvr[0];
      const v0 = uvr[1];
      const du = uvr[2] - u0;
      const dv = uvr[3] - v0;
      const { pos, col, uv, norm, idx } = buf;
      const base = buf.nv;
      const sr = faceShade[f * 3] * gain;
      const sg = faceShade[f * 3 + 1] * gain;
      const sb = faceShade[f * 3 + 2] * gain;
      for (let c = 0; c < 4; c++) {
        const k = (f * 4 + c) * 3;
        const px = FACE_POS[k];
        const py = FACE_POS[k + 1];
        const pz = FACE_POS[k + 2];
        let a = 3;
        if (ao) {
          const s1 = OPAQUE[pad[pi + AO_OFF[k]]];
          const s2 = OPAQUE[pad[pi + AO_OFF[k + 1]]];
          a = s1 && s2 ? 0 : 3 - s1 - s2 - OPAQUE[pad[pi + AO_OFF[k + 2]]];
        }
        aoTmp[c] = a;
        const w = vertWarm[(lz + pz) * (CS + 1) + lx + px];
        const v3 = (base + c) * 3;
        pos[v3] = ox + lx + px;
        pos[v3 + 1] = y + py * yTop;
        pos[v3 + 2] = oz + lz + pz;
        norm[v3] = FACE_DIR[f * 3] * 127;
        norm[v3 + 1] = FACE_DIR[f * 3 + 1] * 127;
        norm[v3 + 2] = FACE_DIR[f * 3 + 2] * 127;
        col[v3] = sr * aoTint[a * 3] * (1 + w);
        col[v3 + 1] = sg * aoTint[a * 3 + 1];
        col[v3 + 2] = sb * aoTint[a * 3 + 2] * (1 - w);
        const v2 = (base + c) * 2;
        uv[v2] = u0 + FACE_UV[(f * 4 + c) * 2] * du;
        uv[v2 + 1] = v0 + FACE_UV[(f * 4 + c) * 2 + 1] * dv;
      }
      // split the quad along the diagonal that keeps the AO gradient smooth
      const n = buf.ni;
      if (aoTmp[0] + aoTmp[3] > aoTmp[1] + aoTmp[2]) {
        idx[n] = base; idx[n + 1] = base + 1; idx[n + 2] = base + 3;
        idx[n + 3] = base; idx[n + 4] = base + 3; idx[n + 5] = base + 2;
      } else {
        idx[n] = base; idx[n + 1] = base + 1; idx[n + 2] = base + 2;
        idx[n + 3] = base + 2; idx[n + 4] = base + 1; idx[n + 5] = base + 3;
      }
      buf.nv += 4;
      buf.ni += 6;
    };

    /** two crossed upright quads: flowers, wheat, ladders */
    const cross = (id: number, lx: number, y: number, lz: number, h1: number) => {
      const buf = GEO.cutout;
      const uvr = atlasUV(tileOfFace(id, 0));
      const plant = id !== B.LADDER;
      let cxw = ox + lx + 0.5;
      let czw = oz + lz + 0.5;
      let half = 0.35;
      let top = 0.9;
      if (DECOR.has(id)) {
        // every little plant stands a bit differently
        const h2 = (h1 * 7.13) % 1;
        const h3 = (h1 * 13.7) % 1;
        cxw += (h2 - 0.5) * 0.3;
        czw += (h3 - 0.5) * 0.3;
        const sc = 0.88 + h1 * 0.3;
        half = 0.4 * sc;
        top = 0.05 + 0.82 * sc;
      }
      const g = 1.02 + h1 * 0.06;
      for (let q = 0; q < 2; q++) {
        buf.quad();
        const { pos, col, uv, norm, idx } = buf;
        const base = buf.nv;
        const sx = q === 0 ? half : -half;
        for (let c = 0; c < 4; c++) {
          const right = c === 0 || c === 2 ? 1 : -1;
          const up = c < 2;
          const v3 = (base + c) * 3;
          pos[v3] = cxw + sx * right;
          pos[v3 + 1] = y + (up ? top : 0.05);
          pos[v3 + 2] = czw + half * right;
          if (plant) {
            norm[v3] = 0; norm[v3 + 1] = 127; norm[v3 + 2] = 0;
          } else {
            norm[v3] = q === 0 ? 73 : -73; norm[v3 + 1] = 73; norm[v3 + 2] = 73;
          }
          col[v3] = g; col[v3 + 1] = g; col[v3 + 2] = g;
          const v2 = (base + c) * 2;
          uv[v2] = right > 0 ? uvr[2] : uvr[0];
          uv[v2 + 1] = up ? uvr[3] : uvr[1];
        }
        const n = buf.ni;
        idx[n] = base; idx[n + 1] = base + 1; idx[n + 2] = base + 2;
        idx[n + 3] = base + 2; idx[n + 4] = base + 1; idx[n + 5] = base + 3;
        buf.nv += 4;
        buf.ni += 6;
      }
    };

    for (let y = 0; y < H; y++) {
      for (let lz = 0; lz < CS; lz++) {
        let pi = padIdx(0, y, lz);
        for (let lx = 0; lx < CS; lx++, pi++) {
          const id = pad[pi];
          if (id === B.AIR) continue;
          const kind = KIND[id];
          // cheap per-block hash for a whisper of variation
          let hsh = Math.imul(ox + lx, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(oz + lz, 83492791);
          hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177);
          const h1 = ((hsh ^ (hsh >>> 16)) >>> 0) / 4294967296;

          if (kind === 4) {
            cross(id, lx, y, lz, h1);
          } else if (kind === 3) {
            const above = pad[pi + PSLAB];
            const surface = above !== B.WATER;
            const yTop = surface ? 0.88 : 1;
            if (surface && !OPAQUE[above]) face(GEO.water, lx, y, lz, 3, tileOfFace(id, 3), 1.04, false, pi, yTop);
            for (let f = 0; f < 6; f++) {
              if (f === 2 || f === 3) continue;
              const nid = pad[pi + FACE_OFF[f]];
              if (nid !== B.WATER && !OPAQUE[nid]) face(GEO.water, lx, y, lz, f, tileOfFace(id, f), 0.98, false, pi, yTop);
            }
          } else if (kind === 2) {
            for (let f = 0; f < 6; f++) {
              const nid = pad[pi + FACE_OFF[f]];
              if (nid === id || OPAQUE[nid]) continue;
              face(GEO.cutout, lx, y, lz, f, tileOfFace(id, f), 1.05, false, pi, 1);
            }
          } else if (kind === 1) {
            const lamp = id === B.LAMP;
            const gain = lamp ? 1.32 : 0.975 + h1 * 0.05;
            for (let f = 0; f < 6; f++) {
              if (OPAQUE[pad[pi + FACE_OFF[f]]]) continue;
              face(GEO.opaque, lx, y, lz, f, tileOfFace(id, f), gain, !lamp, pi, 1);
            }
          }
        }
      }
    }

    const make = (buf: GeoBuf, mat: THREE.Material, animated: boolean): THREE.Mesh | null => {
      if (buf.ni === 0) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(buf.pos.slice(0, buf.nv * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(buf.norm.slice(0, buf.nv * 3), 3, true));
      g.setAttribute("color", new THREE.BufferAttribute(buf.col.slice(0, buf.nv * 3), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(buf.uv.slice(0, buf.nv * 2), 2));
      const used = buf.idx.subarray(0, buf.ni);
      g.setIndex(new THREE.BufferAttribute(buf.nv < 65536 ? new Uint16Array(used) : used.slice(), 1));
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      if (animated) m.onBeforeRender = this.autoTime;
      return m;
    };

    return {
      opaque: make(GEO.opaque, this.material, false)!,
      cutout: make(GEO.cutout, this.cutoutMaterial, true),
      water: make(GEO.water, this.waterMaterial, true),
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
