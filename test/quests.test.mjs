// Friend jobs, mineable flowers, and off-hotbar extras.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("quests");

const store = Object.create(null);
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
  clear: () => {
    for (const k of Object.keys(store)) delete store[k];
  },
  get length() {
    return Object.keys(store).length;
  },
  key: (i) => Object.keys(store)[i] ?? null,
};

const dir = mkdtempSync(path.join(tmpdir(), "wc-quest-"));
const blocksOut = path.join(dir, "blocks.mjs");
const questsOut = path.join(dir, "quests.mjs");
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${blocksOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/quests.ts", "--bundle", "--format=esm", `--outfile=${questsOut}`, "--log-level=error"], { stdio: "inherit" });
const { B, isRayTarget, offHotbarItems, hotbarFor } = await import(blocksOut);
const {
  FRIEND_JOBS, currentFriendJob, canDeliver, countNeed, takeNeed, tryDeliver, resetFriendJobs, loadQuests,
} = await import(questsOut);

t.ok("flowers are look-ray targets, so a child can pick them", isRayTarget(B.FLOWER_R) && isRayTarget(B.FLOWER_Y));
t.ok("ladders are look-ray targets too", isRayTarget(B.LADDER));
t.ok("water is still see-through", !isRayTarget(B.WATER) && !isRayTarget(B.AIR));
t.ok("solid ground stays a target", isRayTarget(B.GRASS) && isRayTarget(B.LOG));

t.ok("the first job is a flower", FRIEND_JOBS[0].word === "flower" && FRIEND_JOBS[0].anyOf.includes(B.FLOWER_Y));
t.ok("the chain is flower → wood → ladder", FRIEND_JOBS.map((j) => j.id).join(">") === "flower>wood>ladder");

resetFriendJobs();
t.ok("a new player starts on the flower job", currentFriendJob().id === "flower");

const empty = {};
t.ok("an empty bag cannot deliver a flower", canDeliver(empty, FRIEND_JOBS[0]) === false);
t.ok("takeNeed refuses a short bag", takeNeed(empty, FRIEND_JOBS[0]) === null);

const yellow = { [B.FLOWER_Y]: 1, [B.GRASS]: 4 };
t.ok("a yellow flower counts", canDeliver(yellow, FRIEND_JOBS[0]));
t.ok("a red flower counts too", canDeliver({ [B.FLOWER_R]: 2 }, FRIEND_JOBS[0]));

const first = tryDeliver(yellow);
t.ok("delivering a flower takes it and keeps the grass", first && first.job.id === "flower" && first.inv[B.GRASS] === 4 && !first.inv[B.FLOWER_Y]);
t.ok("the next job is wood", first && first.next && first.next.id === "wood" && !first.finished);
t.ok("progress is saved", loadQuests().done[0] === "flower");

const tooLittleWood = tryDeliver({ [B.LOG]: 2 });
t.ok("two logs are not enough", tooLittleWood === null);

const wood = tryDeliver({ [B.LOG]: 5, [B.PLANK]: 8 });
t.ok("three logs are taken, extras stay", wood && wood.job.id === "wood" && wood.inv[B.LOG] === 2 && wood.inv[B.PLANK] === 8);

const ladder = tryDeliver({ [B.LADDER]: 1, [B.LOG]: 2 });
t.ok("the last job gifts Star Lamps", ladder && ladder.finished && ladder.inv[B.LAMP] === 2 && !ladder.inv[B.LADDER]);
t.ok("after the chain there is no more job", currentFriendJob() === null);
t.ok("a fourth visit cannot deliver again", tryDeliver({ [B.FLOWER_R]: 9 }) === null);

resetFriendJobs();
t.ok("a parent reset puts the flower job back", currentFriendJob().id === "flower");

const bar = hotbarFor([]);
const extras = offHotbarItems({ [B.FLOWER_R]: 3, [B.GRASS]: 20, [B.COAL]: 1, [B.LOG]: 0 }, bar);
t.ok("flowers show as extras because they are not on the hotbar", extras.some((e) => e.id === B.FLOWER_R && e.n === 3));
t.ok("grass stays on the hotbar, not in extras", !extras.some((e) => e.id === B.GRASS));
t.ok("empty stacks are skipped", !extras.some((e) => e.id === B.LOG));

t.ok("countNeed adds both flower colours", countNeed({ [B.FLOWER_R]: 1, [B.FLOWER_Y]: 2 }, FRIEND_JOBS[0]) === 3);

await t.finish();
