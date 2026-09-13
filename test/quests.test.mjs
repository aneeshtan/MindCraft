// Friend fetch quests, flower targeting, first-pickup words, parent reset.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const store = Object.create(null);
globalThis.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
  get length() {
    return Object.keys(store).length;
  },
  key: (i) => Object.keys(store)[i] ?? null,
};

const t = suite("quests");
const dir = mkdtempSync(path.join(tmpdir(), "wc-quests-"));

function bundle(entry) {
  const out = path.join(dir, `${path.basename(entry, ".ts")}.mjs`);
  execFileSync("npx", ["esbuild", entry, "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], {
    stdio: "inherit",
  });
  return import(out);
}

const { B, BLOCK_WORD, isTargetBlock, RECIPES } = await bundle("src/game/blocks.ts");
const {
  FETCH_QUESTS, emptyQuestState, offerNext, completeActive, nextQuest, ownedFor,
  canDeliver, takeQuestItems, applyReward, loadQuestState, saveQuestState, QUEST_KEY,
} = await bundle("src/game/quests.ts");
const { markHeard, heardWords, resetProgress, saveStats, getTodaySet, recordWord } = await bundle("src/game/words.ts");

t.ok("flowers are a real target, not empty air", isTargetBlock(B.FLOWER_R) && isTargetBlock(B.FLOWER_Y));
t.ok("water and air still do not block the ray", !isTargetBlock(B.AIR) && !isTargetBlock(B.WATER));
t.ok("a tree trunk is still a target", isTargetBlock(B.LOG));
t.ok("red and yellow flowers share the English word flower", BLOCK_WORD[B.FLOWER_R] === "flower" && BLOCK_WORD[B.FLOWER_Y] === "flower");
t.ok("camp lamp is an early recipe kids can actually make", RECIPES.some((r) => r.name === "Camp Lamp" && r.needs.some(([id]) => id === B.COAL)));

const first = offerNext(emptyQuestState());
t.ok("a new world starts with the flower fetch", first.quest?.id === "flower", first.quest?.id);
t.ok("one yellow flower is enough", canDeliver(first.quest, { [B.FLOWER_Y]: 1 }));
t.ok("one red flower is enough too", canDeliver(first.quest, { [B.FLOWER_R]: 1 }));
t.ok("empty pockets cannot deliver", !canDeliver(first.quest, {}));

const afterTake = takeQuestItems(first.quest, { [B.FLOWER_Y]: 2, [B.LOG]: 5 });
t.ok("delivery spends only one flower", afterTake[B.FLOWER_Y] === 1 && afterTake[B.LOG] === 5);
const rewarded = applyReward(afterTake, first.quest.reward);
t.ok("the friend pays in building blocks", (rewarded[first.quest.reward[0]] ?? 0) >= first.quest.reward[1]);

const doneFlower = completeActive(first.state);
t.ok("finishing flower unlocks the wood fetch", nextQuest(doneFlower)?.id === "wood");
t.ok("wood wants three logs, not one", nextQuest(doneFlower)?.count === 3);

const wood = nextQuest(doneFlower);
t.ok("two logs are not enough", !canDeliver(wood, { [B.LOG]: 2 }));
t.ok("three logs are enough", canDeliver(wood, { [B.LOG]: 3 }));
t.ok("ownedFor counts matching stacks", ownedFor(wood, { [B.LOG]: 4 }) === 4);

const afterWood = completeActive(offerNext(doneFlower).state);
t.ok("third request is a ladder to craft", nextQuest(afterWood)?.id === "ladder");
const afterLadder = completeActive(offerNext(afterWood).state);
t.ok("fourth request is a lamp", nextQuest(afterLadder)?.id === "lamp");
const allDone = completeActive(offerNext(afterLadder).state);
t.ok("after four deliveries there is nothing left to fetch", nextQuest(allDone) == null);
t.ok("every quest teaches a real English word", FETCH_QUESTS.every((q) => q.word.length > 2));

saveQuestState(first.state);
t.ok("quest progress is remembered", loadQuestState().active === "flower");
t.ok("it lives under the mirrored wc_ prefix", QUEST_KEY.startsWith("wc_"));

t.ok("first pickup of flower is new", markHeard("flower") === true);
t.ok("second pickup of flower is not a lecture", markHeard("flower") === false);
t.ok("heard list remembers the word", heardWords().includes("flower"));

store["wc_day_2099-1-1"] = JSON.stringify({ flags: { tree: true }, sentence: true });
saveStats({
  learned: ["tree"], spoken: 1, sentences: 0, chests: 0, days: ["2099-1-1"],
  profile: {}, unlocked: [], claimed: [], playSec: {},
  settings: { friendly: true, zombies: true, dayLen: 20, tolerance: 0, playLimit: 30, difficulty: 0, quality: 1 },
});
resetProgress();
t.ok("parent reset clears the heard words", heardWords().length === 0);
t.ok("parent reset clears fetch quests", loadQuestState().active == null && loadQuestState().completed.length === 0);
t.ok("parent reset clears the day's word ticks", localStorage.getItem("wc_day_2099-1-1") == null);

recordWord("tree", true, true);
const today = getTodaySet();
t.ok("a fresh day still has words to say", today.words.length >= 5);

await t.finish();
