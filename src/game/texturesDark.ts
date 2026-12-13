import { TILE } from "./blocks";

// ---------- "Dark Blocks" tiles: crisp 16x16 pixel art (all original) ----------
// The game's own first look, polished: natural colours, hard pixels, no
// gradients. Every tile is painted straight into a 16x16 RGBA grid; textures.ts
// scales it up by a whole number so the atlas, the icons and the particle
// sampler can treat both themes alike.

export const DARK_PX = 16;
const N = DARK_PX;

type Rnd = () => number;
type RGBA = readonly [number, number, number, number];

const colCache = new Map<string, RGBA>();
function col(h: string): RGBA {
  let c = colCache.get(h);
  if (!c) {
    const n = parseInt(h.slice(1, 7), 16);
    const a = h.length >= 9 ? parseInt(h.slice(7, 9), 16) : 255;
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
    colCache.set(h, c);
  }
  return c;
}

/** a 16x16 pixel grid; row 0 is the top. Starts fully see-through. */
export class Pix {
  readonly d = new Uint8ClampedArray(N * N * 4);

  /** set one pixel; coordinates wrap around the tile */
  px(x: number, y: number, c: string): this {
    const xx = ((x % N) + N) % N;
    const yy = ((y % N) + N) % N;
    const i = (yy * N + xx) * 4;
    const k = col(c);
    this.d[i] = k[0];
    this.d[i + 1] = k[1];
    this.d[i + 2] = k[2];
    this.d[i + 3] = k[3];
    return this;
  }

  rect(x: number, y: number, w: number, h: number, c: string): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }

  fill(c: string): this {
    return this.rect(0, 0, N, N, c);
  }

  /** every pixel picks a colour from a weighted palette: [colour, weight][] */
  mottle(rnd: Rnd, pal: (readonly [string, number])[], x0 = 0, y0 = 0, w = N, h = N): this {
    let total = 0;
    for (const p of pal) total += p[1];
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        let r = rnd() * total;
        let pick = pal[0][0];
        for (const p of pal) {
          r -= p[1];
          if (r < 0) {
            pick = p[0];
            break;
          }
        }
        this.px(x, y, pick);
      }
    return this;
  }

  /** a 1px frame around the tile: light on top/left, dark on bottom/right */
  bevel(light: string, dark: string): this {
    for (let i = 0; i < N; i++) {
      this.px(i, 0, light);
      this.px(0, i, light);
    }
    for (let i = 0; i < N; i++) {
      this.px(i, N - 1, dark);
      this.px(N - 1, i, dark);
    }
    return this;
  }

  /** draw a little picture from 16 rows of 16 characters; '.' and ' ' are see-through */
  art(rows: string[], pal: Record<string, string>): this {
    for (let y = 0; y < rows.length && y < N; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length && x < N; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const c = pal[ch];
        if (c) this.px(x, y, c);
      }
    }
    return this;
  }
}

type Painter = (p: Pix, rnd: Rnd) => void;
interface DarkDef {
  paint: Painter;
  /** the tile repeats seamlessly, so its atlas padding wraps */
  wrap?: boolean;
}

// ---- shared ingredients ----
const DIRT_PAL = [["#866043", 10], ["#74523a", 4], ["#96704f", 4], ["#664631", 1.5]] as const;
const STONE_PAL = [["#8b8b8b", 10], ["#7c7c7c", 4], ["#989898", 4]] as const;
const GRASS_PAL = [["#5fa03c", 10], ["#4f8c31", 4.5], ["#70b449", 4], ["#437a2a", 1.5], ["#82c457", 1.2]] as const;
const SNOW_PAL = [["#f1f6fc", 10], ["#e1eaf4", 3], ["#ffffff", 4]] as const;

function paintDirt(p: Pix, rnd: Rnd): void {
  p.mottle(rnd, [...DIRT_PAL]);
  // a few pebbles: a dark pixel with a pale one beside it
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(rnd() * N);
    const y = Math.floor(rnd() * N);
    p.px(x, y, "#5a3d2a");
    if (rnd() > 0.4) p.px(x + 1, y, "#a88462");
  }
}

function paintStone(p: Pix, rnd: Rnd): void {
  p.mottle(rnd, [...STONE_PAL]);
  // short cracks: a dark stroke with a lighter lip under it
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(rnd() * N);
    const y = Math.floor(rnd() * N);
    const len = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < len; k++) {
      p.px(x + k, y, "#696969");
      p.px(x + k, y + 1, "#a3a3a3");
    }
    if (rnd() > 0.5) p.px(x + len, y + 1, "#696969");
  }
}

/** dirt with a ragged cap of grass or snow hanging over its top edge */
function capped(pal: readonly (readonly [string, number])[], top: string, lip: string, minH: number, maxH: number): Painter {
  return (p, rnd) => {
    paintDirt(p, rnd);
    let h = minH + 1;
    const first = h;
    for (let x = 0; x < N; x++) {
      // wander up and down, and come back to where we started so the tile wraps
      if (x >= N - 2) h += Math.sign(first - h);
      else h += rnd() < 0.34 ? -1 : rnd() < 0.5 ? 1 : 0;
      h = Math.max(minH, Math.min(maxH, h));
      p.mottle(rnd, [...pal], x, 0, 1, h);
      p.px(x, 0, top);
      p.px(x, h - 1, lip);
      p.px(x, h, "#5e4130");
    }
  };
}

function ore(nugget: string, shine: string, deep: string): Painter {
  return (p, rnd) => {
    paintStone(p, rnd);
    const spots: [number, number][] = [[2, 2], [9, 1], [5, 6], [11, 7], [2, 10], [8, 11], [12, 12]];
    for (const [sx, sy] of spots) {
      const x = sx + Math.floor(rnd() * 2);
      const y = sy + Math.floor(rnd() * 2);
      const big = rnd() > 0.35;
      // shadow first, then the nugget, then its glint
      p.px(x + 1, y + 2, "#5f5f5f");
      p.px(x + 2, y + 1, "#5f5f5f");
      if (big) p.px(x + 2, y + 2, "#5f5f5f");
      p.px(x, y, nugget).px(x + 1, y, nugget).px(x, y + 1, nugget).px(x + 1, y + 1, deep);
      if (big) p.px(x + 2, y, deep).px(x - 1, y + 1, nugget);
      p.px(x, y, shine);
    }
  };
}

function leaves(base: string, dark: string, light: string, deep: string): Painter {
  return (p, rnd) => {
    p.mottle(rnd, [[base, 10], [dark, 6], [light, 3]]);
    // deep gaps between the leaves, each with a sunlit leaf above it
    for (let i = 0; i < 11; i++) {
      const x = Math.floor(rnd() * N);
      const y = Math.floor(rnd() * N);
      p.px(x, y, deep).px(x + 1, y, deep);
      if (rnd() > 0.5) p.px(x, y + 1, deep);
      p.px(x, y - 1, light);
      if (rnd() > 0.5) p.px(x + 1, y - 1, light);
    }
  };
}

function logSide(shades: string[], groove: string, knot: string | null): Painter {
  return (p, rnd) => {
    for (let x = 0; x < N; x++) {
      const s = shades[Math.floor(rnd() * shades.length)];
      for (let y = 0; y < N; y++) p.px(x, y, s);
    }
    // bark grooves run with the grain
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(rnd() * N);
      const y = Math.floor(rnd() * N);
      const len = 3 + Math.floor(rnd() * 5);
      for (let k = 0; k < len; k++) p.px(x, y + k, groove);
    }
    if (knot) {
      p.px(5, 6, knot).px(6, 6, knot).px(5, 7, knot);
      p.px(12, 12, knot).px(12, 13, knot);
    }
  };
}

function logTop(bark: string, barkDark: string, ringA: string, ringB: string, heart: string): Painter {
  return (p, rnd) => {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const d = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
        if (d >= 7) p.px(x, y, rnd() > 0.7 ? barkDark : bark);
        else if (d === 0) p.px(x, y, heart);
        else p.px(x, y, d % 2 === 0 ? ringA : rnd() > 0.85 ? ringA : ringB);
      }
  };
}

/** a solid block of treasure: mottled metal or gem inside a bevelled frame */
function treasure(base: string, dark: string, light: string, rim: string, shine: string): Painter {
  return (p, rnd) => {
    p.mottle(rnd, [[base, 10], [dark, 3], [light, 4]]);
    p.bevel(light, rim);
    for (let i = 1; i < N - 1; i++) {
      p.px(i, 1, shine);
      p.px(1, i, shine);
      p.px(i, N - 2, dark);
      p.px(N - 2, i, dark);
    }
    // a glint and a sparkle
    p.px(4, 4, shine).px(5, 4, shine).px(4, 5, shine).px(6, 3, shine).px(3, 6, shine);
    p.px(11, 10, shine).px(10, 11, shine);
  };
}

const STEM = { s: "#3e7a1f", S: "#4c9128", l: "#3e7a1f" };

function flowerArt(rows: string[], petal: string, petalLight: string, petalDark: string, center: string): Painter {
  return (p) => p.art(rows, { ...STEM, P: petal, p: petalLight, D: petalDark, c: center });
}

const DAISY = [
  "................",
  "......PP........",
  ".....PppP.......",
  "...PP.PP.PP.....",
  "..PppPccPppP....",
  "..PppPccPppD....",
  "...PD.PP.PD.....",
  ".....PppD.......",
  "......PDs.......",
  ".......sS.......",
  ".......sS.......",
  "....ll.sS.......",
  ".....llsS.ll....",
  ".......sSll.....",
  ".......sS.......",
  ".......sS.......",
];
const TULIP = [
  "................",
  "................",
  ".....P..P..P....",
  ".....PpPPpPP....",
  ".....PpPPPPP....",
  ".....PpPPPPD....",
  "......PPPPD.....",
  ".......DD.......",
  ".......sS.......",
  ".......sS.......",
  "...l...sS.......",
  "...ll..sS..l....",
  "....ll.sS.ll....",
  ".....llsSll.....",
  ".......sS.......",
  ".......sS.......",
];
const PUFF = [
  "................",
  "................",
  "......PPPP......",
  ".....PppPPP.....",
  "....PppPcPPD....",
  "....PpPcPcPD....",
  "....PPPPcPDD....",
  ".....PPPPDD.....",
  "......DDDD......",
  ".......sS.......",
  ".......sS.......",
  ".......sS..l....",
  "...ll..sS.ll....",
  "....ll.sSll.....",
  ".....llsS.......",
  ".......sS.......",
];
const SPIKE = [
  "................",
  ".......P........",
  "......PpP.......",
  "......pPD.......",
  ".....PPpPD......",
  "......PpP.......",
  ".....PpPPD......",
  "......PPD.......",
  "......DPs.......",
  ".......sS.......",
  ".......sS.......",
  "....l..sS.......",
  "....ll.sS.ll....",
  ".....llsSll.....",
  ".......sS.......",
  ".......sS.......",
];

function chest(p: Pix, rnd: Rnd, face: "front" | "side" | "top"): void {
  const F = "#4a3018";
  if (face === "top") {
    p.mottle(rnd, [["#a5743c", 10], ["#8f6230", 4], ["#b8834a", 3]]);
    for (let x = 0; x < N; x++) if (x % 4 === 3) for (let y = 1; y < N - 1; y++) p.px(x, y, "#8a5e2e");
  } else {
    p.mottle(rnd, [["#9a6b33", 10], ["#82582a", 4], ["#ad7b40", 3]]);
    for (let y = 0; y < N; y++) if (y % 4 === 2 && y > 6) for (let x = 1; x < N - 1; x++) p.px(x, y, "#7d5428");
    // the lid sits a shade lighter, over a dark seam
    for (let x = 1; x < N - 1; x++) {
      p.px(x, 1, "#bb8a4c");
      p.px(x, 5, F);
      p.px(x, 6, "#6d4a22");
    }
  }
  for (let i = 0; i < N; i++) p.px(i, 0, F).px(i, N - 1, F).px(0, i, F).px(N - 1, i, F);
  // iron corners
  for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) p.px(x, y, "#b9bcc4");
  for (const [x, y] of [[0, 0], [15, 0], [0, 15], [15, 15]]) p.px(x, y, "#6c7078");
  if (face === "front") {
    // a golden latch with a keyhole
    p.rect(6, 4, 4, 5, "#c79a1e");
    p.rect(7, 4, 2, 1, "#ffe27a");
    p.px(6, 4, "#ffe27a").px(6, 5, "#ffd83d").px(7, 5, "#ffd83d").px(8, 5, "#ffd83d");
    p.px(7, 6, "#3a2a08").px(8, 6, "#3a2a08").px(7, 7, "#3a2a08");
    p.px(9, 8, "#8a6508").px(8, 8, "#8a6508").px(9, 7, "#8a6508").px(9, 6, "#8a6508").px(9, 5, "#8a6508");
  } else if (face === "top") {
    // a gold strap across the lid
    p.rect(7, 1, 2, 14, "#c79a1e");
    for (let y = 1; y < 15; y++) p.px(7, y, "#ffd83d");
    p.px(7, 1, "#ffe27a").px(8, 14, "#8a6508");
  }
}

function sprouts(p: Pix, xs: number[], top: number, tipTo: number, tip: string, body: string, shade: string): void {
  xs.forEach((x, i) => {
    const t = top + (i % 2);
    for (let y = t; y < N; y++) {
      p.px(x, y, y < tipTo ? tip : body);
      if (y > t + 1 && y % 3 === i % 3) p.px(x + (i % 2 ? 1 : -1), y, shade);
    }
  });
}

// ---- the tiles ----
export const DARK_TILES: Record<number, DarkDef> = {
  [TILE.GRASS_TOP]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [...GRASS_PAL]);
      // a few upright blades
      for (let i = 0; i < 6; i++) {
        const x = Math.floor(rnd() * N);
        const y = Math.floor(rnd() * N);
        p.px(x, y, "#82c457").px(x, y + 1, "#437a2a");
      }
    },
  },
  [TILE.GRASS_SIDE]: { wrap: true, paint: capped(GRASS_PAL, "#70b449", "#437a2a", 2, 5) },
  [TILE.DIRT]: { wrap: true, paint: paintDirt },
  [TILE.STONE]: { wrap: true, paint: paintStone },
  [TILE.SAND]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [["#dccf9c", 10], ["#cdbf89", 4], ["#e9dfb3", 4]]);
      for (let i = 0; i < 6; i++) p.px(Math.floor(rnd() * N), Math.floor(rnd() * N), "#b8a973");
    },
  },
  [TILE.LOG_SIDE]: { wrap: true, paint: logSide(["#6a4e2a", "#5d4424", "#755832", "#6a4e2a"], "#4a361a", null) },
  [TILE.LOG_TOP]: { paint: logTop("#6a4e2a", "#4a361a", "#b8975a", "#9c7c44", "#7a5c32") },
  [TILE.LEAVES]: { wrap: true, paint: leaves("#3c7a22", "#2f6519", "#4f962e", "#1f4a10") },
  // the candy trees become natural ones here: autumn, spruce and golden birch.
  // (Their colour names never reach the child: breaking them drops plain Leaves.)
  [TILE.LEAVES_PINK]: { wrap: true, paint: leaves("#c8662a", "#a84e1e", "#e08a3c", "#7a3414") },
  [TILE.LEAVES_BLUE]: { wrap: true, paint: leaves("#2c5a3a", "#22492e", "#3d7149", "#15301d") },
  [TILE.LEAVES_LAV]: { wrap: true, paint: leaves("#c9a73a", "#a8892a", "#e2c65a", "#7a6218") },
  [TILE.WATER]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [["#2a56b4", 10], ["#244da4", 5], ["#3162c2", 4]]);
      // a few short ripples
      for (let i = 0; i < 5; i++) {
        const x = Math.floor(rnd() * N);
        const y = 1 + i * 3 + Math.floor(rnd() * 2);
        const len = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < len; k++) p.px(x + k, y, "#4a7cd6");
        p.px(x + len, y + 1, "#1f4494");
      }
    },
  },
  [TILE.PLANK]: {
    wrap: true,
    paint: (p, rnd) => {
      const joints = [11, 3, 14, 7];
      for (let b = 0; b < 4; b++) {
        const tone = [["#b08a4f", "#a37d45", "#bd975b"], ["#a8834a", "#9a763f", "#b58f55"]][b % 2];
        p.mottle(rnd, [[tone[0], 10], [tone[1], 3], [tone[2], 3]], 0, b * 4, N, 3);
        // long streaks of grain
        for (let i = 0; i < 3; i++) {
          const x = Math.floor(rnd() * N);
          const y = b * 4 + Math.floor(rnd() * 3);
          const len = 3 + Math.floor(rnd() * 4);
          for (let k = 0; k < len; k++) p.px(x + k, y, tone[1]);
        }
        for (let x = 0; x < N; x++) p.px(x, b * 4, tone[2]);
        for (let x = 0; x < N; x++) p.px(x, b * 4 + 3, "#7c5c2e");
        // where two boards meet
        for (let y = 0; y < 3; y++) p.px(joints[b], b * 4 + y, "#7c5c2e");
      }
    },
  },
  [TILE.COBBLE]: {
    wrap: true,
    paint: (p, rnd) => {
      // rounded stones: cells of a wrapping grid of scattered points, with mortar between
      const pts: [number, number, number][] = [];
      for (let gy = 0; gy < 4; gy++)
        for (let gx = 0; gx < 3; gx++) {
          pts.push([
            gx * 5.33 + (gy % 2 ? 2.6 : 0) + rnd() * 2.2,
            gy * 4 + 0.8 + rnd() * 2,
            Math.floor(rnd() * 3),
          ]);
        }
      const wrapD = (d: number) => {
        d = Math.abs(d) % N;
        return d > N / 2 ? N - d : d;
      };
      const shades = [["#8e8e8e", "#a4a4a4", "#787878"], ["#808080", "#979797", "#6c6c6c"], ["#9a9a9a", "#b0b0b0", "#848484"]];
      const cell = new Int8Array(N * N);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          let best = 99, second = 99, bi = 0;
          pts.forEach(([cx, cy], i) => {
            const d = Math.max(wrapD(x + 0.5 - cx) * 0.8, wrapD(y + 0.5 - cy)) + Math.min(wrapD(x + 0.5 - cx), wrapD(y + 0.5 - cy)) * 0.35;
            if (d < best) {
              second = best;
              best = d;
              bi = i;
            } else if (d < second) second = d;
          });
          cell[y * N + x] = second - best < 0.75 ? -1 : bi;
        }
      const at = (x: number, y: number) => cell[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const c = at(x, y);
          if (c < 0) {
            p.px(x, y, rnd() > 0.7 ? "#4f4f4f" : "#5a5a5a");
            continue;
          }
          const s = shades[pts[c][2]];
          // light catches the top-left rim of each stone, shade gathers bottom-right
          const lit = at(x, y - 1) !== c || at(x - 1, y) !== c;
          const dim = at(x, y + 1) !== c || at(x + 1, y) !== c;
          p.px(x, y, lit && !dim ? s[1] : dim && !lit ? s[2] : rnd() > 0.85 ? s[2] : s[0]);
        }
    },
  },
  [TILE.GLASS]: {
    paint: (p) => {
      p.fill("#cfe9f21e");
      for (let i = 0; i < N; i++) {
        p.px(i, 0, "#e4f6fa").px(0, i, "#e4f6fa");
        p.px(i, N - 1, "#a9cdd8").px(N - 1, i, "#a9cdd8");
      }
      // two streaks of shine
      for (let k = 0; k < 4; k++) p.px(3 + k, 6 - k, "#f4fdff");
      for (let k = 0; k < 2; k++) p.px(4 + k, 8 - k, "#f4fdffc8");
      for (let k = 0; k < 3; k++) p.px(10 + k, 12 - k, "#f4fdffc8");
    },
  },
  [TILE.SNOW]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [...SNOW_PAL]);
      for (let i = 0; i < 5; i++) p.px(Math.floor(rnd() * N), Math.floor(rnd() * N), "#cfdcea");
    },
  },
  [TILE.SNOW_SIDE]: { wrap: true, paint: capped(SNOW_PAL, "#ffffff", "#cfdcea", 3, 6) },
  [TILE.BRICK]: {
    wrap: true,
    paint: (p, rnd) => {
      const reds = [["#9c5240", "#b06450", "#7d3f31"], ["#a85a45", "#bb6c56", "#874636"], ["#8f4a3b", "#a35a49", "#733a2e"]];
      p.fill("#b3aca2");
      for (let row = 0; row < 4; row++) {
        const off = row % 2 === 0 ? 0 : 4;
        for (let b = 0; b < 2; b++) {
          const c = reds[Math.floor(rnd() * reds.length)];
          const x0 = b * 8 + off;
          for (let x = 0; x < 7; x++) {
            p.px(x0 + x, row * 4, c[1]);
            p.px(x0 + x, row * 4 + 1, rnd() > 0.8 ? c[2] : c[0]);
            p.px(x0 + x, row * 4 + 2, c[2]);
          }
        }
        for (let x = 0; x < N; x++) if (rnd() > 0.75) p.px(x, row * 4 + 3, "#9f988e");
      }
    },
  },
  [TILE.BEDROCK]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [["#333333", 10], ["#222222", 6], ["#4a4a4a", 4]]);
      for (let i = 0; i < 9; i++) {
        const x = Math.floor(rnd() * N);
        const y = Math.floor(rnd() * N);
        const c = rnd() > 0.5 ? "#171717" : "#5e5e5e";
        p.px(x, y, c).px(x + 1, y, c).px(x, y + 1, c);
        if (rnd() > 0.5) p.px(x + 1, y + 1, c);
      }
    },
  },
  [TILE.COAL]: { paint: ore("#2b2b31", "#4b4b55", "#17171b") },
  [TILE.IRON]: { paint: ore("#cf9f80", "#f0d0b6", "#a87657") },
  [TILE.GOLDORE]: { paint: ore("#eccb3c", "#fff3a4", "#bb9420") },
  [TILE.GEM]: { paint: ore("#d65fd6", "#f8b6f8", "#a23ca6") },
  [TILE.GOLD]: { paint: treasure("#f2c53a", "#d6a424", "#ffe27a", "#a97a16", "#fff4b4") },
  [TILE.CHEST_FRONT]: { paint: (p, rnd) => chest(p, rnd, "front") },
  [TILE.CHEST_SIDE]: { paint: (p, rnd) => chest(p, rnd, "side") },
  [TILE.CHEST_TOP]: { paint: (p, rnd) => chest(p, rnd, "top") },
  [TILE.LAMP]: {
    paint: (p) => {
      const ramp = ["#fffbe0", "#fff3a8", "#ffe98a", "#fbd65a", "#f4c53d", "#e0ae30", "#c9992a"];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const d = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
          p.px(x, y, ramp[Math.min(ramp.length - 1, d)]);
        }
      p.bevel("#8a6a1c", "#6e5214");
      // the star inside the lamp
      p.art(
        [
          "", "", "", "",
          ".......ww.......",
          ".......ww.......",
          "......wwww......",
          "....wwwwwwww....",
          "....wwwwwwww....",
          "......wwww......",
          ".....ww..ww.....",
          ".....w....w.....",
        ],
        { w: "#ffffff" }
      );
    },
  },
  [TILE.CRYSTAL]: {
    wrap: true,
    paint: (p, rnd) => {
      // slanted facets
      const cols = ["#a765dc", "#b97bea", "#9552c8", "#c895f2"];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const a = Math.floor((x + y) / 4) % 4;
          const b = Math.floor((x - y + 32) / 8) % 2;
          p.px(x, y, cols[(a + b * 2) % 4]);
        }
      for (let i = 0; i < 16; i++) p.px(i, (20 - i) % N, "#8444b6");
      for (let i = 0; i < 5; i++) {
        const x = Math.floor(rnd() * N);
        const y = Math.floor(rnd() * N);
        p.px(x, y, "#f6e4ff").px(x + 1, y, "#e3c4fa").px(x, y + 1, "#e3c4fa");
      }
    },
  },
  [TILE.DIAMOND]: { paint: treasure("#56d2d6", "#38b2ba", "#8cf0f0", "#23848e", "#e4ffff") },
  [TILE.FLOWER_R]: { paint: flowerArt(TULIP, "#dc3c3c", "#f47a6c", "#a82626", "#ffd83d") },
  [TILE.FLOWER_Y]: { paint: flowerArt(PUFF, "#ffd83d", "#fff09a", "#d99a1c", "#f0a428") },
  [TILE.FLOWER_P]: { paint: flowerArt(DAISY, "#f07cb4", "#ffc0dc", "#c4508a", "#ffd83d") },
  [TILE.FLOWER_B]: { paint: flowerArt(DAISY, "#4a82e6", "#9cc0ff", "#2f5cb8", "#ffe27a") },
  [TILE.FLOWER_V]: { paint: flowerArt(SPIKE, "#9a5fd6", "#c9a0f2", "#6c3aa6", "#ffd83d") },
  [TILE.LADDER]: {
    paint: (p) => {
      for (let y = 0; y < N; y++) {
        p.px(2, y, "#5d4424").px(3, y, "#86663a").px(4, y, "#6a4e2a");
        p.px(11, y, "#6a4e2a").px(12, y, "#86663a").px(13, y, "#5d4424");
      }
      for (const ry of [1, 5, 9, 13]) {
        for (let x = 2; x <= 13; x++) p.px(x, ry, "#a5844c").px(x, ry + 1, "#6a4e2a");
        p.px(3, ry, "#c2a165").px(12, ry, "#c2a165");
      }
    },
  },
  [TILE.FARMLAND_TOP]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [["#5c4326", 10], ["#4e381f", 4], ["#6b5030", 3]]);
      // ploughed furrows with a damp shine on each ridge
      for (let x = 0; x < N; x += 4)
        for (let y = 0; y < N; y++) {
          p.px(x, y, "#382814");
          p.px(x + 1, y, rnd() > 0.3 ? "#443119" : "#4e381f");
          if (rnd() > 0.6) p.px(x + 2, y, "#7a5d3a");
        }
    },
  },
  [TILE.WHEAT_0]: {
    paint: (p) => {
      for (const x of [3, 7, 11]) {
        p.px(x, 15, "#3e7a1f").px(x, 14, "#4c9128").px(x, 13, "#4c9128").px(x, 12, "#63ad36");
        p.px(x + 1, 12, "#63ad36").px(x - 1, 13, "#63ad36").px(x + 1, 11, "#7cc24a");
      }
    },
  },
  [TILE.WHEAT_1]: { paint: (p) => sprouts(p, [2, 5, 8, 11, 14], 6, 9, "#9ab83f", "#4c9128", "#3e7a1f") },
  [TILE.WHEAT_2]: {
    paint: (p) => {
      sprouts(p, [2, 5, 8, 11, 14], 5, 16, "#b89a30", "#b89a30", "#8f7622");
      // heavy golden ears
      [2, 5, 8, 11, 14].forEach((x, i) => {
        const t = 1 + (i % 2);
        for (let y = t; y < t + 6; y++) {
          p.px(x, y, "#f0cc40");
          p.px(x + (y % 2 ? 1 : -1), y, y % 2 ? "#ffe27a" : "#d2a828");
        }
        p.px(x, t, "#ffe27a");
      });
    },
  },
  [TILE.SEED]: {
    paint: (p) =>
      p.art(
        [
          "", "", "",
          "....sS..........",
          "....SD....sS....",
          "..........SD....",
          ".......sS.......",
          ".......SD.......",
          "...sS.......sS..",
          "...SD.......SD..",
          ".........sS.....",
          ".....sS..SD.....",
          ".....SD.........",
        ],
        { s: "#ecd08c", S: "#c9a35a", D: "#8c6a30" }
      ),
  },
  [TILE.WOOL]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [["#eeeae0", 10], ["#ded9cb", 4], ["#fbf9f2", 5]]);
      // woolly tufts: little arcs of shade
      for (let ty = 0; ty < 4; ty++)
        for (let tx = 0; tx < 4; tx++) {
          const x = tx * 4 + (ty % 2 ? 2 : 0);
          const y = ty * 4 + 2;
          p.px(x, y, "#cbc5b4").px(x + 1, y + 1, "#cbc5b4").px(x + 2, y, "#cbc5b4").px(x + 1, y - 1, "#ffffff");
        }
    },
  },
  [TILE.BREAD]: {
    paint: (p) =>
      p.art(
        [
          "", "", "",
          "....DDDDDDDD....",
          "..DDbbLbbLbbDD..",
          ".DbbLbbLbbLbbbD.",
          ".DbLbbLbbLbbbbD.",
          ".DbbbbbbbbbbbbD.",
          ".DBbbbbbbbbbbBD.",
          ".DBBbbbbbbbbBBD.",
          ".DBBBBBBBBBBBBD.",
          "..DDDDDDDDDDDD..",
        ],
        { D: "#7a5524", b: "#cf9c50", L: "#f0cc88", B: "#a97a38" }
      ),
  },
  [TILE.APPLE]: {
    paint: (p) =>
      p.art(
        [
          "",
          "........T.G.....",
          ".......T.GG.....",
          "....RRRTRRR.....",
          "...RrrRRRRRR....",
          "..RrrRRRRRRRD...",
          "..RrRRRRRRRRD...",
          "..RRRRRRRRRRD...",
          "..RRRRRRRRRRD...",
          "..RRRRRRRRRDD...",
          "...RRRRRRRDD....",
          "...DRRRRRDDD....",
          "....DDD.DDD.....",
        ],
        { R: "#d63b2f", r: "#f58a7c", D: "#a3261e", T: "#5c3d1c", G: "#4c9128" }
      ),
  },
  [TILE.EGG]: {
    paint: (p) =>
      p.art(
        [
          "", "",
          "......EEEE......",
          ".....EwwEEE.....",
          "....EwwEEEEE....",
          "....EwEEEEEE....",
          "...EEEEEEEEEe...",
          "...EEEEEEEEEe...",
          "...EEEEEEEEEe...",
          "...EEEEEEEEee...",
          "...EEEEEEEEee...",
          "....EEEEEEee....",
          "....eEEEEeee....",
          ".....eeeeee.....",
        ],
        { E: "#f3ecd6", w: "#ffffff", e: "#d2c6a4" }
      ),
  },
  [TILE.MILK]: {
    paint: (p) =>
      p.art(
        [
          "",
          "......CCCC......",
          "......CccC......",
          "......gWWg......",
          ".....gWWWWg.....",
          "....gWWWWWWg....",
          "....gWwWWWWg....",
          "....gWwWWWWg....",
          "....gBBBBBBg....",
          "....gBbBBBBg....",
          "....gWwWWWWg....",
          "....gWwWWWWg....",
          "....gWWWWWWg....",
          "....gWWWWWWg....",
          ".....gggggg.....",
        ],
        { C: "#3f6fd1", c: "#6b98e8", g: "#aebcc6", W: "#f4f6f8", w: "#ffffff", B: "#3f6fd1", b: "#6b98e8" }
      ),
  },
  [TILE.WHEAT]: {
    paint: (p) =>
      p.art(
        [
          "",
          "...Y...Y...Y....",
          "..YyY.YyY.YyY...",
          "..DyY.DyY.DyY...",
          "..YyY.YyY.YyY...",
          "..DY..DY...YD...",
          "...s...s...s....",
          "....s..s..s.....",
          "....s..s..s.....",
          ".....s.s.s......",
          ".....RRRRR......",
          ".....s.s.s......",
          "....s..s..s.....",
          "....s..s..s.....",
          "...s...s...s....",
        ],
        { Y: "#f0cc40", y: "#ffe98a", D: "#c9a22c", s: "#b89a30", R: "#b8402e" }
      ),
  },
  [TILE.BED_TOP]: {
    paint: (p, rnd) => {
      // red blanket
      p.mottle(rnd, [["#c8382c", 10], ["#b02c22", 3], ["#d84a3c", 3]]);
      for (let x = 1; x < 15; x++) p.px(x, 6, "#8c2018").px(x, 7, "#e2685a");
      // white pillow at the head
      p.rect(1, 1, 14, 5, "#f4f4f4");
      for (let x = 2; x < 14; x++) p.px(x, 5, "#d5dde2");
      p.px(2, 2, "#ffffff").px(3, 2, "#ffffff").px(13, 1, "#d5dde2").px(1, 1, "#d5dde2");
      // wooden frame
      for (let i = 0; i < N; i++) p.px(i, 0, "#5c3d1c").px(i, 15, "#5c3d1c").px(0, i, "#7a5227").px(15, i, "#5c3d1c");
    },
  },
  [TILE.BED_SIDE]: {
    paint: (p, rnd) => {
      p.mottle(rnd, [["#7a5227", 10], ["#674420", 4], ["#8b6030", 3]]);
      // mattress and blanket on top, legs below
      p.mottle(rnd, [["#c8382c", 10], ["#b02c22", 3], ["#d84a3c", 3]], 0, 0, N, 5);
      for (let x = 0; x < N; x++) p.px(x, 0, "#e2685a").px(x, 5, "#8c2018").px(x, 6, "#f0f0f0").px(x, 7, "#cfd6da").px(x, 8, "#4a3018");
      p.rect(3, 12, 10, 4, "#2a1a0c");
      for (let y = 12; y < N; y++) p.px(2, y, "#4a3018").px(13, y, "#4a3018");
      for (let x = 3; x < 13; x++) p.px(x, 11, "#4a3018");
    },
  },
  // "Candy Wood" in this world is a pale birch
  [TILE.LOG_CANDY_SIDE]: {
    wrap: true,
    paint: (p, rnd) => {
      p.mottle(rnd, [["#dcd8ca", 10], ["#cdc8b8", 4], ["#ebe8dd", 4]]);
      // dark dashes across the bark
      for (let i = 0; i < 8; i++) {
        const x = Math.floor(rnd() * N);
        const y = i * 2 + Math.floor(rnd() * 2);
        const len = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < len; k++) p.px(x + k, y, "#3d3a33");
        if (rnd() > 0.5) p.px(x + 1, y + 1, "#6b665a");
      }
    },
  },
  [TILE.LOG_CANDY_TOP]: { paint: logTop("#dcd8ca", "#8d887a", "#d9c08c", "#c2a56e", "#a88a54") },
  [TILE.MUSHROOM]: {
    paint: (p) =>
      p.art(
        [
          "", "", "",
          ".....RRRRRR.....",
          "....RRwRRRRR....",
          "...RRRRRRwwRR...",
          "...RwRRRRwwRD...",
          "...RRRRwRRRDD...",
          "...DDDDDDDDDD...",
          "......cccC......",
          "......cccC......",
          "......cccC......",
          "......cccC......",
          ".....ccccCC.....",
          ".....ccccCC.....",
        ],
        { R: "#cc3a30", D: "#96241e", w: "#ffffff", c: "#efe6cf", C: "#cbbf9f" }
      ),
  },
  [TILE.LOLLIPOP]: {
    paint: (p) =>
      p.art(
        [
          "",
          ".....RRRRRR.....",
          "....RwwwwwwR....",
          "...RwRRRRRRwR...",
          "...RwRwwwwRwR...",
          "...RwRwRRwRwR...",
          "...RwRwRwwRwR...",
          "...RwRwRRRRwR...",
          "...RwRwwwwwwD...",
          "....RRRRRRDD....",
          ".......sS.......",
          ".......sS.......",
          ".......sS.......",
          ".......sS.......",
          ".......sS.......",
          ".......sS.......",
        ],
        { R: "#e0457a", D: "#a82a58", w: "#fff4f8", s: "#f2f2f2", S: "#bfc4c8" }
      ),
  },
  [TILE.CACTUS]: {
    paint: (p) =>
      p.art(
        [
          "",
          "......GGGG......",
          ".....GgGGGD.....",
          ".....GgGyGD.....",
          ".GG..GgGGGD.....",
          ".GgD.GgGGGD..GG.",
          ".GgD.GyGGGD.GgD.",
          ".GgGGGgGGGD.GgD.",
          ".GGGGGgGGGGGGGD.",
          "..DDDGgGyGGGGD..",
          ".....GgGGGDDD...",
          ".....GgGGGD.....",
          ".....GyGGGD.....",
          ".....GgGGGD.....",
          ".....GgGGGD.....",
          ".....GgGGGD.....",
        ],
        { G: "#3f8f3a", g: "#62b254", D: "#2a6a2c", y: "#e6e2a0" }
      ),
  },
  [TILE.TUFT]: {
    paint: (p) =>
      p.art(
        [
          "", "", "", "",
          "....g.....l.....",
          "....g..g..l.....",
          "..l.gg.g.ll..g..",
          "..l..g.gl.l..g..",
          "..lg.g.gl.l.gg..",
          "...g.gl.l.lgg...",
          ".l.g.gl.llg.g.l.",
          ".l.gg.l.lg.gg.l.",
          "..lg.gllgg.g.l..",
          "..lgg.lgg.gg.l..",
          "...gglggggglg...",
          "...gglggglggg...",
        ],
        { g: "#4f8c31", l: "#70b449" }
      ),
  },
  [TILE.CANDY_CANE]: {
    paint: (p) =>
      p.art(
        [
          "",
          ".....wRRww......",
          "....RRwwRRw.....",
          "....Rw...RRw....",
          "....ww...wRR....",
          ".........wwR....",
          ".........Rww....",
          ".........RRw....",
          ".........wRR....",
          ".........wwR....",
          ".........Rww....",
          ".........RRw....",
          ".........wRR....",
          ".........wwR....",
          ".........Rww....",
          ".........RRw....",
        ],
        { R: "#d83a3a", w: "#f6f6f6" }
      ),
  },
};

function makeRnd(seed: number): Rnd {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** 16x16 RGBA bytes of a dark-theme tile (row 0 = top) */
export function paintDarkTile(t: number): Uint8ClampedArray {
  const def = DARK_TILES[t] ?? DARK_TILES[TILE.STONE];
  const p = new Pix();
  def.paint(p, makeRnd(t * 977 + 13));
  return p.d;
}

export function darkTileWraps(t: number): boolean {
  return !!DARK_TILES[t]?.wrap;
}
