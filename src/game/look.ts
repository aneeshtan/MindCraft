// Look-at English names, pickable plants, and extra-pocket rules.
// Shared by Web and iOS — Capacitor wraps the same bundle, so these play
// rules must stay identical on both platforms.

import { B, BLOCK_NAME } from "./blocks";

export interface LookWord {
  /** Child-facing label shown under the crosshair, e.g. "Flower". */
  word: string;
  /** What TTS and "say it" practice use. */
  speak: string;
  emoji: string;
  /** Matches VocabWord.anchor when this thing is in today's word list. */
  anchor: string;
}

export type RayMode = "break" | "place" | "look";

export const BLOCK_LOOK: Partial<Record<number, LookWord>> = {
  [B.GRASS]: { word: "Grass", speak: "grass", emoji: "🌿", anchor: "grass" },
  [B.DIRT]: { word: "Dirt", speak: "dirt", emoji: "🟤", anchor: "dirt" },
  [B.STONE]: { word: "Rock", speak: "rock", emoji: "🪨", anchor: "rock" },
  [B.SAND]: { word: "Sand", speak: "sand", emoji: "🏖️", anchor: "sand" },
  [B.LOG]: { word: "Wood", speak: "wood", emoji: "🪵", anchor: "wood" },
  [B.LEAVES]: { word: "Leaf", speak: "leaf", emoji: "🍃", anchor: "leaf" },
  [B.PLANK]: { word: "Wood", speak: "wood", emoji: "🪵", anchor: "wood" },
  [B.COBBLE]: { word: "Rock", speak: "rock", emoji: "🪨", anchor: "rock" },
  [B.GLASS]: { word: "Glass", speak: "glass", emoji: "🪟", anchor: "" },
  [B.SNOW]: { word: "Snow", speak: "snow", emoji: "❄️", anchor: "snow" },
  [B.BRICK]: { word: "Bricks", speak: "bricks", emoji: "🧱", anchor: "house" },
  [B.WATER]: { word: "Water", speak: "water", emoji: "💧", anchor: "water" },
  [B.COAL]: { word: "Rock", speak: "rock", emoji: "🪨", anchor: "rock" },
  [B.IRON]: { word: "Rock", speak: "rock", emoji: "🪨", anchor: "rock" },
  [B.GOLDORE]: { word: "Gold", speak: "gold", emoji: "🥇", anchor: "gold" },
  [B.GEM]: { word: "Gem", speak: "gem", emoji: "💎", anchor: "" },
  [B.GOLD]: { word: "Gold", speak: "gold", emoji: "🥇", anchor: "gold" },
  [B.FLOWER_R]: { word: "Flower", speak: "flower", emoji: "🌼", anchor: "flower" },
  [B.FLOWER_Y]: { word: "Flower", speak: "flower", emoji: "🌼", anchor: "flower" },
  [B.CHEST]: { word: "Box", speak: "box", emoji: "📦", anchor: "box" },
  [B.LAMP]: { word: "Lamp", speak: "lamp", emoji: "💡", anchor: "lamp" },
  [B.CRYSTAL]: { word: "Crystal", speak: "crystal", emoji: "🔮", anchor: "star" },
  [B.DIAMOND]: { word: "Diamond", speak: "diamond", emoji: "💎", anchor: "star" },
  [B.LADDER]: { word: "Ladder", speak: "ladder", emoji: "🪜", anchor: "ladder" },
};

export const MOB_LOOK: Record<string, LookWord> = {
  sheep: { word: "Sheep", speak: "sheep", emoji: "🐑", anchor: "sheep" },
  pig: { word: "Pig", speak: "pig", emoji: "🐷", anchor: "pig" },
  chicken: { word: "Chicken", speak: "chicken", emoji: "🐔", anchor: "chicken" },
  bunny: { word: "Bunny", speak: "bunny", emoji: "🐰", anchor: "bunny" },
  zombie: { word: "Zombie", speak: "zombie", emoji: "🧟", anchor: "zombie" },
  villager: { word: "Friend", speak: "friend", emoji: "🧑‍🌾", anchor: "friend" },
};

/** Tiny plants occupy air cells; the break/look ray must stop so a child can pick them. */
export function isPickablePlant(id: number): boolean {
  return id === B.FLOWER_R || id === B.FLOWER_Y;
}

/**
 * Whether a DDA step should stop on this block.
 *
 * Look names the first real thing, including water and flowers.
 * Break picks flowers but still sees through water to the riverbed.
 * Place goes through flowers so you can build on the ground behind them.
 */
export function rayStops(id: number, mode: RayMode): boolean {
  if (id === B.AIR) return false;
  if (mode === "look") return true;
  if (id === B.WATER) return false;
  if (isPickablePlant(id)) return mode === "break";
  return true;
}

export function lookWordForBlock(id: number): LookWord | null {
  return BLOCK_LOOK[id] ?? null;
}

export function lookWordForMob(kind: string): LookWord | null {
  return MOB_LOOK[kind] ?? null;
}

/**
 * Collected blocks that are not on the 10-slot hotbar.
 * Flowers, cobble, ores and reward blocks used to vanish into a bag the child
 * could never open — extra pockets let them hold and place what they picked.
 */
export function extrasFromInv(inv: Record<number, number>, hotbar: number[], limit = 8): number[] {
  const onBar = new Set(hotbar);
  const ids: number[] = [];
  for (const key of Object.keys(inv)) {
    const id = Number(key);
    if (!Number.isFinite(id)) continue;
    if ((inv[id] ?? 0) <= 0) continue;
    if (onBar.has(id)) continue;
    if (id === B.AIR || id === B.WATER || id === B.BEDROCK) continue;
    if (!BLOCK_NAME[id]) continue;
    ids.push(id);
  }
  ids.sort((a, b) => a - b);
  return ids.slice(0, limit);
}
