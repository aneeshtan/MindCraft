// Friend fetch jobs — learning by helping someone in the world, not by a quiz.
import { B } from "./blocks";
export { B, isRayTarget } from "./blocks";

export interface FriendJob {
  id: string;
  word: string;
  emoji: string;
  /** Short HUD line, e.g. "Bring a flower" */
  short: string;
  ask: string;
  hint: string;
  thanks: string;
  /** Any of these block ids counts (red or yellow flower, etc.). */
  needAny: number[];
  needCount: number;
  reward: [number, number];
  rewardName: string;
}

export const FRIEND_JOBS: FriendJob[] = [
  {
    id: "flower",
    word: "flower",
    emoji: "🌼",
    short: "Bring a flower",
    ask: "Hi friend! Can you pick me a flower?",
    hint: "Look for a little flower in the grass, then come back.",
    thanks: "A flower! You are a kind friend!",
    needAny: [B.FLOWER_R, B.FLOWER_Y],
    needCount: 1,
    reward: [B.PLANK, 4],
    rewardName: "planks",
  },
  {
    id: "wood",
    word: "wood",
    emoji: "🪵",
    short: "Bring wood",
    ask: "I want to build. Can you chop a tree and bring me wood?",
    hint: "Punch a tree trunk until wood pops into your bag.",
    thanks: "Wood! We can build so much now!",
    needAny: [B.LOG],
    needCount: 1,
    reward: [B.GLASS, 2],
    rewardName: "glass",
  },
  {
    id: "ladder",
    word: "climb",
    emoji: "🪜",
    short: "Bring a ladder",
    ask: "I want to climb! Can you craft a ladder for me?",
    hint: "Open the hammer, turn planks into a ladder, then come back.",
    thanks: "A ladder! I can climb up high!",
    needAny: [B.LADDER],
    needCount: 1,
    reward: [B.COBBLE, 4],
    rewardName: "cobblestone",
  },
  {
    id: "lamp",
    word: "lamp",
    emoji: "💡",
    short: "Bring a Star Lamp",
    ask: "Night is dark. Can you bring me a bright Star Lamp?",
    hint: "Find a shiny gem in a cave, craft a Star Lamp, then come back.",
    thanks: "A bright lamp! Our camp feels cozy now.",
    needAny: [B.LAMP],
    needCount: 1,
    reward: [B.GOLD, 1],
    rewardName: "Golden Block",
  },
];

export const QUEST_KEY = "wc_friend_jobs_v1";

export interface FriendQuestState {
  index: number;
  delivered: string[];
}

export function emptyFriendQuest(): FriendQuestState {
  return { index: 0, delivered: [] };
}

export function loadFriendQuest(): FriendQuestState {
  try {
    const raw = localStorage.getItem(QUEST_KEY);
    if (!raw) return emptyFriendQuest();
    const o = JSON.parse(raw) as Partial<FriendQuestState>;
    const delivered = Array.isArray(o.delivered) ? o.delivered.filter((id) => typeof id === "string") : [];
    const index = Math.min(FRIEND_JOBS.length, Math.max(0, Number(o.index) || delivered.length));
    return { index, delivered };
  } catch {
    return emptyFriendQuest();
  }
}

export function saveFriendQuest(s: FriendQuestState): void {
  try {
    localStorage.setItem(QUEST_KEY, JSON.stringify(s));
  } catch {
    /* storage full/unavailable */
  }
}

export function resetFriendQuest(): void {
  try {
    localStorage.removeItem(QUEST_KEY);
  } catch {
    /* noop */
  }
}

export function currentFriendJob(state: FriendQuestState = loadFriendQuest()): FriendJob | null {
  return FRIEND_JOBS[state.index] ?? null;
}

export function countHeld(job: FriendJob, inv: Record<number, number>): number {
  return job.needAny.reduce((n, id) => n + (inv[id] ?? 0), 0);
}

export function canDeliver(job: FriendJob, inv: Record<number, number>): boolean {
  return countHeld(job, inv) >= job.needCount;
}

/** Which stacks to remove if the child hands the job in. Does not mutate `inv`. */
export function takeNeeds(job: FriendJob, inv: Record<number, number>): [number, number][] {
  let remain = job.needCount;
  const out: [number, number][] = [];
  for (const id of job.needAny) {
    if (remain <= 0) break;
    const have = inv[id] ?? 0;
    const n = Math.min(have, remain);
    if (n > 0) {
      out.push([id, n]);
      remain -= n;
    }
  }
  return remain > 0 ? [] : out;
}

export interface TalkResult {
  line: string;
  delivered: boolean;
  job: FriendJob | null;
  next: FriendJob | null;
  took: [number, number][];
  reward: [number, number] | null;
  allDone: boolean;
}

/**
 * One chat with the world friend: greet, remind, or take the item they asked for.
 * Mutates persisted quest state only when something is actually delivered.
 */
export function talkToFriend(inv: Record<number, number>, state: FriendQuestState = loadFriendQuest()): TalkResult {
  const job = FRIEND_JOBS[state.index] ?? null;
  if (!job) {
    return {
      line: "You helped me so much! Let's keep playing!",
      delivered: false,
      job: null,
      next: null,
      took: [],
      reward: null,
      allDone: true,
    };
  }
  if (canDeliver(job, inv)) {
    const took = takeNeeds(job, inv);
    const nextState: FriendQuestState = {
      index: state.index + 1,
      delivered: [...state.delivered, job.id],
    };
    saveFriendQuest(nextState);
    const next = FRIEND_JOBS[nextState.index] ?? null;
    const line = next ? `${job.thanks} ${next.ask}` : `${job.thanks} You are my best helper!`;
    return {
      line,
      delivered: true,
      job,
      next,
      took,
      reward: job.reward,
      allDone: !next,
    };
  }
  return {
    line: `${job.ask} ${job.hint}`,
    delivered: false,
    job,
    next: job,
    took: [],
    reward: null,
    allDone: false,
  };
}
