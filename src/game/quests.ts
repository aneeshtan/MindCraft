// Friend fetch quests — learning happens by helping someone in the world,
// not by stopping play for a worksheet.
import { B } from "./blocks";

export interface FriendQuest {
  id: string;
  word: string;
  emoji: string;
  ask: string;
  thanks: string;
  hint: string;
  readyHint: string;
  needIds: number[];
  needCount: number;
  reward?: [number, number];
}

export const FRIEND_QUESTS: FriendQuest[] = [
  {
    id: "flower",
    word: "flower",
    emoji: "🌼",
    ask: "Hi friend! Can you find me a flower?",
    thanks: "A flower! Thank you! Flowers are so pretty.",
    hint: "Find a flower for your friend",
    readyHint: "Bring the flower to your friend!",
    needIds: [B.FLOWER_R, B.FLOWER_Y],
    needCount: 1,
  },
  {
    id: "wood",
    word: "wood",
    emoji: "🪵",
    ask: "Wow! Now can you bring me some wood from a tree?",
    thanks: "Wood! Trees give us wood. You are a great helper!",
    hint: "Chop a tree and bring the wood",
    readyHint: "Bring the wood to your friend!",
    needIds: [B.LOG],
    needCount: 1,
  },
  {
    id: "ladder",
    word: "ladder",
    emoji: "🪜",
    ask: "I want to climb! Can you make a ladder and bring it?",
    thanks: "A ladder! Now I can climb. Here is a camp lamp for you!",
    hint: "Craft a ladder and bring it",
    readyHint: "Bring the ladder to your friend!",
    needIds: [B.LADDER],
    needCount: 1,
    reward: [B.LAMP, 2],
  },
];

const KEY = "wc_quests_v1";

export interface QuestProgress {
  index: number;
  delivered: string[];
}

export function defaultQuestProgress(): QuestProgress {
  return { index: 0, delivered: [] };
}

export function loadQuestProgress(): QuestProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultQuestProgress();
    const o = JSON.parse(raw) as Partial<QuestProgress>;
    const index = typeof o.index === "number" && o.index >= 0 ? Math.floor(o.index) : 0;
    const delivered = Array.isArray(o.delivered) ? o.delivered.filter((x): x is string => typeof x === "string") : [];
    return { index, delivered };
  } catch {
    return defaultQuestProgress();
  }
}

export function saveQuestProgress(p: QuestProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

export function resetQuests(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export function currentQuest(p: QuestProgress = loadQuestProgress()): FriendQuest | null {
  return FRIEND_QUESTS[p.index] ?? null;
}

export function questsComplete(p: QuestProgress = loadQuestProgress()): boolean {
  return p.index >= FRIEND_QUESTS.length;
}

export function countQuestItems(inv: Record<number, number>, q: FriendQuest): number {
  return q.needIds.reduce((n, id) => n + (inv[id] ?? 0), 0);
}

export function canDeliver(inv: Record<number, number>, q: FriendQuest): boolean {
  return countQuestItems(inv, q) >= q.needCount;
}

/** Take needCount matching items from inv. Returns the block ids removed. */
export function takeQuestItems(inv: Record<number, number>, q: FriendQuest): number[] {
  let left = q.needCount;
  const taken: number[] = [];
  for (const id of q.needIds) {
    const have = inv[id] ?? 0;
    if (have <= 0) continue;
    const n = Math.min(have, left);
    inv[id] = have - n;
    if (inv[id] <= 0) delete inv[id];
    for (let i = 0; i < n; i++) taken.push(id);
    left -= n;
    if (left <= 0) break;
  }
  return taken;
}

export function deliverQuest(p: QuestProgress, q: FriendQuest): QuestProgress {
  if (p.delivered.includes(q.id)) return p;
  const expected = FRIEND_QUESTS[p.index];
  if (!expected || expected.id !== q.id) return p;
  return { index: p.index + 1, delivered: [...p.delivered, q.id] };
}
