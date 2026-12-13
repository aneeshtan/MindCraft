// Shared look-at vocabulary: what the child is pointing at, in English.
// Used by the engine (ray rules + HUD) and by tests — no Three.js here.
import { B, BLOCK_NAME, DECOR, FOOD_ITEMS } from "./blocks";

export type RayMode = "break" | "place" | "look";

/** Breaking and looking stop on flowers and other little plants; placing aims
 *  through them at the ground behind, so you can still build in a meadow. */
export function rayStopsAt(id: number, mode: RayMode): boolean {
  if (id === B.AIR) return false;
  if (id === B.WATER) return mode === "look";
  if (DECOR.has(id)) return mode !== "place";
  return true;
}

export interface LookLabel {
  name: string;
  word: string;
  kind: "block" | "animal" | "sky" | "friend";
}

/** Kid-facing vocab word for a block — shorter than the inventory name. */
export const BLOCK_WORD: Record<number, string> = {
  [B.GRASS]: "grass",
  [B.TUFT]: "grass",
  [B.DIRT]: "dirt",
  [B.FARMLAND]: "dirt",
  [B.STONE]: "rock",
  [B.COBBLE]: "rock",
  [B.COAL]: "rock",
  [B.IRON]: "rock",
  [B.SAND]: "sand",
  [B.LOG]: "wood",
  [B.LOG_CANDY]: "wood",
  [B.PLANK]: "wood",
  [B.LEAVES]: "leaf",
  [B.LEAVES_PINK]: "leaf",
  [B.LEAVES_BLUE]: "leaf",
  [B.LEAVES_LAV]: "leaf",
  [B.GLASS]: "glass",
  [B.SNOW]: "snow",
  [B.BRICK]: "brick",
  [B.WATER]: "water",
  [B.GOLDORE]: "gold",
  [B.GOLD]: "gold",
  [B.GEM]: "gem",
  [B.FLOWER_R]: "flower",
  [B.FLOWER_Y]: "flower",
  [B.FLOWER_P]: "flower",
  [B.FLOWER_B]: "flower",
  [B.FLOWER_V]: "flower",
  [B.MUSHROOM]: "mushroom",
  [B.LOLLIPOP]: "lollipop",
  [B.CACTUS]: "cactus",
  [B.CANDY_CANE]: "candy",
  [B.CHEST]: "box",
  [B.LAMP]: "lamp",
  [B.CRYSTAL]: "crystal",
  [B.DIAMOND]: "diamond",
  [B.LADDER]: "ladder",
  [B.WHEAT_0]: "wheat",
  [B.WHEAT_1]: "wheat",
  [B.WHEAT_2]: "wheat",
  [B.WOOL]: "wool",
  [B.BED]: "bed",
};

export function labelForBlock(id: number): LookLabel | null {
  if (id === B.AIR || id === B.BEDROCK) return null;
  const name = BLOCK_NAME[id];
  if (!name) return null;
  return { name, word: BLOCK_WORD[id] ?? name.toLowerCase().split(" ")[0], kind: "block" };
}

const ANIMALS: Record<string, string> = {
  bunny: "Bunny", sheep: "Sheep", pig: "Pig", chicken: "Chicken", cow: "Cow", horse: "Horse", zombie: "Zombie",
};

export function labelForMob(kind: string): LookLabel | null {
  if (kind === "trader") return { name: "Friend", word: "friend", kind: "friend" };
  const name = ANIMALS[kind];
  return name ? { name, word: kind, kind: "animal" } : null;
}

/** Looking well above the horizon names the sky, sun, moon or rain. */
export function labelForSky(pitch: number, elev: number, raining: boolean): LookLabel | null {
  if (pitch < 0.45) return null;
  if (raining) return { name: "Rain", word: "rain", kind: "sky" };
  if (elev > 0.25) return { name: "Sun", word: "sun", kind: "sky" };
  if (elev < -0.15) return { name: "Moon", word: "moon", kind: "sky" };
  return { name: "Sky", word: "sky", kind: "sky" };
}

const NOT_POCKETS = new Set<number>([...FOOD_ITEMS, B.SEED]);

/** Collected blocks that are not on the hotbar (flowers, cobble, ores...) — the
 *  "extra pockets" row. Food has its own tray and seeds their own slot. */
export function extraPocketIds(inv: Record<number, number>, hotbar: number[]): number[] {
  const onBar = new Set(hotbar);
  return Object.keys(inv)
    .map(Number)
    .filter((id) => (inv[id] ?? 0) > 0 && !onBar.has(id) && !NOT_POCKETS.has(id) && BLOCK_NAME[id] != null)
    .sort((a, b) => a - b);
}
