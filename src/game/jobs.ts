// Friend fetch jobs — a villager asks for something the child can find or craft.
// Completing a job teaches the English word by using it, not by pausing play.
import { B } from "./blocks";

export interface FriendJob {
  id: string;
  wantIds: number[];
  word: string;
  ask: string;
  thanks: string;
}

const KEY = "wc_jobs_v1";

/** First three gifts teach the core sandbox loop: pick, chop, craft. */
export const STARTER_JOBS: FriendJob[] = [
  {
    id: "flower",
    wantIds: [B.FLOWER_R, B.FLOWER_Y],
    word: "flower",
    ask: "Hi! Can you find a flower for me?",
    thanks: "A flower! Thank you!",
  },
  {
    id: "wood",
    wantIds: [B.LOG],
    word: "wood",
    ask: "I want to build. Can you bring me some wood?",
    thanks: "Wood! We can build!",
  },
  {
    id: "ladder",
    wantIds: [B.LADDER],
    word: "ladder",
    ask: "The cliff is too high. Can you make a ladder?",
    thanks: "A ladder! Up we go!",
  },
];

const WORD_BLOCKS: Record<string, number[]> = {
  flower: [B.FLOWER_R, B.FLOWER_Y],
  wood: [B.LOG],
  grass: [B.GRASS],
  dirt: [B.DIRT],
  sand: [B.SAND],
  rock: [B.STONE, B.COBBLE],
  leaf: [B.LEAVES],
  gold: [B.GOLD, B.GOLDORE],
  lamp: [B.LAMP],
  ladder: [B.LADDER],
};

export interface JobProgress {
  done: string[];
  gifts: number;
}

export function emptyJobProgress(): JobProgress {
  return { done: [], gifts: 0 };
}

export function loadJobProgress(): JobProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyJobProgress();
    const o = JSON.parse(raw) as Partial<JobProgress>;
    return { done: Array.isArray(o.done) ? o.done : [], gifts: typeof o.gifts === "number" ? o.gifts : 0 };
  } catch {
    return emptyJobProgress();
  }
}

export function saveJobProgress(p: JobProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

export function jobForWord(word: string): FriendJob | null {
  const ids = WORD_BLOCKS[word];
  if (!ids) return null;
  return {
    id: `word-${word}`,
    wantIds: ids,
    word,
    ask: `Hi! Can you find ${article(word)} ${word} for me?`,
    thanks: `A ${word}! Thank you!`,
  };
}

/** Next unfinished job: starter loop first, then leftover daily words that map to blocks. */
export function pickJob(done: string[], todayWords: string[]): FriendJob | null {
  for (const j of STARTER_JOBS) {
    if (!done.includes(j.id)) return j;
  }
  for (const w of todayWords) {
    const j = jobForWord(w);
    if (j && !done.includes(j.id)) return j;
  }
  return null;
}

export function activeJob(todayWords: string[]): FriendJob | null {
  return pickJob(loadJobProgress().done, todayWords);
}

export function completeJob(id: string): JobProgress {
  const p = loadJobProgress();
  if (!p.done.includes(id)) p.done.push(id);
  p.gifts += 1;
  saveJobProgress(p);
  return p;
}

export function jobMatches(job: FriendJob, blockId: number): boolean {
  return job.wantIds.includes(blockId);
}

export function resetJobs(): void {
  saveJobProgress(emptyJobProgress());
}
