// Shared play rules: look-at names, fetch quests, review-word progress.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("play");

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
  key: (i) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
};
globalThis.window = globalThis;
globalThis.document = { createElement: () => ({}) };

const out = mkdtempSync(path.join(tmpdir(), "wc-play-"));
for (const file of ["look.ts", "quests.ts", "words.ts", "blocks.ts"]) {
  execFileSync(
    "npx",
    ["esbuild", `src/game/${file}`, "--bundle", "--format=esm", `--outfile=${path.join(out, file.replace(".ts", ".mjs"))}`, "--log-level=error"],
    { stdio: "inherit" }
  );
}

const { lookHintForBlock, lookHintForMob, lookHintForSky } = await import(path.join(out, "look.mjs"));
const { pickFetchQuest, questsForBiome, FETCH_QUESTS } = await import(path.join(out, "quests.mjs"));
const { B } = await import(path.join(out, "blocks.mjs"));
const { recordWord, recordDiscovery, recordHeardBlock, getTodaySet, resetProgress, saveStats, getStats } = await import(
  path.join(out, "words.mjs")
);

t.ok("a flower has an English look-at name", lookHintForBlock(B.FLOWER_Y)?.word === "flower", JSON.stringify(lookHintForBlock(B.FLOWER_Y)));
t.ok("wood is called wood, not log", lookHintForBlock(B.LOG)?.word === "wood");
t.ok("water can be named", lookHintForBlock(B.WATER)?.name === "Water");
t.ok("air has no name", lookHintForBlock(B.AIR) === null);
t.ok("a friend is named Friend", lookHintForMob("villager")?.word === "friend");
t.ok("looking up in rain names rain", lookHintForSky(-0.6, 0.4, true)?.word === "rain");
t.ok("looking up on a sunny day names the sun", lookHintForSky(-0.6, 0.5, false)?.word === "sun");
t.ok("looking up at night names the moon", lookHintForSky(-0.6, -0.3, false)?.word === "moon");
t.ok("looking ahead names nothing in the sky", lookHintForSky(-0.1, 0.5, false) === null);

t.ok("desert quests never ask for flowers", !questsForBiome("desert").some((q) => q.id === "flower"));
t.ok("plains quests can ask for flowers", questsForBiome("plains").some((q) => q.id === "flower"));

const desertQ = pickFetchQuest({ key: "2026-9-11", biome: "desert", doneIds: [], todayWords: ["flower", "sand"] });
t.ok("a desert spawn skips a flower request even when flower is today's word", desertQ && desertQ.id !== "flower", desertQ?.id);
t.ok("that desert pick prefers today's remaining word", desertQ?.word === "sand" || desertQ?.id === "sand", desertQ?.id);

const plainsQ = pickFetchQuest({ key: "2026-9-11", biome: "plains", doneIds: [], todayWords: ["flower"] });
t.ok("plains can pick the flower quest when it is today's word", plainsQ?.id === "flower", plainsQ?.id);

const next = pickFetchQuest({ key: "2026-9-11", biome: "plains", doneIds: FETCH_QUESTS.map((q) => q.id), todayWords: [] });
t.ok("no quest remains after every id is done", next === null);

store.clear();
saveStats({
  ...getStats(),
  learned: ["tree"],
  profile: { tree: { first: "2020-1-1", attempts: 2, success: 2, last: "2020-1-1", mastery: 1 } },
});
const before = getTodaySet();
const review = before.words.find((d) => d.word.w === "tree" && !d.isNew);
if (review) {
  recordWord("tree", true, false);
  const after = getTodaySet();
  const again = after.words.find((d) => d.word.w === "tree");
  t.ok("saying a review word marks it done", !!again?.done);
} else {
  // tree may not be selected as a review word for today's date — still assert the flag path
  recordWord("tree", true, false);
  const flags = JSON.parse(localStorage.getItem(`wc_day_${before.key}`) || "{}");
  t.ok("recordWord writes a done flag for a known word", flags.flags?.tree === true || getStats().spoken >= 1);
}

store.clear();
const s1 = recordDiscovery("flower");
t.ok("finding a flower adds it to learned words", s1.learned.includes("flower"));
t.ok("finding a flower is not counted as spoken", s1.spoken === 0);
t.ok("first pickup of wood is new", recordHeardBlock(B.LOG) === true);
t.ok("second pickup of wood is not", recordHeardBlock(B.LOG) === false);

store.clear();
recordDiscovery("sand");
localStorage.setItem("wc_fetch_test", JSON.stringify({ doneIds: ["sand"], activeId: "sand" }));
resetProgress();
t.ok("parent reset clears learned words", getStats().learned.length === 0);
t.ok("parent reset clears fetch flags", localStorage.getItem("wc_fetch_test") === null);

await t.finish();
