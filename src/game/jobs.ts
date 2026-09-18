// Friend fetch jobs — the village friend asks for things you can find, pick,
// or craft. Completing a job is the gameplay; the English word is spoken and
// shown along the way, so learning rides inside the sandbox rather than
// pausing it for a worksheet.
import { B } from "./blocks";

export interface FriendJob {
  id: string;
  word: string;
  emoji: string;
  wants: number[];
  count: number;
  gift: [number, number];
  ask: string;
  remind: string;
  thanks: string;
}

export interface JobProgress {
  done: string[];
  active: string | null;
}

const KEY = "wc_jobs_v1";

/** First three jobs teach explore → collect → craft, in that order. */
export const STARTER_IDS = ["flower", "wood", "ladder"] as const;

export const JOBS: FriendJob[] = [
  {
    id: "flower",
    word: "flower",
    emoji: "🌼",
    wants: [B.FLOWER_R, B.FLOWER_Y],
    count: 1,
    gift: [B.COBBLE, 8],
    ask: "Hi! Can you find a flower for me?",
    remind: "A flower is a pretty plant. Look in the grass!",
    thanks: "A flower! Thank you!",
  },
  {
    id: "wood",
    word: "wood",
    emoji: "🪵",
    wants: [B.LOG],
    count: 1,
    gift: [B.GLASS, 4],
    ask: "Can you bring me wood from a tree?",
    remind: "Break a tree trunk to get wood!",
    thanks: "Wood! Thank you!",
  },
  {
    id: "ladder",
    word: "ladder",
    emoji: "🪜",
    wants: [B.LADDER],
    count: 1,
    gift: [B.LAMP, 1],
    ask: "Can you make me a ladder? Craft one from planks!",
    remind: "Open the hammer button. Craft a ladder from planks!",
    thanks: "A ladder! Now I can climb!",
  },
  {
    id: "rock",
    word: "rock",
    emoji: "🪨",
    wants: [B.STONE, B.COBBLE],
    count: 2,
    gift: [B.BRICK, 4],
    ask: "Can you find two rocks for me?",
    remind: "Break stone in the ground or a hill!",
    thanks: "Rocks! So hard and strong!",
  },
  {
    id: "sand",
    word: "sand",
    emoji: "🏖️",
    wants: [B.SAND],
    count: 2,
    gift: [B.GLASS, 4],
    ask: "Can you bring me sand from the beach?",
    remind: "Sand is the yellow ground by the water!",
    thanks: "Sand! It feels soft!",
  },
  {
    id: "dirt",
    word: "dirt",
    emoji: "🟤",
    wants: [B.DIRT],
    count: 2,
    gift: [B.GRASS, 8],
    ask: "Can you bring me some dirt?",
    remind: "Dirt is under the grass. Dig down!",
    thanks: "Dirt! Good for planting!",
  },
  {
    id: "snow",
    word: "snow",
    emoji: "❄️",
    wants: [B.SNOW],
    count: 1,
    gift: [B.LEAVES, 8],
    ask: "Can you find snow on a cold hill?",
    remind: "Snow is white and cold. Look for white ground!",
    thanks: "Snow! So cold and white!",
  },
  {
    id: "gold",
    word: "gold",
    emoji: "🥇",
    wants: [B.GOLDORE, B.GOLD],
    count: 1,
    gift: [B.GOLD, 1],
    ask: "Can you dig up shiny gold for me?",
    remind: "Gold hides in caves, deep down!",
    thanks: "Gold! It shines so bright!",
  },
];

const CHAT: string[] = [
  "Hi! Let's explore together!",
  "Say a word and I'll make fireworks!",
  "Glowing chests hide word treasure!",
  "Build me a house! I love blocks!",
  "Zombies are scared of the sun. Silly, right?",
];

export function emptyJobs(): JobProgress {
  return { done: [], active: null };
}

export function loadJobs(): JobProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyJobs();
    const o = JSON.parse(raw) as Partial<JobProgress>;
    return {
      done: Array.isArray(o.done) ? o.done.filter((id) => typeof id === "string") : [],
      active: typeof o.active === "string" ? o.active : null,
    };
  } catch {
    return emptyJobs();
  }
}

export function saveJobs(p: JobProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage full/unavailable */
  }
}

export function resetJobs(): void {
  saveJobs(emptyJobs());
}

export function jobById(id: string | null | undefined): FriendJob | null {
  if (!id) return null;
  return JOBS.find((j) => j.id === id) ?? null;
}

export function countHave(inv: Record<number, number>, wants: number[]): number {
  let n = 0;
  for (const id of wants) n += inv[id] ?? 0;
  return n;
}

/** Vocab spoken on first pickup — only for blocks that teach a word, not grass spam. */
export function spokenNameForBlock(id: number): string | undefined {
  switch (id) {
    case B.FLOWER_R:
    case B.FLOWER_Y:
      return "flower";
    case B.LOG:
      return "wood";
    case B.LEAVES:
      return "leaf";
    case B.LADDER:
      return "ladder";
    case B.SAND:
      return "sand";
    case B.SNOW:
      return "snow";
    case B.DIRT:
      return "dirt";
    case B.STONE:
    case B.COBBLE:
      return "rock";
    case B.GOLDORE:
    case B.GOLD:
      return "gold";
    case B.LAMP:
      return "lamp";
    case B.WATER:
      return "water";
    default:
      return undefined;
  }
}

/**
 * Next job: starter chain first, then leftover jobs whose word the child has
 * not learned yet, then anything still unused.
 */
export function pickNext(progress: JobProgress, learned: string[]): FriendJob | null {
  const leftover = JOBS.filter((j) => !progress.done.includes(j.id));
  for (const id of STARTER_IDS) {
    const j = leftover.find((x) => x.id === id);
    if (j) return j;
  }
  const unlearned = leftover.filter((j) => !learned.includes(j.word));
  const pool = unlearned.length ? unlearned : leftover;
  return pool[0] ?? null;
}

export type TalkKind = "assign" | "remind" | "complete" | "chat";

export interface TalkResult {
  kind: TalkKind;
  progress: JobProgress;
  line: string;
  job: FriendJob | null;
  next: FriendJob | null;
}

export function applyTalk(progress: JobProgress, inv: Record<number, number>, learned: string[], chatTick = 0): TalkResult {
  const active = jobById(progress.active);
  if (active) {
    if (countHave(inv, active.wants) >= active.count) {
      const done: JobProgress = { done: [...progress.done, active.id], active: null };
      const next = pickNext(done, learned);
      const assigned: JobProgress = { ...done, active: next?.id ?? null };
      const line = next ? `${active.thanks} ${next.ask}` : `${active.thanks} You are a great friend!`;
      return { kind: "complete", progress: assigned, line, job: active, next };
    }
    return { kind: "remind", progress, line: active.remind, job: active, next: null };
  }
  const job = pickNext(progress, learned);
  if (!job) {
    return { kind: "chat", progress, line: CHAT[Math.abs(chatTick) % CHAT.length], job: null, next: null };
  }
  return {
    kind: "assign",
    progress: { ...progress, active: job.id },
    line: job.ask,
    job,
    next: null,
  };
}
