// Friend fetch jobs and pickable flowers — the sandbox verbs that teach words.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("jobs");

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const dir = mkdtempSync(path.join(tmpdir(), "wc-jobs-"));
const jobsOut = path.join(dir, "jobs.mjs");
const blocksOut = path.join(dir, "blocks.mjs");
execFileSync("npx", ["esbuild", "src/game/jobs.ts", "--bundle", "--format=esm", `--outfile=${jobsOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${blocksOut}`, "--log-level=error"], { stdio: "inherit" });

const {
  applyTalk, pickNext, countHave, emptyJobs, JOBS, STARTER_IDS, spokenNameForBlock, jobById, saveJobs, loadJobs,
} = await import(jobsOut);
const { B, rayHits, PICKABLE } = await import(blocksOut);

t.ok("starter chain is flower, then wood, then ladder", STARTER_IDS.join(",") === "flower,wood,ladder");
t.ok("every starter job exists", STARTER_IDS.every((id) => JOBS.some((j) => j.id === id)));

t.ok("a break ray stops on a flower so you can pick it", rayHits(B.FLOWER_R, "break") && rayHits(B.FLOWER_Y, "break"));
t.ok("a place ray goes through a flower onto the ground behind it", !rayHits(B.FLOWER_R, "place") && !rayHits(B.FLOWER_Y, "place"));
t.ok("air and water never stop a ray", !rayHits(B.AIR, "break") && !rayHits(B.WATER, "place"));
t.ok("wood still stops both rays", rayHits(B.LOG, "break") && rayHits(B.LOG, "place"));
t.ok("flowers are marked pickable", PICKABLE.has(B.FLOWER_R) && PICKABLE.has(B.FLOWER_Y));

const first = pickNext(emptyJobs(), []);
t.ok("a new player is asked for a flower first", first?.id === "flower", first?.id);

const afterFlower = pickNext({ done: ["flower"], active: null }, []);
t.ok("after a flower, the friend wants wood", afterFlower?.id === "wood", afterFlower?.id);

const afterWood = pickNext({ done: ["flower", "wood"], active: null }, []);
t.ok("after wood, the friend wants a ladder you have to craft", afterWood?.id === "ladder", afterWood?.id);

const afterChain = pickNext({ done: ["flower", "wood", "ladder"], active: null }, ["rock"]);
t.ok("after the starter chain, unlearned collectible words come next", afterChain?.id === "sand", afterChain?.id);

const invEmpty = {};
const assigned = applyTalk(emptyJobs(), invEmpty, []);
t.ok("walking up with empty hands assigns the flower job", assigned.kind === "assign" && assigned.job?.id === "flower");
t.ok("the ask line names the word", assigned.line.toLowerCase().includes("flower"));

const reminded = applyTalk(assigned.progress, invEmpty, []);
t.ok("coming back empty-handed is a reminder, not a fail", reminded.kind === "remind");

const withFlower = { [B.FLOWER_R]: 1 };
const delivered = applyTalk(assigned.progress, withFlower, []);
t.ok("bringing a flower completes the job", delivered.kind === "complete" && delivered.job?.id === "flower");
t.ok("the same visit does not also take the wood they already hold", delivered.next?.id === "wood" && delivered.progress.active === "wood");
t.ok("thanks and the next ask share one line", delivered.line.toLowerCase().includes("flower") && delivered.line.toLowerCase().includes("wood"));

const withWoodToo = { [B.FLOWER_R]: 1, [B.LOG]: 8 };
const stillOne = applyTalk(assigned.progress, withWoodToo, []);
t.ok("starter wood sitting in pockets does not skip the flower job", stillOne.kind === "complete" && stillOne.job?.id === "flower");

const woodJob = applyTalk(stillOne.progress, withWoodToo, []);
t.ok("the next visit spends the wood they already had", woodJob.kind === "complete" && woodJob.job?.id === "wood");
t.ok("ladder is waiting after wood", woodJob.next?.id === "ladder");

const noLadder = applyTalk(woodJob.progress, { [B.LOG]: 7, [B.PLANK]: 12 }, []);
t.ok("planks are not a ladder — they still need to craft", noLadder.kind === "remind");

const withLadder = applyTalk(woodJob.progress, { [B.LADDER]: 1 }, []);
t.ok("a crafted ladder finishes the starter chain", withLadder.kind === "complete" && withLadder.job?.id === "ladder");

t.ok("red and yellow flowers both count as flower", countHave({ [B.FLOWER_Y]: 1 }, jobById("flower").wants) === 1);
t.ok("picking a flower is spoken as the word flower", spokenNameForBlock(B.FLOWER_R) === "flower" && spokenNameForBlock(B.FLOWER_Y) === "flower");
t.ok("a ladder pickup names ladder", spokenNameForBlock(B.LADDER) === "ladder");
t.ok("grass is not narrated on every swing", spokenNameForBlock(B.GRASS) === undefined);

saveJobs(delivered.progress);
const reloaded = loadJobs();
t.ok("job progress survives a reload", reloaded.active === "wood" && reloaded.done.includes("flower"));

const allDone = applyTalk({ done: JOBS.map((j) => j.id), active: null }, {}, []);
t.ok("after every job the friend just chats", allDone.kind === "chat" && allDone.job === null);

await t.finish();
