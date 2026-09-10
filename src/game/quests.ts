// Friend fetch quests — a daily "bring me wood / flowers" job from the
// villager. Shared rules so Web and iOS score the same inventory, the same
// word, and the same reward. Pure data + functions: no renderer, no React.
import { B, BLOCK_NAME } from "./blocks";

export interface FetchQuest {
  id: string;
  word: string;
  emoji: string;
  blocks: number[];
  need: number;
  reward: [number, number];
  hint: string;
  ask: string;
  almost: string;
  thanks: string;
}

// Needs sit just above the starter kit so a kid must actually gather, not
// hand over what they spawned with. Flowers start at zero — best first hunt.
export const FETCH_QUESTS: FetchQuest[] = [
  {
    id: "flower",
    word: "flower",
    emoji: "🌼",
    blocks: [B.FLOWER_R, B.FLOWER_Y],
    need: 3,
    reward: [B.LAMP, 2],
    hint: "Look in the green grass!",
    ask: "Hi! Can you pick 3 flowers for me?",
    almost: "Pretty! I still need a few more flowers.",
    thanks: "You found flowers! They are so pretty. Thank you!",
  },
  {
    id: "wood",
    word: "wood",
    emoji: "🪵",
    blocks: [B.LOG],
    need: 12,
    reward: [B.PLANK, 8],
    hint: "Chop a tree!",
    ask: "Hi! I want to build. Can you bring me 12 wood?",
    almost: "Good wood! A little more, please.",
    thanks: "Wow, so much wood! We can build a house!",
  },
  {
    id: "sand",
    word: "sand",
    emoji: "🏖️",
    blocks: [B.SAND],
    need: 16,
    reward: [B.GLASS, 6],
    hint: "Walk to the beach!",
    ask: "Hi! Can you find 16 sand by the water?",
    almost: "Sandy hands! I need a bit more sand.",
    thanks: "Sand! Now I can make shiny glass!",
  },
  {
    id: "leaf",
    word: "leaf",
    emoji: "🍃",
    blocks: [B.LEAVES],
    need: 14,
    reward: [B.PLANK, 4],
    hint: "Punch the green top of a tree!",
    ask: "Hi! Can you bring me 14 leaves?",
    almost: "Nice and leafy! A few more, please.",
    thanks: "So many leaves! The trees said thank you too!",
  },
];

export function fetchQuestForDay(key: string): FetchQuest {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return FETCH_QUESTS[h % FETCH_QUESTS.length];
}

export function questById(id: string): FetchQuest | undefined {
  return FETCH_QUESTS.find((q) => q.id === id);
}

export function countHeld(inv: Record<number, number>, blocks: number[]): number {
  let n = 0;
  for (const id of blocks) n += inv[id] ?? 0;
  return n;
}

/** Remove `need` items, preferring earlier ids in `blocks`. */
export function takeHeld(inv: Record<number, number>, blocks: number[], need: number): Record<number, number> {
  const next: Record<number, number> = { ...inv };
  let left = need;
  for (const id of blocks) {
    const have = next[id] ?? 0;
    const take = Math.min(have, left);
    next[id] = have - take;
    left -= take;
    if (left <= 0) break;
  }
  return next;
}

export function giveHeld(inv: Record<number, number>, id: number, n: number): Record<number, number> {
  return { ...inv, [id]: (inv[id] ?? 0) + n };
}

export type FriendKind = "ask" | "almost" | "thanks" | "chat";

export interface FriendTalk {
  kind: FriendKind;
  text: string;
}

export function friendTalk(quest: FetchQuest, have: number, done: boolean): FriendTalk {
  if (done) return { kind: "chat", text: "" };
  if (have >= quest.need) return { kind: "thanks", text: quest.thanks };
  if (have > 0) return { kind: "almost", text: `${quest.almost} You have ${have}. I need ${quest.need}.` };
  return { kind: "ask", text: `${quest.ask} ${quest.hint}` };
}

export function rewardLabel(quest: FetchQuest): string {
  return `${quest.reward[1]} ${BLOCK_NAME[quest.reward[0]]}`;
}

export interface FetchState {
  id: string;
  done: boolean;
}

function fetchKey(day: string): string {
  return `wc_fetch_${day}`;
}

export function loadFetchState(day: string): FetchState {
  const fallback = fetchQuestForDay(day);
  try {
    const raw = localStorage.getItem(fetchKey(day));
    if (raw) {
      const o = JSON.parse(raw) as { id?: string; done?: boolean };
      if (o.id && questById(o.id)) return { id: o.id, done: !!o.done };
    }
  } catch {
    /* fallthrough */
  }
  return { id: fallback.id, done: false };
}

export function saveFetchState(day: string, state: FetchState): void {
  try {
    localStorage.setItem(fetchKey(day), JSON.stringify(state));
  } catch {
    /* storage full/unavailable */
  }
}

export function markFetchDone(day: string): FetchState {
  const st = loadFetchState(day);
  const next = { id: st.id, done: true };
  saveFetchState(day, next);
  return next;
}

export function todaysQuest(day: string): FetchQuest {
  const st = loadFetchState(day);
  return questById(st.id) ?? fetchQuestForDay(day);
}

export function isFetchDone(day: string): boolean {
  return loadFetchState(day).done;
}

export function clearFetchDays(): void {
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
