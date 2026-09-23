// Shared look-at vocabulary: what the child is pointing at, in English.
// Used by the engine (ray rules + HUD) and by tests — no Three.js here.
import { B, BLOCK_NAME } from "./blocks";
import type { MobKind } from "./mobs";

export type RayMode = "break" | "place" | "look";

/** Plants the break/look rays should stop on, but place still walks through. */
export const PLANTS = new Set<number>([B.FLOWER_R, B.FLOWER_Y]);

export function rayStopsAt(id: number, mode: RayMode): boolean {
  if (id === B.AIR) return false;
  if (id === B.WATER) return mode === "look";
  if (PLANTS.has(id)) return mode === "break" || mode === "look";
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
  [B.DIRT]: "dirt",
  [B.STONE]: "rock",
  [B.SAND]: "sand",
  [B.LOG]: "wood",
  [B.LEAVES]: "leaf",
  [B.PLANK]: "wood",
  [B.COBBLE]: "rock",
  [B.GLASS]: "glass",
  [B.SNOW]: "snow",
  [B.BRICK]: "brick",
  [B.WATER]: "water",
  [B.COAL]: "rock",
  [B.IRON]: "rock",
  [B.GOLDORE]: "gold",
  [B.GEM]: "gem",
  [B.GOLD]: "gold",
  [B.FLOWER_R]: "flower",
  [B.FLOWER_Y]: "flower",
  [B.CHEST]: "box",
  [B.LAMP]: "lamp",
  [B.CRYSTAL]: "crystal",
  [B.DIAMOND]: "diamond",
  [B.LADDER]: "ladder",
};

export function labelForBlock(id: number): LookLabel | null {
  if (id === B.AIR || id === B.BEDROCK) return null;
  const name = BLOCK_NAME[id];
  if (!name) return null;
  return { name, word: BLOCK_WORD[id] ?? name.toLowerCase().split(" ")[0], kind: "block" };
}

export function labelForMob(kind: MobKind | string): LookLabel | null {
  if (kind === "villager") return { name: "Friend", word: "friend", kind: "friend" };
  if (kind === "bunny") return { name: "Bunny", word: "bunny", kind: "animal" };
  if (kind === "sheep") return { name: "Sheep", word: "sheep", kind: "animal" };
  if (kind === "pig") return { name: "Pig", word: "pig", kind: "animal" };
  if (kind === "chicken") return { name: "Chicken", word: "chicken", kind: "animal" };
  if (kind === "zombie") return { name: "Zombie", word: "zombie", kind: "animal" };
  return null;
}

/** Looking well above the horizon names the sky, sun, moon or rain. */
export function labelForSky(pitch: number, elev: number, raining: boolean): LookLabel | null {
  if (pitch > -0.45) return null;
  if (raining) return { name: "Rain", word: "rain", kind: "sky" };
  if (elev > 0.25) return { name: "Sun", word: "sun", kind: "sky" };
  if (elev < -0.15) return { name: "Moon", word: "moon", kind: "sky" };
  return { name: "Sky", word: "sky", kind: "sky" };
}

/** Collected blocks that are not on the hotbar — flowers, cobble, ores. */
export function extraPocketIds(inv: Record<number, number>, hotbar: number[]): number[] {
  const onBar = new Set(hotbar);
  return Object.keys(inv)
    .map(Number)
    .filter((id) => (inv[id] ?? 0) > 0 && !onBar.has(id))
    .sort((a, b) => a - b);
}
