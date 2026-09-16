// Friend jobs — a short fetch/craft chain the villager asks for.
//
// Learning sits inside play: the friend names the thing, the child finds or
// crafts it, walking back with it is the "I understood" moment. No quiz
// screen is required to finish a job.
import { B } from "./blocks";

export interface FriendJob {
  id: string;
  /** English word the job teaches */
  word: string;
  ask: string;
  thanks: string;
  hint: string;
  /** any of these block ids count toward the need */
  anyOf: number[];
  count: number;
  /** extra blocks the friend gives back, if any */
  reward?: [number, number];
}

export const FRIEND_JOBS: FriendJob[] = [
  {
    id: "flower",
    word: "flower",
    ask: "Hi! Could you pick me a flower?",
    thanks: "A flower! Thank you, friend!",
    hint: "Find a flower and pick it.",
    anyOf: [B.FLOWER_R, B.FLOWER_Y],
    count: 1,
  },
  {
    id: "wood",
    word: "wood",
    ask: "I want to build. Could you bring me some wood?",
    thanks: "Wood! We can build a house!",
    hint: "Chop a tree to get wood.",
    anyOf: [B.LOG],
    count: 3,
  },
  {
    id: "ladder",
    word: "ladder",
    ask: "The hill is tall. Can you craft me a ladder?",
    thanks: "A ladder! You are a kind friend.",
    hint: "Open Craft and make a ladder from planks.",
    anyOf: [B.LADDER],
    count: 1,
    reward: [B.LAMP, 2],
  },
];

const KEY = "wc_quests_v1";

export interface QuestSave {
  done: string[];
}

function defaults(): QuestSave {
  return { done: [] };
}

export function loadQuests(): QuestSave {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const o = JSON.parse(raw) as { done?: string[] };
    return { done: Array.isArray(o.done) ? o.done.filter((id) => typeof id === "string") : [] };
  } catch {
    return defaults();
  }
}

export function saveQuests(q: QuestSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ done: q.done }));
  } catch {
    /* storage full/unavailable */
  }
}

export function resetFriendJobs(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export function currentFriendJob(q: QuestSave = loadQuests()): FriendJob | null {
  return FRIEND_JOBS.find((j) => !q.done.includes(j.id)) ?? null;
}

export function countNeed(inv: Record<number, number>, job: FriendJob): number {
  return job.anyOf.reduce((s, id) => s + (inv[id] ?? 0), 0);
}

export function canDeliver(inv: Record<number, number>, job: FriendJob): boolean {
  return countNeed(inv, job) >= job.count;
}

/** Remove `job.count` matching items. Returns a new bag, or null if short. */
export function takeNeed(inv: Record<number, number>, job: FriendJob): Record<number, number> | null {
  if (!canDeliver(inv, job)) return null;
  const next: Record<number, number> = {};
  for (const [k, n] of Object.entries(inv)) {
    const id = Number(k);
    if (n > 0) next[id] = n;
  }
  let left = job.count;
  for (const id of job.anyOf) {
    const have = next[id] ?? 0;
    const k = Math.min(have, left);
    if (k > 0) {
      next[id] = have - k;
      if (next[id] <= 0) delete next[id];
      left -= k;
    }
    if (left <= 0) break;
  }
  return next;
}

export interface Delivery {
  job: FriendJob;
  inv: Record<number, number>;
  next: FriendJob | null;
  finished: boolean;
}

/** If the bag has what the current job needs, take it and mark the job done. */
export function tryDeliver(inv: Record<number, number>, q: QuestSave = loadQuests()): Delivery | null {
  const job = currentFriendJob(q);
  if (!job) return null;
  const taken = takeNeed(inv, job);
  if (!taken) return null;
  let bag = taken;
  if (job.reward) {
    const [id, n] = job.reward;
    bag = { ...bag, [id]: (bag[id] ?? 0) + n };
  }
  const done = [...q.done, job.id];
  saveQuests({ done });
  const next = currentFriendJob({ done });
  return { job, inv: bag, next, finished: next === null };
}
