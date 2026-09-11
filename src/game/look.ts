// What the player is looking at — names come from the world, not a worksheet.
import { B, BLOCK_NAME } from "./blocks";

export interface LookHint {
  /** Child-facing label, e.g. "Yellow Flower" */
  name: string;
  /** Vocabulary word, e.g. "flower" */
  word: string;
}

const BLOCK_WORD: Record<number, string> = {
  [B.GRASS]: "grass",
  [B.DIRT]: "dirt",
  [B.STONE]: "rock",
  [B.SAND]: "sand",
  [B.LOG]: "wood",
  [B.LEAVES]: "leaf",
  [B.PLANK]: "planks",
  [B.COBBLE]: "rock",
  [B.GLASS]: "glass",
  [B.SNOW]: "snow",
  [B.BRICK]: "rock",
  [B.WATER]: "water",
  [B.COAL]: "rock",
  [B.IRON]: "rock",
  [B.GOLDORE]: "gold",
  [B.GEM]: "gold",
  [B.GOLD]: "gold",
  [B.FLOWER_R]: "flower",
  [B.FLOWER_Y]: "flower",
  [B.CHEST]: "box",
  [B.LAMP]: "lamp",
  [B.CRYSTAL]: "gold",
  [B.DIAMOND]: "gold",
  [B.LADDER]: "wood",
};

const MOB_HINT: Record<string, LookHint> = {
  sheep: { name: "Sheep", word: "sheep" },
  pig: { name: "Pig", word: "pig" },
  chicken: { name: "Chicken", word: "chicken" },
  bunny: { name: "Bunny", word: "bunny" },
  zombie: { name: "Zombie", word: "zombie" },
  villager: { name: "Friend", word: "friend" },
};

export function lookHintForBlock(id: number): LookHint | null {
  if (id === B.AIR || id === B.BEDROCK) return null;
  const name = BLOCK_NAME[id];
  if (!name) return null;
  return { name, word: BLOCK_WORD[id] ?? name.toLowerCase() };
}

export function lookHintForMob(kind: string): LookHint | null {
  return MOB_HINT[kind] ?? null;
}

/** Looking up: sky, sun, moon, or rain — never a quiz, just a name. */
export function lookHintForSky(pitch: number, elev: number, raining: boolean): LookHint | null {
  if (pitch > -0.42) return null;
  if (raining) return { name: "Rain", word: "rain" };
  if (elev > 0.25) return { name: "Sun", word: "sun" };
  if (elev < -0.15) return { name: "Moon", word: "moon" };
  return { name: "Sky", word: "sky" };
}
