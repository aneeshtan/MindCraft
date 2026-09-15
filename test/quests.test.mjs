// Friend fetch jobs, flower targeting, and parent-reset of lesson flags.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("quests");

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  key: (i) => Array.from(mem.keys())[i] ?? null,
  get length() {
    return mem.size;
  },
};

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-test-")), "quests.mjs");
execFileSync("npx", ["esbuild", "src/game/quests.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], {
  stdio: "inherit",
});
const { B, isRayTarget, FRIEND_JOBS, emptyFriendQuest, talkToFriend, canDeliver, takeNeeds, currentFriendJob, loadFriendQuest, saveFriendQuest, resetFriendQuest } =
  await import(out);

t.ok("a flower is something you can look at and pick", isRayTarget(B.FLOWER_R) && isRayTarget(B.FLOWER_Y));
t.ok("a ladder is something you can look at", isRayTarget(B.LADDER));
t.ok("open air is not a target", !isRayTarget(B.AIR));
t.ok("water is not a target (you swim through it)", !isRayTarget(B.WATER));

t.ok("the friend asks for four jobs in a row", FRIEND_JOBS.length === 4);
t.ok("the first job is a flower", FRIEND_JOBS[0].id === "flower" && FRIEND_JOBS[0].word === "flower");
t.ok("the last job is a lamp", FRIEND_JOBS[3].id === "lamp");

mem.clear();
const emptyInv = {};
const greet = talkToFriend(emptyInv, emptyFriendQuest());
t.ok("an empty bag does not skip ahead", !greet.delivered && greet.job?.id === "flower");
t.ok("the friend still tells you what they need", greet.line.toLowerCase().includes("flower"));
t.ok("progress is not saved until you actually help", loadFriendQuest().index === 0);

const yellow = { [B.FLOWER_Y]: 1 };
t.ok("a yellow flower counts", canDeliver(FRIEND_JOBS[0], yellow));
t.ok("a red flower counts too", canDeliver(FRIEND_JOBS[0], { [B.FLOWER_R]: 1 }));
t.ok("dirt does not count as a flower", !canDeliver(FRIEND_JOBS[0], { [B.DIRT]: 8 }));
t.ok("takeNeeds picks the yellow stack", JSON.stringify(takeNeeds(FRIEND_JOBS[0], yellow)) === JSON.stringify([[B.FLOWER_Y, 1]]));

const afterFlower = talkToFriend(yellow, emptyFriendQuest());
t.ok("handing over a flower completes the job", afterFlower.delivered && afterFlower.job?.id === "flower");
t.ok("the friend then asks for wood", afterFlower.next?.id === "wood");
t.ok("they gift a few planks as thanks", afterFlower.reward?.[0] === B.PLANK);
t.ok("the next saved job is wood", loadFriendQuest().index === 1 && currentFriendJob()?.id === "wood");

const skip = talkToFriend({ [B.LADDER]: 3 }, loadFriendQuest());
t.ok("you cannot skip to the ladder job", !skip.delivered && skip.job?.id === "wood");

const afterWood = talkToFriend({ [B.LOG]: 2 }, loadFriendQuest());
t.ok("wood comes next", afterWood.delivered && afterWood.job?.id === "wood");
t.ok("then they want a ladder", afterWood.next?.id === "ladder" && loadFriendQuest().index === 2);

const afterLadder = talkToFriend({ [B.LADDER]: 1 }, loadFriendQuest());
t.ok("a crafted ladder completes the climb job", afterLadder.delivered && afterLadder.job?.word === "climb");
t.ok("then they want a lamp", afterLadder.next?.id === "lamp");

const afterLamp = talkToFriend({ [B.LAMP]: 1 }, loadFriendQuest());
t.ok("the lamp finishes the chain", afterLamp.delivered && afterLamp.allDone);
t.ok("there is no fifth job", currentFriendJob() === null);

const doneChat = talkToFriend({}, loadFriendQuest());
t.ok("afterwards they just want to play", doneChat.allDone && !doneChat.delivered);

resetFriendQuest();
t.ok("reset forgets the jobs so a new child starts at the flower", currentFriendJob()?.id === "flower");

saveFriendQuest({ index: 2, delivered: ["flower", "wood"] });
t.ok("a saved mid-chain job comes back as the ladder", currentFriendJob()?.id === "ladder");

await t.finish();
