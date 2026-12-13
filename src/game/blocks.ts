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
  FARMLAND: 26,
  WHEAT_0: 27,
  WHEAT_1: 28,
  WHEAT_2: 29,
  SEED: 30,
  WHEAT: 31,
  WOOL: 32,
  BREAD: 33,
  APPLE: 34,
  EGG: 35,
  MILK: 36,
  BED: 37,
  // --- cotton-candy flora (appended; ids above are stored in saves, never renumber) ---
  LEAVES_PINK: 38,
  LEAVES_BLUE: 39,
  LEAVES_LAV: 40,
  LOG_CANDY: 41,
  FLOWER_P: 42,
  FLOWER_B: 43,
  FLOWER_V: 44,
  MUSHROOM: 45,
  LOLLIPOP: 46,
  CACTUS: 47,
  TUFT: 48,
  CANDY_CANE: 49,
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
  FARMLAND_TOP: 30,
  WHEAT_0: 31,
  WHEAT_1: 32,
  WHEAT_2: 33,
  SEED: 34,
  WOOL: 35,
  BREAD: 36,
  APPLE: 37,
  EGG: 38,
  MILK: 39,
  WHEAT: 40,
  BED_TOP: 41,
  BED_SIDE: 42,
  LEAVES_PINK: 43,
  LEAVES_BLUE: 44,
  LEAVES_LAV: 45,
  LOG_CANDY_SIDE: 46,
  LOG_CANDY_TOP: 47,
  FLOWER_P: 48,
  FLOWER_B: 49,
  FLOWER_V: 50,
  MUSHROOM: 51,
  LOLLIPOP: 52,
  CACTUS: 53,
  TUFT: 54,
  CANDY_CANE: 55,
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
  [B.FARMLAND]: "Farmland",
  [B.WHEAT_0]: "Sprout",
  [B.WHEAT_1]: "Growing Wheat",
  [B.WHEAT_2]: "Ripe Wheat",
  [B.SEED]: "Seed",
  [B.WHEAT]: "Wheat",
  [B.WOOL]: "Wool",
  [B.BREAD]: "Bread",
  [B.APPLE]: "Apple",
  [B.EGG]: "Egg",
  [B.MILK]: "Milk",
  [B.BED]: "Bed",
  [B.LEAVES_PINK]: "Pink Leaves",
  [B.LEAVES_BLUE]: "Blue Leaves",
  [B.LEAVES_LAV]: "Purple Leaves",
  [B.LOG_CANDY]: "Candy Wood",
  [B.FLOWER_P]: "Pink Flower",
  [B.FLOWER_B]: "Blue Flower",
  [B.FLOWER_V]: "Purple Flower",
  [B.MUSHROOM]: "Mushroom",
  [B.LOLLIPOP]: "Lollipop",
  [B.CACTUS]: "Cactus",
  [B.TUFT]: "Tall Grass",
  [B.CANDY_CANE]: "Candy Cane",
};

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
  [B.FARMLAND]: true,
  [B.WOOL]: true,
  [B.BED]: true,
  [B.LEAVES_PINK]: true,
  [B.LEAVES_BLUE]: true,
  [B.LEAVES_LAV]: true,
  [B.LOG_CANDY]: true,
};

// Little plants that only decorate the ground: flowers, mushrooms, tufts...
// Never solid, drawn as crossing quads. (FLOWER_R / FLOWER_Y are the originals.)
export const DECOR = new Set<number>([
  B.FLOWER_R, B.FLOWER_Y, B.FLOWER_P, B.FLOWER_B, B.FLOWER_V,
  B.MUSHROOM, B.LOLLIPOP, B.CACTUS, B.TUFT, B.CANDY_CANE,
]);
// Every kind of tree fluff / trunk, for code that asks "is this a tree?".
export const LEAF_BLOCKS = new Set<number>([B.LEAVES, B.LEAVES_PINK, B.LEAVES_BLUE, B.LEAVES_LAV]);
export const LOG_BLOCKS = new Set<number>([B.LOG, B.LOG_CANDY]);

// Non-solid decorative blocks rendered as crossing quads.
export const CROSS = new Set<number>([...DECOR, B.LADDER, B.WHEAT_0, B.WHEAT_1, B.WHEAT_2]);
export const TRANSPARENT = new Set<number>([B.WATER, B.GLASS, ...CROSS]);
export const UNBREAKABLE = new Set<number>([B.BEDROCK, B.CHEST, B.BED]);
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
    case B.LOG_CANDY:
      return face === 2 || face === 3 ? T.LOG_CANDY_TOP : T.LOG_CANDY_SIDE;
    case B.CHEST:
      // the heart clasp shows on every side, so a chest is unmistakable from anywhere
      return face === 3 ? T.CHEST_TOP : face === 2 ? T.CHEST_TOP : T.CHEST_FRONT;
    case B.FLOWER_R:
      return T.FLOWER_R;
    case B.FLOWER_Y:
      return T.FLOWER_Y;
    case B.LADDER:
      return T.LADDER;
    case B.FARMLAND:
      return face === 3 ? T.FARMLAND_TOP : T.DIRT;
    case B.WHEAT_0:
      return T.WHEAT_0;
    case B.WHEAT_1:
      return T.WHEAT_1;
    case B.WHEAT_2:
      return T.WHEAT_2;
    case B.BED:
      return face === 3 ? T.BED_TOP : face === 2 ? T.BED_TOP : T.BED_SIDE;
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
  [B.SEED]: T.SEED,
  [B.WOOL]: T.WOOL,
  [B.BREAD]: T.BREAD,
  [B.APPLE]: T.APPLE,
  [B.EGG]: T.EGG,
  [B.MILK]: T.MILK,
  [B.WHEAT]: T.WHEAT,
  [B.LEAVES_PINK]: T.LEAVES_PINK,
  [B.LEAVES_BLUE]: T.LEAVES_BLUE,
  [B.LEAVES_LAV]: T.LEAVES_LAV,
  [B.FLOWER_R]: T.FLOWER_R,
  [B.FLOWER_Y]: T.FLOWER_Y,
  [B.FLOWER_P]: T.FLOWER_P,
  [B.FLOWER_B]: T.FLOWER_B,
  [B.FLOWER_V]: T.FLOWER_V,
  [B.MUSHROOM]: T.MUSHROOM,
  [B.LOLLIPOP]: T.LOLLIPOP,
  [B.CACTUS]: T.CACTUS,
  [B.TUFT]: T.TUFT,
  [B.CANDY_CANE]: T.CANDY_CANE,
};

export function simpleTile(id: number): number | undefined {
  return SIMPLE[id];
}

// Hotbar: 11 slots. Award blocks upgrade slots 7-8; Ladder always sits in
// slot 9 and Seed in slot 10 (appended, not swapped in) so existing saved
// slot indices 0-8 never shift meaning for a returning player.
export function hotbarFor(unlocks: string[]): number[] {
  const bar: number[] = [B.GRASS, B.DIRT, B.STONE, B.SAND, B.LOG, B.PLANK, B.LEAVES, B.GLASS, B.BRICK, B.LADDER];
  if (unlocks.includes("lamp")) bar[7] = B.LAMP;
  if (unlocks.includes("gold")) bar[8] = B.GOLD;
  if (unlocks.includes("crystal")) bar[8] = B.CRYSTAL;
  if (unlocks.includes("diamond")) bar[8] = B.DIAMOND;
  // Seeds are always available (slot 10, appended — never reorders 0-9) so the
  // farming loop is accessible from the very first day, not achievement-gated.
  bar[10] = B.SEED;
  return bar;
}

// Food items the player can eat from the HUD's food tray (see HUD.tsx). Never
// placed in the hotbar, so they can never be placed as world blocks either —
// placeBlock() only ever places whatever's currently selected in the hotbar.
export const FOOD_ITEMS: number[] = [B.APPLE, B.BREAD, B.EGG, B.MILK, B.WHEAT];

export const HUNGER_VALUE: Record<number, number> = {
  [B.APPLE]: 2,
  [B.BREAD]: 4,
  [B.EGG]: 2,
  [B.MILK]: 3,
  [B.WHEAT]: 1,
};

// Non-default drops: breaking a block normally returns 1 of itself
// (see breakBlock() in engine.ts); an entry here overrides that.
export const DROPS: Partial<Record<number, [number, number]>> = {
  [B.WHEAT_2]: [B.WHEAT, 2],
  [B.WHEAT_0]: [B.SEED, 1],
  [B.WHEAT_1]: [B.SEED, 1],
  // Coloured tree fluff and candy trunks give the classic blocks the hotbar
  // can place, so nothing a child collects is ever stuck in the backpack.
  [B.LEAVES_PINK]: [B.LEAVES, 1],
  [B.LEAVES_BLUE]: [B.LEAVES, 1],
  [B.LEAVES_LAV]: [B.LEAVES, 1],
  [B.LOG_CANDY]: [B.LOG, 1],
};

export interface Recipe {
  name: string;
  icon: number;
  needs: [number, number][];
  gives: [number, number];
}

export interface Trade {
  name: string;
  give: [number, number];
  get: [number, number];
}

export const TRADES: Trade[] = [
  { name: "Wool for Glass", give: [B.WOOL, 3], get: [B.GLASS, 4] },
  { name: "Eggs for Bricks", give: [B.EGG, 3], get: [B.BRICK, 4] },
  { name: "Apples for Iron Ore", give: [B.APPLE, 3], get: [B.IRON, 2] },
  { name: "Milk for a Gem", give: [B.MILK, 5], get: [B.GEM, 1] },
  { name: "Bread for a Gold Block", give: [B.BREAD, 4], get: [B.GOLD, 1] },
];

export const RECIPES: Recipe[] = [
  { name: "Planks", icon: B.PLANK, needs: [[B.LOG, 1]], gives: [B.PLANK, 3] },
  { name: "Glass", icon: B.GLASS, needs: [[B.SAND, 4]], gives: [B.GLASS, 4] },
  { name: "Bricks", icon: B.BRICK, needs: [[B.STONE, 4]], gives: [B.BRICK, 4] },
  { name: "Star Lamp", icon: B.LAMP, needs: [[B.GEM, 1], [B.GLASS, 4]], gives: [B.LAMP, 2] },
  { name: "Ladder", icon: B.LADDER, needs: [[B.PLANK, 2]], gives: [B.LADDER, 3] },
  { name: "Bread", icon: B.BREAD, needs: [[B.WHEAT, 3]], gives: [B.BREAD, 2] },
];
