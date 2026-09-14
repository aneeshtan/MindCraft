// Friend fetch quests and the look-ray rule flowers depend on.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};

const t = suite("quests");
const dir = mkdtempSync(path.join(tmpdir(), "wc-test-"));
const qOut = path.join(dir, "quests.mjs");
const bOut = path.join(dir, "blocks.mjs");
execFileSync("npx", ["esbuild", "src/game/quests.ts", "--bundle", "--format=esm", `--outfile=${qOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${bOut}`, "--log-level=error"], { stdio: "inherit" });
const {
  FRIEND_QUESTS,
  defaultQuestProgress,
  loadQuestProgress,
  saveQuestProgress,
  resetQuests,
  currentQuest,
  questsComplete,
  canDeliver,
  countQuestItems,
  takeQuestItems,
  deliverQuest,
} = await import(qOut);
const { B, isRayTarget } = await import(bOut);

t.ok("flowers are something you can aim at", isRayTarget(B.FLOWER_R) && isRayTarget(B.FLOWER_Y));
t.ok("air and water are not ray targets", !isRayTarget(B.AIR) && !isRayTarget(B.WATER));
t.ok("wood and ladders stay aimable", isRayTarget(B.LOG) && isRayTarget(B.LADDER));

t.ok("three friend jobs, in order", FRIEND_QUESTS.map((q) => q.id).join(",") === "flower,wood,ladder");
t.ok("first job is a flower", currentQuest(defaultQuestProgress())?.id === "flower");
t.ok("a red or yellow flower both count", (() => {
  const q = FRIEND_QUESTS[0];
  return canDeliver({ [B.FLOWER_R]: 1 }, q) && canDeliver({ [B.FLOWER_Y]: 1 }, q) && !canDeliver({}, q);
})());

const inv = { [B.FLOWER_Y]: 2, [B.LOG]: 1 };
const flower = FRIEND_QUESTS[0];
t.ok("counts either flower colour", countQuestItems(inv, flower) === 2);
const taken = takeQuestItems(inv, flower);
t.ok("delivery takes one flower", taken.length === 1 && taken[0] === B.FLOWER_Y);
t.ok("the extra flower stays", inv[B.FLOWER_Y] === 1);

let p = defaultQuestProgress();
t.ok("you cannot skip ahead to wood", deliverQuest(p, FRIEND_QUESTS[1]).index === 0);
p = deliverQuest(p, flower);
t.ok("delivering the flower unlocks wood", p.index === 1 && p.delivered.includes("flower"));
saveQuestProgress(p);
const loaded = loadQuestProgress();
t.ok("progress survives a reload", loaded.index === 1 && loaded.delivered.join() === "flower");
t.ok("current job is now wood", currentQuest(loaded)?.word === "wood");

p = deliverQuest(p, FRIEND_QUESTS[1]);
p = deliverQuest(p, FRIEND_QUESTS[2]);
t.ok("the chain finishes after the ladder", questsComplete(p) && currentQuest(p) === null);
t.ok("the last job gifts a lamp", FRIEND_QUESTS[2].reward?.[0] === B.LAMP);

resetQuests();
t.ok("parent reset clears the jobs", currentQuest(loadQuestProgress())?.id === "flower");

const woodInv = { [B.LOG]: 0, [B.PLANK]: 8 };
t.ok("starter planks do not count as wood", !canDeliver(woodInv, FRIEND_QUESTS[1]));

await t.finish();
