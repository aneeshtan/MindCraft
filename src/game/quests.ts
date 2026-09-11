// Friend fetch quests — the villager asks for a real thing in the world.
// Completing a quest teaches the English word by doing, not by a popup quiz.
import { B } from "./blocks";

export type QuestBiome = "plains" | "forest" | "desert" | "snow";

export interface FetchQuest {
  id: string;
  blockIds: number[];
  word: string;
  ask: string;
  thanks: string;
  hint: string;
  skipBiomes?: QuestBiome[];
}

export const FETCH_QUESTS: FetchQuest[] = [
  {
    id: "flower",
    blockIds: [B.FLOWER_R, B.FLOWER_Y],
    word: "flower",
    ask: "Can you find me a flower?",
    thanks: "A flower! Thank you, friend!",
    hint: "Look on the grass. Soft and colorful!",
    skipBiomes: ["desert"],
  },
  {
    id: "wood",
    blockIds: [B.LOG],
    word: "wood",
    ask: "Can you bring me some wood?",
    thanks: "Wood! I can build with this!",
    hint: "Break a tree trunk.",
    skipBiomes: ["desert"],
  },
  {
    id: "sand",
    blockIds: [B.SAND],
    word: "sand",
    ask: "Can you bring me some sand?",
    thanks: "Sand! Soft and yellow!",
    hint: "Look near water or a desert.",
  },
  {
    id: "rock",
    blockIds: [B.STONE, B.COBBLE],
    word: "rock",
    ask: "Can you bring me a rock?",
    thanks: "A hard rock! Thank you!",
    hint: "Dig down or look at a cliff.",
  },
  {
    id: "planks",
    blockIds: [B.PLANK],
    word: "planks",
    ask: "Can you make me some Planks?",
    thanks: "Planks! You made these from wood!",
    hint: "Open Craft. Wood becomes Planks.",
  },
  {
    id: "glass",
    blockIds: [B.GLASS],
    word: "glass",
    ask: "Can you make me some Glass?",
    thanks: "Glass! You made this from sand!",
    hint: "Open Craft. Four Sand makes Glass.",
  },
];

export const FETCH_PER_DAY = 3;

export function questsForBiome(biome: QuestBiome): FetchQuest[] {
  return FETCH_QUESTS.filter((q) => !(q.skipBiomes ?? []).includes(biome));
}

export function questById(id: string): FetchQuest | undefined {
  return FETCH_QUESTS.find((q) => q.id === id);
}

/**
 * Pick the next fetch. Prefers a word already on today's list, skips
 * biomes where the thing does not spawn (flowers in the desert), and
 * never repeats a finished id the same day.
 */
export function pickFetchQuest(opts: {
  key: string;
  biome: QuestBiome;
  doneIds: string[];
  todayWords: string[];
}): FetchQuest | null {
  const pool = questsForBiome(opts.biome).filter((q) => !opts.doneIds.includes(q.id));
  if (!pool.length) return null;
  const todayHit = pool.filter((q) => opts.todayWords.includes(q.word));
  const ranked = todayHit.length ? todayHit : pool;
  let h = 0;
  const seed = `${opts.key}:${opts.doneIds.length}`;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return ranked[h % ranked.length];
}

export interface FetchState {
  doneIds: string[];
  activeId: string | null;
}

function fetchKey(day: string): string {
  return `wc_fetch_${day}`;
}

export function loadFetchState(day: string): FetchState {
  try {
    const raw = localStorage.getItem(fetchKey(day));
    if (!raw) return { doneIds: [], activeId: null };
    const o = JSON.parse(raw) as Partial<FetchState>;
    return {
      doneIds: Array.isArray(o.doneIds) ? o.doneIds.filter((x) => typeof x === "string") : [],
      activeId: typeof o.activeId === "string" ? o.activeId : null,
    };
  } catch {
    return { doneIds: [], activeId: null };
  }
}

export function saveFetchState(day: string, state: FetchState): void {
  try {
    localStorage.setItem(fetchKey(day), JSON.stringify(state));
  } catch {
    /* storage full/unavailable */
  }
}

export function clearFetchFlags(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("wc_fetch_")) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* noop */
  }
}
