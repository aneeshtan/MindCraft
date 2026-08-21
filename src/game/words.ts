// Vocabulary system — fully data-driven. Add words/sentences here, no engine changes needed.
import { seededShuffle } from "./noise";

export interface VocabWord {
  w: string;
  emoji: string;
  level: 1 | 2 | 3;
  anchor?: string; // matches a real object in the game world for discovery events
}

export const WORDS: VocabWord[] = [
  // Level 1 — concrete nouns, many anchored to real world objects
  { w: "tree", emoji: "🌳", level: 1, anchor: "tree" },
  { w: "sun", emoji: "☀️", level: 1, anchor: "sun" },
  { w: "moon", emoji: "🌙", level: 1, anchor: "moon" },
  { w: "water", emoji: "💧", level: 1, anchor: "water" },
  { w: "house", emoji: "🏠", level: 1, anchor: "house" },
  { w: "rock", emoji: "🪨", level: 1, anchor: "rock" },
  { w: "flower", emoji: "🌼", level: 1, anchor: "flower" },
  { w: "sand", emoji: "🏖️", level: 1, anchor: "sand" },
  { w: "grass", emoji: "🌿", level: 1, anchor: "grass" },
  { w: "star", emoji: "⭐", level: 1, anchor: "star" },
  { w: "dog", emoji: "🐶", level: 1 },
  { w: "cat", emoji: "🐱", level: 1 },
  { w: "apple", emoji: "🍎", level: 1 },
  { w: "fish", emoji: "🐟", level: 1 },
  { w: "bird", emoji: "🐦", level: 1 },
  { w: "bed", emoji: "🛏️", level: 1 },
  { w: "door", emoji: "🚪", level: 1 },
  // Level 2 — colors, numbers, animals, actions
  { w: "red", emoji: "🟥", level: 2 },
  { w: "blue", emoji: "🟦", level: 2, anchor: "water" },
  { w: "green", emoji: "🟩", level: 2, anchor: "grass" },
  { w: "yellow", emoji: "🟨", level: 2, anchor: "sun" },
  { w: "one", emoji: "1️⃣", level: 2 },
  { w: "two", emoji: "2️⃣", level: 2 },
  { w: "three", emoji: "3️⃣", level: 2 },
  { w: "run", emoji: "🏃", level: 2 },
  { w: "jump", emoji: "🦘", level: 2 },
  { w: "eat", emoji: "😋", level: 2 },
  { w: "drink", emoji: "🥤", level: 2, anchor: "water" },
  { w: "sleep", emoji: "😴", level: 2 },
  { w: "pig", emoji: "🐷", level: 2, anchor: "pig" },
  { w: "sheep", emoji: "🐑", level: 2, anchor: "sheep" },
  { w: "chicken", emoji: "🐔", level: 2, anchor: "chicken" },
  // Level 3 — short combinations
  { w: "red apple", emoji: "🍎", level: 3 },
  { w: "big tree", emoji: "🌳", level: 3, anchor: "tree" },
  { w: "blue water", emoji: "💧", level: 3, anchor: "water" },
  { w: "small house", emoji: "🏠", level: 3, anchor: "house" },
  { w: "yellow sun", emoji: "☀️", level: 3, anchor: "sun" },
  { w: "three fish", emoji: "🐟", level: 3 },
];

export interface SentenceDef {
  s: string;
  emoji: string;
}

export const SENTENCES: SentenceDef[] = [
  { s: "I see a tree.", emoji: "🌳" },
  { s: "The sun is yellow.", emoji: "☀️" },
  { s: "I see the moon.", emoji: "🌙" },
  { s: "This is my house.", emoji: "🏠" },
  { s: "The apple is red.", emoji: "🍎" },
  { s: "The water is blue.", emoji: "💧" },
  { s: "I see three fish.", emoji: "🐟" },
  { s: "The flower is small.", emoji: "🌼" },
];

export interface WordProgress {
  first: string;
  attempts: number;
  success: number;
  last: string;
  mastery: number; // 0..3
}

export interface Settings {
  friendly: boolean;
  zombies: boolean;
  dayLen: number; // minutes per full cycle
  tolerance: number; // 0 generous .. 2 strict
  playLimit: number; // minutes per day, 0 = off
  difficulty: number; // 0 = auto
  quality: number; // 0 low, 1 med, 2 high
}

export interface Stats {
  learned: string[];
  spoken: number;
  sentences: number;
  chests: number;
  days: string[];
  profile: Record<string, WordProgress>;
  unlocked: string[];
  claimed: string[];
  playSec: Record<string, number>;
  settings: Settings;
}

const KEY = "wc_words_v3";

export const DEFAULT_SETTINGS: Settings = {
  friendly: true,
  zombies: true,
  dayLen: 20,
  tolerance: 0,
  playLimit: 0,
  difficulty: 0,
  quality: 1,
};

function defaults(): Stats {
  return {
    learned: [],
    spoken: 0,
    sentences: 0,
    chests: 0,
    days: [],
    profile: {},
    unlocked: [],
    claimed: [],
    playSec: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadStats(): Stats {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const o = JSON.parse(raw);
    const d = defaults();
    return { ...d, ...o, settings: { ...d.settings, ...(o.settings ?? {}) } };
  } catch {
    return defaults();
  }
}

export function saveStats(s: Stats): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full/unavailable */
  }
}

export function getStats(): Stats {
  return loadStats();
}

export function resetProgress(): void {
  const s = loadStats();
  const fresh = defaults();
  fresh.settings = s.settings;
  saveStats(fresh);
}

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function masteryOf(p: WordProgress | undefined): number {
  if (!p || p.success < 1) return 0;
  if (p.success >= 6) return 3;
  if (p.success >= 3) return 2;
  return 1;
}

function dueInterval(mastery: number): number {
  return [1, 2, 4, 7][mastery] ?? 7;
}

function daysBetween(a: string, b: string): number {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  const da = new Date(pa[0], pa[1] - 1, pa[2]).getTime();
  const db = new Date(pb[0], pb[1] - 1, pb[2]).getTime();
  return Math.round((db - da) / 86400000);
}

export function difficultyFor(s: Stats): number {
  if (s.settings.difficulty > 0) return Math.min(3, s.settings.difficulty);
  return Math.min(3, 1 + Math.floor(s.learned.length / 12));
}

// ---------- daily lesson ----------
export interface DailyWord {
  word: VocabWord;
  isNew: boolean;
  done: boolean;
}

export interface TodaySet {
  key: string;
  words: DailyWord[];
  sentence: SentenceDef;
  sentenceDone: boolean;
}

export function getTodaySet(): TodaySet {
  const s = loadStats();
  const key = todayKey();
  const level = difficultyFor(s);
  const pool = seededShuffle(WORDS.filter((w) => w.level <= level), key);
  const fresh = pool.filter((w) => !s.learned.includes(w.w));
  const day = s.days.includes(key);
  const newWords = fresh.slice(0, 5);
  const words: DailyWord[] = newWords.map((w) => ({ word: w, isNew: true, done: false }));
  if (words.length < 5) {
    const backfill = pool.filter((w) => s.learned.includes(w.w)).slice(0, 5 - words.length);
    backfill.forEach((w) => words.push({ word: w, isNew: false, done: false }));
  }
  // spaced repetition: 2 review words that are due
  const review = seededShuffle(
    s.learned.filter((w) => {
      const p = s.profile[w];
      if (!p) return true;
      return daysBetween(p.last, key) >= dueInterval(masteryOf(p));
    }),
    key + "-rev"
  )
    .filter((w) => !words.some((d) => d.word.w === w))
    .slice(0, 2);
  review.forEach((w) => {
    const vw = WORDS.find((x) => x.w === w);
    if (vw) words.push({ word: vw, isNew: false, done: false });
  });

  // restore today's progress flags
  const flagsKey = `wc_day_${key}`;
  try {
    const raw = localStorage.getItem(flagsKey);
    if (raw) {
      const o = JSON.parse(raw) as { flags: Record<string, boolean>; sentence: boolean };
      words.forEach((d) => (d.done = !!o.flags[d.word.w]));
      return { key, words, sentence: sentenceFor(key), sentenceDone: !!o.sentence };
    }
  } catch {
    /* fallthrough */
  }
  void day;
  return { key, words, sentence: sentenceFor(key), sentenceDone: false };
}

function sentenceFor(key: string): SentenceDef {
  const order = seededShuffle(SENTENCES, key + "-sent");
  return order[0];
}

function saveDayFlags(t: TodaySet): void {
  try {
    localStorage.setItem(
      `wc_day_${t.key}`,
      JSON.stringify({
        flags: Object.fromEntries(t.words.map((d) => [d.word.w, d.done])),
        sentence: t.sentenceDone,
      })
    );
  } catch {
    /* noop */
  }
}

export function recordWord(word: string, ok: boolean, isNewToday: boolean): Stats {
  const s = loadStats();
  const key = todayKey();
  const p = s.profile[word] ?? { first: key, attempts: 0, success: 0, last: key, mastery: 0 };
  p.attempts += 1;
  if (ok) {
    p.success += 1;
    p.mastery = masteryOf({ ...p });
    s.spoken += 1;
    if (!s.learned.includes(word)) s.learned.push(word);
    if (!s.days.includes(key)) s.days.push(key);
  }
  p.last = key;
  s.profile[word] = p;
  if (ok && isNewToday) {
    const t = getTodaySet();
    const dw = t.words.find((d) => d.word.w === word);
    if (dw) {
      dw.done = true;
      saveDayFlags(t);
    }
  }
  saveStats(s);
  return s;
}

export function recordSentence(): Stats {
  const s = loadStats();
  const key = todayKey();
  s.sentences += 1;
  if (!s.days.includes(key)) s.days.push(key);
  const t = getTodaySet();
  t.sentenceDone = true;
  saveDayFlags(t);
  saveStats(s);
  return s;
}

export function addChestOpened(): Stats {
  const s = loadStats();
  s.chests += 1;
  saveStats(s);
  return s;
}

export function addPlaySeconds(sec: number): void {
  if (sec <= 0) return;
  const s = loadStats();
  const key = todayKey();
  s.playSec[key] = (s.playSec[key] ?? 0) + Math.round(sec);
  saveStats(s);
}

export function playSecToday(s: Stats): number {
  return s.playSec[todayKey()] ?? 0;
}

// ---------- achievements (rewards change gameplay, not just badges) ----------
export interface Achievement {
  id: string;
  name: string;
  desc: string;
  icon: string;
  reward: string; // trail | gold | lamp | pet | crystal | diamond | fireworks
  rewardName: string;
  check: (s: Stats) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first_word", name: "First Word", desc: "Say your very first word", icon: "star", reward: "trail", rewardName: "Sparkle Trail", check: (s) => s.spoken >= 1 },
  { id: "word_explorer", name: "Word Explorer", desc: "Learn 5 words", icon: "book", reward: "gold", rewardName: "Golden Block", check: (s) => s.learned.length >= 5 },
  { id: "super_speaker", name: "Super Speaker", desc: "Say 10 words correctly", icon: "mic", reward: "lamp", rewardName: "Star Lamp", check: (s) => s.spoken >= 10 },
  { id: "word_builder", name: "Word Builder", desc: "Learn 25 words", icon: "hammer", reward: "pet", rewardName: "Bunny Buddy pet", check: (s) => s.learned.length >= 25 },
  { id: "vocab_hero", name: "Vocabulary Hero", desc: "Learn 50 words", icon: "gem", reward: "crystal", rewardName: "Crystal Block", check: (s) => s.learned.length >= 50 },
  { id: "word_master", name: "Word Master", desc: "Learn 100 words", icon: "trophy", reward: "diamond", rewardName: "Diamond Block", check: (s) => s.learned.length >= 100 },
  { id: "sentence_starter", name: "Sentence Starter", desc: "Say your first sentence", icon: "star", reward: "fireworks", rewardName: "Fireworks Show", check: (s) => s.sentences >= 1 },
  { id: "great_speaker", name: "Great Speaker", desc: "Say 10 sentences", icon: "mic", reward: "crystal", rewardName: "Crystal Block", check: (s) => s.sentences >= 10 },
  { id: "seven_day", name: "Seven-Day Explorer", desc: "Practice on 7 different days", icon: "sun", reward: "diamond", rewardName: "Diamond Block", check: (s) => s.days.length >= 7 },
  { id: "chest_finder", name: "Treasure Talker", desc: "Open a Word Chest", icon: "chest", reward: "fireworks", rewardName: "Fireworks Show", check: (s) => s.chests >= 1 },
];

export function findNewAchievements(s: Stats): Achievement[] {
  return ACHIEVEMENTS.filter((a) => !s.unlocked.includes(a.id) && a.check(s));
}

export const REWARD_LABELS: Record<string, string> = {
  trail: "Sparkle Trail",
  gold: "Golden Block",
  lamp: "Star Lamp",
  pet: "Bunny Buddy",
  crystal: "Crystal Block",
  diamond: "Diamond Block",
  fireworks: "Fireworks Show",
};
