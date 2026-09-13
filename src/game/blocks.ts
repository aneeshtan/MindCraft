// Block registry — data-driven so new blocks can be added without touching the renderer.
export const B = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  LOG: 5,
  LEAVES: 6,
  PLANK: 7,
  COBBLE: 8,
  GLASS: 9,
  SNOW: 10,
  BRICK: 11,
  BEDROCK: 12,
  WATER: 13,
  COAL: 14,
  IRON: 15,
  GOLDORE: 16,
  GEM: 17,
  GOLD: 18,
  FLOWER_R: 19,
  FLOWER_Y: 20,
  CHEST: 21,
  LAMP: 22,
  CRYSTAL: 23,
  DIAMOND: 24,
  LADDER: 25,
} as const;

export type BlockId = number;

export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  LOG_SIDE: 5,
  LOG_TOP: 6,
  LEAVES: 7,
  WATER: 8,
  PLANK: 9,
  COBBLE: 10,
  GLASS: 11,
  SNOW: 12,
  BRICK: 13,
  BEDROCK: 14,
  COAL: 15,
  IRON: 16,
  GOLDORE: 17,
  GEM: 18,
  GOLD: 19,
  CHEST_FRONT: 20,
  CHEST_SIDE: 21,
  CHEST_TOP: 22,
  LAMP: 23,
  SNOW_SIDE: 24,
  FLOWER_R: 25,
  FLOWER_Y: 26,
  CRYSTAL: 27,
  DIAMOND: 28,
  LADDER: 29,
} as const;

export const BLOCK_NAME: Record<number, string> = {
  [B.GRASS]: "Grass",
  [B.DIRT]: "Dirt",
  [B.STONE]: "Stone",
  [B.SAND]: "Sand",
  [B.LOG]: "Wood",
  [B.LEAVES]: "Leaves",
  [B.PLANK]: "Planks",
  [B.COBBLE]: "Cobblestone",
  [B.GLASS]: "Glass",
  [B.SNOW]: "Snow",
  [B.BRICK]: "Bricks",
  [B.BEDROCK]: "Bedrock",
  [B.WATER]: "Water",
  [B.COAL]: "Coal Ore",
  [B.IRON]: "Iron Ore",
  [B.GOLDORE]: "Gold Ore",
  [B.GEM]: "Gem Ore",
  [B.GOLD]: "Golden Block",
  [B.FLOWER_R]: "Red Flower",
  [B.FLOWER_Y]: "Yellow Flower",
  [B.CHEST]: "Word Chest",
  [B.LAMP]: "Star Lamp",
  [B.CRYSTAL]: "Crystal Block",
  [B.DIAMOND]: "Diamond Block",
  [B.LADDER]: "Ladder",
};

/** Short English names spoken the first time a child picks the block up. */
export const BLOCK_WORD: Record<number, string> = {
  [B.GRASS]: "grass",
  [B.DIRT]: "dirt",
  [B.STONE]: "stone",
  [B.SAND]: "sand",
  [B.LOG]: "wood",
  [B.LEAVES]: "leaf",
  [B.PLANK]: "planks",
  [B.COBBLE]: "cobblestone",
  [B.GLASS]: "glass",
  [B.SNOW]: "snow",
  [B.BRICK]: "bricks",
  [B.COAL]: "coal",
  [B.IRON]: "iron",
  [B.GOLDORE]: "gold",
  [B.GEM]: "gem",
  [B.GOLD]: "gold",
  [B.FLOWER_R]: "flower",
  [B.FLOWER_Y]: "flower",
  [B.LAMP]: "lamp",
  [B.CRYSTAL]: "crystal",
  [B.DIAMOND]: "diamond",
  [B.LADDER]: "ladder",
};

/** Blocks the break/place ray should stop on. Flowers used to be skipped, so
 *  a kid looking at a flower "hit nothing" every time. */
export function isTargetBlock(id: number): boolean {
  return id !== B.AIR && id !== B.WATER;
}

export const SOLID: Record<number, boolean> = {
  [B.GRASS]: true,
  [B.DIRT]: true,
  [B.STONE]: true,
  [B.SAND]: true,
  [B.LOG]: true,
  [B.LEAVES]: true,
  [B.PLANK]: true,
  [B.COBBLE]: true,
  [B.GLASS]: true,
  [B.SNOW]: true,
  [B.BRICK]: true,
  [B.BEDROCK]: true,
  [B.COAL]: true,
  [B.IRON]: true,
  [B.GOLDORE]: true,
  [B.GEM]: true,
  [B.GOLD]: true,
  [B.CHEST]: true,
  [B.LAMP]: true,
  [B.CRYSTAL]: true,
  [B.DIAMOND]: true,
};

// Non-solid decorative blocks rendered as crossing quads.
export const CROSS = new Set<number>([B.FLOWER_R, B.FLOWER_Y, B.LADDER]);
export const TRANSPARENT = new Set<number>([B.WATER, B.GLASS, B.FLOWER_R, B.FLOWER_Y, B.LADDER]);
export const UNBREAKABLE = new Set<number>([B.BEDROCK, B.CHEST]);
// Non-solid but still climbable — the player's own physics checks this set
// directly rather than SOLID, since a ladder must never block movement.
export const CLIMBABLE = new Set<number>([B.LADDER]);

const T = TILE;

export function tileFor(id: number, face: number): number {
  switch (id) {
    case B.GRASS:
      return face === 3 ? T.GRASS_TOP : face === 2 ? T.DIRT : T.GRASS_SIDE;
    case B.SNOW:
      return face === 3 ? T.SNOW : face === 2 ? T.DIRT : T.SNOW_SIDE;
    case B.LOG:
      return face === 2 || face === 3 ? T.LOG_TOP : T.LOG_SIDE;
    case B.CHEST:
      return face === 3 ? T.CHEST_TOP : face === 2 ? T.CHEST_TOP : T.CHEST_SIDE;
    case B.FLOWER_R:
      return T.FLOWER_R;
    case B.FLOWER_Y:
      return T.FLOWER_Y;
    case B.LADDER:
      return T.LADDER;
    default:
      return id; // ids 1..24 map 1:1 onto tiles for the simple cases below
  }
}

// Simple 1:1 tile mapping for single-texture blocks.
const SIMPLE: Record<number, number> = {
  [B.DIRT]: T.DIRT,
  [B.STONE]: T.STONE,
  [B.SAND]: T.SAND,
  [B.LEAVES]: T.LEAVES,
  [B.PLANK]: T.PLANK,
  [B.COBBLE]: T.COBBLE,
  [B.GLASS]: T.GLASS,
  [B.BRICK]: T.BRICK,
  [B.BEDROCK]: T.BEDROCK,
  [B.WATER]: T.WATER,
  [B.COAL]: T.COAL,
  [B.IRON]: T.IRON,
  [B.GOLDORE]: T.GOLDORE,
  [B.GEM]: T.GEM,
  [B.GOLD]: T.GOLD,
  [B.LAMP]: T.LAMP,
  [B.CRYSTAL]: T.CRYSTAL,
  [B.DIAMOND]: T.DIAMOND,
  [B.LADDER]: T.LADDER,
};

export function simpleTile(id: number): number | undefined {
  return SIMPLE[id];
}

// Hotbar: 10 slots. Award blocks upgrade slots 7-8; Ladder always sits in
// slot 9 (appended, not swapped in) so existing saved slot indices 0-8 never
// shift meaning for a returning player.
export function hotbarFor(unlocks: string[]): number[] {
  const bar: number[] = [B.GRASS, B.DIRT, B.STONE, B.SAND, B.LOG, B.PLANK, B.LEAVES, B.GLASS, B.BRICK, B.LADDER];
  if (unlocks.includes("lamp")) bar[7] = B.LAMP;
  if (unlocks.includes("gold")) bar[8] = B.GOLD;
  if (unlocks.includes("crystal")) bar[8] = B.CRYSTAL;
  if (unlocks.includes("diamond")) bar[8] = B.DIAMOND;
  return bar;
}

export interface Recipe {
  name: string;
  icon: number;
  needs: [number, number][];
  gives: [number, number];
}

export const RECIPES: Recipe[] = [
  { name: "Planks", icon: B.PLANK, needs: [[B.LOG, 1]], gives: [B.PLANK, 4] },
  { name: "Glass", icon: B.GLASS, needs: [[B.SAND, 4]], gives: [B.GLASS, 4] },
  { name: "Bricks", icon: B.BRICK, needs: [[B.STONE, 4]], gives: [B.BRICK, 4] },
  { name: "Ladder", icon: B.LADDER, needs: [[B.PLANK, 2]], gives: [B.LADDER, 3] },
  { name: "Camp Lamp", icon: B.LAMP, needs: [[B.COAL, 1], [B.PLANK, 2]], gives: [B.LAMP, 1] },
  { name: "Star Lamp", icon: B.LAMP, needs: [[B.GEM, 1], [B.GLASS, 4]], gives: [B.LAMP, 2] },
];
