// Names a child sees and hears while playing — shared by Web and iOS.
// Looking at a block, picking it up, or walking near it should teach the
// English word without opening a quiz. The Daily Word Quest still asks them
// to say it out loud when they choose to.
import { B } from "./blocks";

/** Child-facing English word for a block. Missing ids stay unnamed. */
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
  [B.COAL]: "coal",
  [B.IRON]: "iron",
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

export const MOB_WORD: Record<string, string> = {
  sheep: "sheep",
  pig: "pig",
  chicken: "chicken",
  bunny: "bunny",
  zombie: "zombie",
  villager: "friend",
};

const HEARD_KEY = "wc_heard_v1";

export function titleCase(word: string): string {
  return word
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function blockWord(id: number): string | null {
  return BLOCK_WORD[id] ?? null;
}

export function mobWord(kind: string): string | null {
  return MOB_WORD[kind] ?? null;
}

/** First-collect speech uses the same word as looking at the block. */
export function pickupWord(id: number): string | null {
  return blockWord(id);
}

/**
 * What to name the sky when the child is looking up and there is no block
 * in front of them. Pitch is the engine look pitch (negative = up).
 * elev is sin(dayFrac * 2π): positive by day, negative at night.
 */
export function skyWord(pitch: number, raining: boolean, elev: number): string | null {
  if (pitch > -0.4) return null;
  if (raining) return "rain";
  if (elev > 0.2) return "sun";
  if (elev < -0.12) return "moon";
  return "sky";
}

export function loadHeard(): string[] {
  try {
    const raw = localStorage.getItem(HEARD_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((w) => typeof w === "string") : [];
  } catch {
    return [];
  }
}

export function wasHeard(word: string): boolean {
  return loadHeard().includes(word);
}

/** Returns true the first time this word is marked heard. */
export function markHeard(word: string): boolean {
  const list = loadHeard();
  if (list.includes(word)) return false;
  list.push(word);
  try {
    localStorage.setItem(HEARD_KEY, JSON.stringify(list));
  } catch {
    /* storage full — still treat as first so the child hears it */
  }
  return true;
}

export function clearHeard(): void {
  try {
    localStorage.removeItem(HEARD_KEY);
  } catch {
    /* noop */
  }
}
