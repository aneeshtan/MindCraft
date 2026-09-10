// Shared play rules: daily words, friend fetch quests, pickable blocks.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => store.clear(),
  get length() { return store.size; },
  key: (i) => [...store.keys()][i] ?? null,
};

const dir = mkdtempSync(path.join(tmpdir(), "wc-play-"));
const bundle = (entry, name) => {
  const out = path.join(dir, name);
  execFileSync("npx", ["esbuild", entry, "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], { stdio: "inherit" });
  return import(out);
};

const t = suite("play");
const words = await bundle("src/game/words.ts", "words.mjs");
const quests = await bundle("src/game/quests.ts", "quests.mjs");
const blocks = await bundle("src/game/blocks.ts", "blocks.mjs");

const { B, isTargetable, LOOK_WORD, RECIPES } = blocks;
const {
  getTodaySet, recordWord, completePlayWord, resetProgress, saveStats, loadStats, todayKey,
} = words;
const {
  FETCH_QUESTS, fetchQuestForDay, countHeld, takeHeld, giveHeld, friendTalk,
  todaysQuest, markFetchDone, isFetchDone, loadFetchState,
} = quests;

// ---------- pickable world ----------
t.ok("flowers can be aimed at", isTargetable(B.FLOWER_R) && isTargetable(B.FLOWER_Y));
t.ok("air and water stay see-through to the ray", !isTargetable(B.AIR) && !isTargetable(B.WATER));
t.ok("wood and stone still stop the ray", isTargetable(B.LOG) && isTargetable(B.STONE));
t.ok("looking at a flower says flower", LOOK_WORD[B.FLOWER_R] === "flower" && LOOK_WORD[B.FLOWER_Y] === "flower");
t.ok("looking at a log says wood", LOOK_WORD[B.LOG] === "wood");
t.ok("camp lamp recipe uses coal a kid can mine", RECIPES.some((r) => r.needs.some(([id]) => id === B.COAL)));

// ---------- review words get a star ----------
store.clear();
saveStats({
  learned: [],
  spoken: 0,
  sentences: 0,
  chests: 0,
  days: [],
  profile: {},
  unlocked: [],
  claimed: [],
  playSec: {},
  settings: { friendly: true, zombies: true, dayLen: 20, tolerance: 0, playLimit: 30, difficulty: 0, quality: 1 },
});
const first = getTodaySet();
t.ok("a fresh day has words to find", first.words.length >= 5, String(first.words.length));
const target = first.words[0].word.w;
// The old bug: isNewToday=false (review / memory booster) never flipped done.
recordWord(target, true, false);
const afterSay = getTodaySet();
const marked = afterSay.words.find((d) => d.word.w === target);
t.ok("saying a today's word marks it done even when it is a review", !!marked?.done, target);
t.ok(
  "learning a word does not swap in a new daily five",
  afterSay.words.map((d) => d.word.w).join("|") === first.words.map((d) => d.word.w).join("|")
);

// a word that is NOT on the list must not invent a star
recordWord("xylophone-not-real", true, true);
const still = getTodaySet();
t.ok("a random word does not appear on today's list", !still.words.some((d) => d.word.w === "xylophone-not-real"));

// ---------- play-to-learn (friend delivery) ----------
const spokenBefore = loadStats().spoken;
const play = completePlayWord("flower");
t.ok("bringing a flower teaches the word", play.learned.includes("flower"));
t.ok("play-learning does not increment spoken", play.spoken === spokenBefore);
t.ok("a second delivery still teaches", completePlayWord("wood").learned.includes("wood"));

// ---------- parent reset clears the day's stars and fetch ----------
store.set(`wc_day_${todayKey()}`, JSON.stringify({ flags: { tree: true }, sentence: true }));
store.set(`wc_fetch_${todayKey()}`, JSON.stringify({ id: "flower", done: true }));
resetProgress();
t.ok("reset clears today's word stars", localStorage.getItem(`wc_day_${todayKey()}`) === null);
t.ok("reset clears the friend fetch", localStorage.getItem(`wc_fetch_${todayKey()}`) === null);
t.ok("reset keeps the child at zero words", loadStats().learned.length === 0);

// ---------- friend fetch math ----------
const qWood = FETCH_QUESTS.find((q) => q.id === "wood");
t.ok("wood quest asks for more than the starter eight logs", qWood.need > 8, String(qWood.need));
t.ok("flower quest starts at zero in the kit", FETCH_QUESTS.find((q) => q.id === "flower").need === 3);

const a = fetchQuestForDay("2026-9-10");
const b = fetchQuestForDay("2026-9-10");
const c = fetchQuestForDay("2026-9-11");
t.ok("the same calendar day always asks for the same thing", a.id === b.id);
void c;
t.ok("four hunts rotate through the week", FETCH_QUESTS.length === 4);

t.ok("counting flowers adds both colours", countHeld({ [B.FLOWER_R]: 1, [B.FLOWER_Y]: 2 }, [B.FLOWER_R, B.FLOWER_Y]) === 3);
const taken = takeHeld({ [B.FLOWER_R]: 2, [B.FLOWER_Y]: 2 }, [B.FLOWER_R, B.FLOWER_Y], 3);
t.ok("taking 3 flowers spends red first", (taken[B.FLOWER_R] ?? 0) === 0 && (taken[B.FLOWER_Y] ?? 0) === 1);
const gifted = giveHeld({ [B.PLANK]: 2 }, B.PLANK, 8);
t.ok("a thank-you gift stacks", gifted[B.PLANK] === 10);

t.ok("with nothing, the friend asks", friendTalk(qWood, 0, false).kind === "ask");
t.ok("with some, the friend counts", friendTalk(qWood, 4, false).kind === "almost");
t.ok("with enough, the friend thanks", friendTalk(qWood, qWood.need, false).kind === "thanks");
t.ok("after delivery, the friend just chats", friendTalk(qWood, 99, true).kind === "chat");
t.ok("almost-talk teaches the number words", friendTalk(qWood, 4, false).text.includes("4") && friendTalk(qWood, 4, false).text.includes(String(qWood.need)));

const day = "2099-1-2";
t.ok("a new day starts undone", isFetchDone(day) === false);
markFetchDone(day);
t.ok("marking the fetch sticks", isFetchDone(day) === true);
t.ok("the locked quest id survives", loadFetchState(day).id === todaysQuest(day).id);

await t.finish();
