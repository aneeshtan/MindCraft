// Friend fetch quests — the villager asks for something you find or craft.
// Learning happens by collecting, making, and delivering, not by a quiz.
import { B } from "./blocks";

export interface FetchQuest {
  id: string;
  anyOf: number[];
  count: number;
  word: string;
  emoji: string;
  ask: string;
  hint: string;
  thanks: string;
  reward: [number, number];
}

export const FETCH_QUESTS: FetchQuest[] = [
  {
    id: "flower",
    anyOf: [B.FLOWER_R, B.FLOWER_Y],
    count: 1,
    word: "flower",
    emoji: "🌼",
    ask: "Hi! Please pick a flower and bring it to me!",
    hint: "Look for a red or yellow flower in the grass, then walk back to me.",
    thanks: "A flower! Thank you! Flowers are so pretty.",
    reward: [B.PLANK, 6],
  },
  {
    id: "wood",
    anyOf: [B.LOG],
    count: 3,
    word: "wood",
    emoji: "🪵",
    ask: "Can you bring me three pieces of wood from a tree?",
    hint: "Punch a tree trunk until you have 3 wood, then come back.",
    thanks: "Wood! We can build so many things with wood.",
    reward: [B.PLANK, 8],
  },
  {
    id: "ladder",
    anyOf: [B.LADDER],
    count: 1,
    word: "ladder",
    emoji: "🪜",
    ask: "I want to climb! Can you make a ladder and bring it to me?",
    hint: "Open Make Things, use two planks to make a ladder, then come back.",
    thanks: "A ladder! Now I can climb up high. Thank you!",
    reward: [B.LADDER, 2],
  },
  {
    id: "lamp",
    anyOf: [B.LAMP],
    count: 1,
    word: "lamp",
    emoji: "💡",
    ask: "It gets dark at night. Can you make a camp lamp for me?",
    hint: "Dig for coal under the ground, then make a Camp Lamp with coal and planks.",
    thanks: "A lamp! The night will be bright and cozy now.",
    reward: [B.GLASS, 6],
  },
];

export const QUEST_KEY = "wc_quests_v1";

export interface QuestState {
  completed: string[];
  active: string | null;
}

export function emptyQuestState(): QuestState {
  return { completed: [], active: null };
}

export function loadQuestState(): QuestState {
  try {
    const raw = localStorage.getItem(QUEST_KEY);
    if (!raw) return emptyQuestState();
    const o = JSON.parse(raw) as Partial<QuestState>;
    const completed = Array.isArray(o.completed) ? o.completed.filter((id) => FETCH_QUESTS.some((q) => q.id === id)) : [];
    const active = typeof o.active === "string" && FETCH_QUESTS.some((q) => q.id === o.active) ? o.active : null;
    return { completed, active };
  } catch {
    return emptyQuestState();
  }
}

export function saveQuestState(s: QuestState): void {
  try {
    localStorage.setItem(QUEST_KEY, JSON.stringify(s));
  } catch {
    /* storage full/unavailable */
  }
}

export function resetQuestState(): void {
  try {
    localStorage.removeItem(QUEST_KEY);
  } catch {
    /* noop */
  }
}

export function questById(id: string | null): FetchQuest | null {
  if (!id) return null;
  return FETCH_QUESTS.find((q) => q.id === id) ?? null;
}

export function activeQuest(state: QuestState): FetchQuest | null {
  return questById(state.active);
}

export function nextQuest(state: QuestState): FetchQuest | null {
  return FETCH_QUESTS.find((q) => !state.completed.includes(q.id)) ?? null;
}

export function ownedFor(quest: FetchQuest, inv: Record<number, number>): number {
  return quest.anyOf.reduce((n, id) => n + (inv[id] ?? 0), 0);
}

export function canDeliver(quest: FetchQuest, inv: Record<number, number>): boolean {
  return ownedFor(quest, inv) >= quest.count;
}

/** Take the requested items from whichever matching stacks have them. */
export function takeQuestItems(quest: FetchQuest, inv: Record<number, number>): Record<number, number> {
  let left = quest.count;
  const next: Record<number, number> = { ...inv };
  for (const id of quest.anyOf) {
    const have = next[id] ?? 0;
    const take = Math.min(have, left);
    if (take > 0) {
      next[id] = have - take;
      left -= take;
    }
    if (left <= 0) break;
  }
  return next;
}

export function applyReward(inv: Record<number, number>, reward: [number, number]): Record<number, number> {
  const next = { ...inv };
  next[reward[0]] = (next[reward[0]] ?? 0) + reward[1];
  return next;
}

export function offerNext(state: QuestState): { state: QuestState; quest: FetchQuest | null } {
  const quest = nextQuest(state);
  if (!quest) return { state, quest: null };
  return { state: { ...state, active: quest.id }, quest };
}

export function completeActive(state: QuestState): QuestState {
  if (!state.active) return state;
  if (state.completed.includes(state.active)) return { ...state, active: null };
  return { completed: [...state.completed, state.active], active: null };
}
