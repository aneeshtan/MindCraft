// Vocabulary system — fully data-driven. Add words/sentences here, no engine changes needed.
import { seededShuffle } from "./noise";

export interface VocabWord {
  w: string;
  emoji: string;
  level: 1 | 2 | 3;
  anchor?: string; // matches a real object in the game world for discovery events
}

export const WORDS: VocabWord[] = [
  // ---- Level 1 — concrete nouns, many anchored to real things in the world ----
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
  { w: "sky", emoji: "🌤️", level: 1, anchor: "sky" },
  { w: "cloud", emoji: "☁️", level: 1, anchor: "cloud" },
  { w: "rain", emoji: "🌧️", level: 1, anchor: "rain" },
  { w: "snow", emoji: "❄️", level: 1, anchor: "snow" },
  { w: "wood", emoji: "🪵", level: 1, anchor: "wood" },
  { w: "planks", emoji: "🪵", level: 1 },
  { w: "glass", emoji: "🪟", level: 1 },
  { w: "leaf", emoji: "🍃", level: 1, anchor: "leaf" },
  { w: "dirt", emoji: "🟤", level: 1, anchor: "dirt" },
  { w: "cave", emoji: "🕳️", level: 1, anchor: "cave" },
  { w: "box", emoji: "📦", level: 1, anchor: "box" },
  { w: "lamp", emoji: "💡", level: 1, anchor: "lamp" },
  { w: "gold", emoji: "🥇", level: 1, anchor: "gold" },
  { w: "friend", emoji: "🧑‍🌾", level: 1, anchor: "friend" },
  // animals
  { w: "dog", emoji: "🐶", level: 1 },
  { w: "cat", emoji: "🐱", level: 1 },
  { w: "fish", emoji: "🐟", level: 1 },
  { w: "bird", emoji: "🐦", level: 1 },
  { w: "cow", emoji: "🐮", level: 1 },
  { w: "duck", emoji: "🦆", level: 1 },
  { w: "frog", emoji: "🐸", level: 1 },
  { w: "bee", emoji: "🐝", level: 1 },
  { w: "bear", emoji: "🐻", level: 1 },
  { w: "horse", emoji: "🐴", level: 1 },
  { w: "mouse", emoji: "🐭", level: 1 },
  { w: "bunny", emoji: "🐰", level: 1, anchor: "bunny" },
  // food
  { w: "apple", emoji: "🍎", level: 1 },
  { w: "cake", emoji: "🍰", level: 1 },
  { w: "milk", emoji: "🥛", level: 1 },
  { w: "egg", emoji: "🥚", level: 1 },
  { w: "bread", emoji: "🍞", level: 1 },
  { w: "banana", emoji: "🍌", level: 1 },
  { w: "corn", emoji: "🌽", level: 1 },
  { w: "soup", emoji: "🍲", level: 1 },
  // home
  { w: "bed", emoji: "🛏️", level: 1 },
  { w: "door", emoji: "🚪", level: 1 },
  { w: "cup", emoji: "🥤", level: 1 },
  { w: "book", emoji: "📖", level: 1 },
  { w: "ball", emoji: "⚽", level: 1 },
  { w: "hat", emoji: "🎩", level: 1 },
  { w: "shoe", emoji: "👟", level: 1 },
  { w: "sock", emoji: "🧦", level: 1 },
  { w: "key", emoji: "🔑", level: 1 },
  { w: "chair", emoji: "🪑", level: 1 },
  { w: "spoon", emoji: "🥄", level: 1 },
  { w: "clock", emoji: "🕐", level: 1 },
  // getting around
  { w: "car", emoji: "🚗", level: 1 },
  { w: "bus", emoji: "🚌", level: 1 },
  { w: "boat", emoji: "⛵", level: 1 },
  { w: "train", emoji: "🚂", level: 1 },
  { w: "plane", emoji: "✈️", level: 1 },
  // body
  { w: "hand", emoji: "✋", level: 1 },
  { w: "foot", emoji: "🦶", level: 1 },
  { w: "eye", emoji: "👁️", level: 1 },
  { w: "nose", emoji: "👃", level: 1 },
  { w: "hair", emoji: "💇", level: 1 },
  // shapes
  { w: "circle", emoji: "⭕", level: 1 },
  { w: "square", emoji: "🔲", level: 1 },
  { w: "triangle", emoji: "🔺", level: 1 },
  { w: "heart", emoji: "❤️", level: 1 },

  // ---- Level 2 — colors, numbers, actions, describing words ----
  { w: "red", emoji: "🟥", level: 2 },
  { w: "blue", emoji: "🟦", level: 2, anchor: "water" },
  { w: "green", emoji: "🟩", level: 2, anchor: "grass" },
  { w: "yellow", emoji: "🟨", level: 2, anchor: "sun" },
  { w: "orange", emoji: "🟧", level: 2 },
  { w: "purple", emoji: "🟪", level: 2 },
  { w: "pink", emoji: "🌸", level: 2 },
  { w: "brown", emoji: "🟫", level: 2, anchor: "dirt" },
  { w: "black", emoji: "⬛", level: 2, anchor: "night" },
  { w: "white", emoji: "⬜", level: 2, anchor: "snow" },
  { w: "one", emoji: "1️⃣", level: 2 },
  { w: "two", emoji: "2️⃣", level: 2 },
  { w: "three", emoji: "3️⃣", level: 2 },
  { w: "four", emoji: "4️⃣", level: 2 },
  { w: "five", emoji: "5️⃣", level: 2 },
  { w: "six", emoji: "6️⃣", level: 2 },
  { w: "seven", emoji: "7️⃣", level: 2 },
  { w: "eight", emoji: "8️⃣", level: 2 },
  { w: "nine", emoji: "9️⃣", level: 2 },
  { w: "ten", emoji: "🔟", level: 2 },
  // actions
  { w: "run", emoji: "🏃", level: 2 },
  { w: "jump", emoji: "🦘", level: 2 },
  { w: "eat", emoji: "😋", level: 2 },
  { w: "drink", emoji: "🥤", level: 2, anchor: "water" },
  { w: "sleep", emoji: "😴", level: 2 },
  { w: "walk", emoji: "🚶", level: 2 },
  { w: "swim", emoji: "🏊", level: 2, anchor: "water" },
  { w: "sing", emoji: "🎤", level: 2 },
  { w: "dance", emoji: "💃", level: 2 },
  { w: "climb", emoji: "🧗", level: 2 },
  { w: "dig", emoji: "⛏️", level: 2, anchor: "cave" },
  { w: "build", emoji: "🏗️", level: 2, anchor: "house" },
  { w: "read", emoji: "📚", level: 2 },
  { w: "draw", emoji: "🖍️", level: 2 },
  { w: "play", emoji: "🎲", level: 2 },
  { w: "help", emoji: "🤝", level: 2, anchor: "friend" },
  // describing
  { w: "big", emoji: "🐘", level: 2 },
  { w: "small", emoji: "🐜", level: 2 },
  { w: "hot", emoji: "🔥", level: 2, anchor: "sun" },
  { w: "cold", emoji: "🥶", level: 2, anchor: "snow" },
  { w: "happy", emoji: "😄", level: 2 },
  { w: "sad", emoji: "😢", level: 2 },
  { w: "fast", emoji: "⚡", level: 2 },
  { w: "slow", emoji: "🐢", level: 2 },
  { w: "loud", emoji: "📢", level: 2 },
  { w: "quiet", emoji: "🤫", level: 2 },
  { w: "soft", emoji: "🧸", level: 2 },
  { w: "hard", emoji: "🪨", level: 2, anchor: "rock" },
  { w: "high", emoji: "🏔️", level: 2 },
  { w: "deep", emoji: "🕳️", level: 2, anchor: "cave" },
  { w: "day", emoji: "🌞", level: 2, anchor: "sun" },
  { w: "night", emoji: "🌌", level: 2, anchor: "night" },
  // world animals
  { w: "pig", emoji: "🐷", level: 2, anchor: "pig" },
  { w: "sheep", emoji: "🐑", level: 2, anchor: "sheep" },
  { w: "chicken", emoji: "🐔", level: 2, anchor: "chicken" },
  { w: "zombie", emoji: "🧟", level: 2, anchor: "zombie" },

  // ---- Level 3 — short combinations ----
  { w: "red apple", emoji: "🍎", level: 3 },
  { w: "big tree", emoji: "🌳", level: 3, anchor: "tree" },
  { w: "blue water", emoji: "💧", level: 3, anchor: "water" },
  { w: "small house", emoji: "🏠", level: 3, anchor: "house" },
  { w: "yellow sun", emoji: "☀️", level: 3, anchor: "sun" },
  { w: "three fish", emoji: "🐟", level: 3 },
  { w: "white snow", emoji: "❄️", level: 3, anchor: "snow" },
  { w: "green grass", emoji: "🌿", level: 3, anchor: "grass" },
  { w: "hard rock", emoji: "🪨", level: 3, anchor: "rock" },
  { w: "deep cave", emoji: "🕳️", level: 3, anchor: "cave" },
  { w: "gold block", emoji: "🥇", level: 3, anchor: "gold" },
  { w: "two birds", emoji: "🐦", level: 3 },
  { w: "five stars", emoji: "⭐", level: 3, anchor: "star" },
  { w: "happy dog", emoji: "🐶", level: 3 },
  { w: "little bunny", emoji: "🐰", level: 3, anchor: "bunny" },
  { w: "soft sheep", emoji: "🐑", level: 3, anchor: "sheep" },
  { w: "brown dirt", emoji: "🟤", level: 3, anchor: "dirt" },
  { w: "wet rain", emoji: "🌧️", level: 3, anchor: "rain" },
  { w: "dark night", emoji: "🌌", level: 3, anchor: "night" },
  { w: "bright lamp", emoji: "💡", level: 3, anchor: "lamp" },
  { w: "good friend", emoji: "🧑‍🌾", level: 3, anchor: "friend" },
  { w: "fast train", emoji: "🚂", level: 3 },
  { w: "big boat", emoji: "⛵", level: 3 },
  { w: "warm bread", emoji: "🍞", level: 3 },
  { w: "tall tree", emoji: "🌳", level: 3, anchor: "tree" },
  { w: "orange cat", emoji: "🐱", level: 3 },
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
  { s: "The grass is green.", emoji: "🌿" },
  { s: "The snow is white.", emoji: "❄️" },
  { s: "I can jump high.", emoji: "🦘" },
  { s: "I can run fast.", emoji: "🏃" },
  { s: "I like to build.", emoji: "🏗️" },
  { s: "The dog is happy.", emoji: "🐶" },
  { s: "The cat is soft.", emoji: "🐱" },
  { s: "I have two hands.", emoji: "✋" },
  { s: "The rock is hard.", emoji: "🪨" },
  { s: "The cave is dark.", emoji: "🕳️" },
  { s: "I found a star.", emoji: "⭐" },
  { s: "The bird can fly.", emoji: "🐦" },
  { s: "I see a big cloud.", emoji: "☁️" },
  { s: "The rain is wet.", emoji: "🌧️" },
  { s: "I like my friend.", emoji: "🧑‍🌾" },
  { s: "The sheep is white.", emoji: "🐑" },
  { s: "The pig is pink.", emoji: "🐷" },
  { s: "I can climb up.", emoji: "🧗" },
  { s: "The night is dark.", emoji: "🌌" },
  { s: "I eat a red apple.", emoji: "🍎" },
  { s: "I drink cold milk.", emoji: "🥛" },
  { s: "The boat is on the water.", emoji: "⛵" },
  { s: "I see five stars.", emoji: "⭐" },
  { s: "My house is made of wood.", emoji: "🪵" },
  { s: "The bunny hops fast.", emoji: "🐰" },
  { s: "I dig deep for gold.", emoji: "⛏️" },
  { s: "The lamp is bright.", emoji: "💡" },
  { s: "I like to play here.", emoji: "🎲" },
  { s: "The tree is very tall.", emoji: "🌳" },
  { s: "I can help my friend.", emoji: "🤝" },
  { s: "The sand is warm.", emoji: "🏖️" },
  { s: "I see a green leaf.", emoji: "🍃" },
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
  /** Block ids whose English name has already been spoken on first pickup. */
  heard: number[];
}

const KEY = "wc_words_v3";

export const DEFAULT_SETTINGS: Settings = {
  friendly: true,
  zombies: true,
  dayLen: 20,
  tolerance: 0,
  playLimit: 30,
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
    heard: [],
  };
}

export function loadStats(): Stats {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const o = JSON.parse(raw);
    const d = defaults();
    return {
      ...d,
      ...o,
      settings: { ...d.settings, ...(o.settings ?? {}) },
      heard: Array.isArray(o.heard) ? o.heard : d.heard,
    };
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
  clearPrefixed("wc_day_");
  clearPrefixed("wc_fetch_");
}

function clearPrefixed(prefix: string): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* noop */
  }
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
  const key = todayKey();
  const flagsKey = `wc_day_${key}`;
  try {
    const raw = localStorage.getItem(flagsKey);
    if (raw) {
      const o = JSON.parse(raw) as {
        flags?: Record<string, boolean>;
        sentence?: boolean;
        list?: { w: string; isNew: boolean; done: boolean }[];
      };
      if (Array.isArray(o.list) && o.list.length) {
        const words: DailyWord[] = [];
        for (const row of o.list) {
          const vw = WORDS.find((x) => x.w === row.w);
          if (!vw) continue;
          words.push({
            word: vw,
            isNew: !!row.isNew,
            done: !!row.done || !!o.flags?.[row.w],
          });
        }
        if (words.length) return { key, words, sentence: sentenceFor(key), sentenceDone: !!o.sentence };
      }
    }
  } catch {
    /* fallthrough and compute a fresh list */
  }

  const s = loadStats();
  const level = difficultyFor(s);
  const pool = seededShuffle(WORDS.filter((w) => w.level <= level), key);
  const fresh = pool.filter((w) => !s.learned.includes(w.w));
  const words: DailyWord[] = fresh.slice(0, 5).map((w) => ({ word: w, isNew: true, done: false }));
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

  // restore flags onto a newly computed list (older saves had flags only)
  try {
    const raw = localStorage.getItem(flagsKey);
    if (raw) {
      const o = JSON.parse(raw) as { flags?: Record<string, boolean>; sentence?: boolean };
      words.forEach((d) => (d.done = !!o.flags?.[d.word.w]));
      const locked = { key, words, sentence: sentenceFor(key), sentenceDone: !!o.sentence };
      saveDayFlags(locked);
      return locked;
    }
  } catch {
    /* fallthrough */
  }

  const computed = { key, words, sentence: sentenceFor(key), sentenceDone: false };
  saveDayFlags(computed);
  return computed;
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
        list: t.words.map((d) => ({ w: d.word.w, isNew: d.isNew, done: d.done })),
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
  if (ok) {
    // Review words used to stay unchecked because only "new today" was marked.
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

/** Learn a word by finding, collecting, or delivering it — no spoken score. */
export function recordDiscovery(word: string): Stats {
  const s = loadStats();
  const key = todayKey();
  if (!s.learned.includes(word)) s.learned.push(word);
  if (!s.days.includes(key)) s.days.push(key);
  const p = s.profile[word] ?? { first: key, attempts: 0, success: 0, last: key, mastery: 0 };
  p.last = key;
  s.profile[word] = p;
  const t = getTodaySet();
  const dw = t.words.find((d) => d.word.w === word);
  if (dw && !dw.done) {
    dw.done = true;
    saveDayFlags(t);
  }
  saveStats(s);
  return s;
}

/** True the first time this block type is picked up on this device. */
export function recordHeardBlock(id: number): boolean {
  const s = loadStats();
  if (!Array.isArray(s.heard)) s.heard = [];
  if (s.heard.includes(id)) return false;
  s.heard.push(id);
  saveStats(s);
  return true;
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
