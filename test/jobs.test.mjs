// Village friend fetch jobs — explore, collect, craft, then today's words.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("jobs");

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-jobs-")), "jobs.mjs");
execFileSync("npx", ["esbuild", "src/game/jobs.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], {
  stdio: "inherit",
});
const { B, JOBS, STARTER_IDS, emptyJobs, jobById, countHave, pickNext, applyTalk } = await import(out);

t.ok("starter chain is flower, then wood, then ladder", STARTER_IDS.join(",") === "flower,wood,ladder");
t.ok("every starter job exists", STARTER_IDS.every((id) => JOBS.some((j) => j.id === id)));
t.ok("flower job accepts red or yellow flowers", jobById("flower").wants.includes(B.FLOWER_R) && jobById("flower").wants.includes(B.FLOWER_Y));
t.ok("wood job wants a log", jobById("wood").wants.includes(B.LOG));
t.ok("ladder job wants a crafted ladder", jobById("ladder").wants.includes(B.LADDER));

t.ok("countHave sums matching stacks", countHave({ [B.FLOWER_R]: 1, [B.FLOWER_Y]: 2 }, [B.FLOWER_R, B.FLOWER_Y]) === 3);
t.ok("countHave is zero when the bag is empty", countHave({}, [B.LOG]) === 0);

const fresh = emptyJobs();
t.ok("a new player is offered a flower first", pickNext(fresh, []).id === "flower");
t.ok("after the flower, wood is next", pickNext({ done: ["flower"], active: null }, []).id === "wood");
t.ok("after wood, a ladder is next", pickNext({ done: ["flower", "wood"], active: null }, []).id === "ladder");

const afterStarters = { done: ["flower", "wood", "ladder"], active: null };
t.ok(
  "after the starter chain, today's unfinished word is preferred",
  pickNext(afterStarters, ["rock", "sand"], ["snow"]).id === "snow"
);
t.ok(
  "if today has no matching job, an unlearned leftover is next",
  pickNext(afterStarters, ["rock"], []).id === "sand" || pickNext(afterStarters, ["rock"], []).word !== "rock"
);
t.ok(
  "an unlearned leftover beats a learned leftover when today is empty",
  pickNext(afterStarters, ["rock", "sand", "dirt", "snow"], []).word === "gold" ||
    !["rock", "sand", "dirt", "snow"].includes(pickNext(afterStarters, ["rock", "sand", "dirt", "snow"], []).word)
);

const assign = applyTalk(fresh, {}, []);
t.ok("talking with no job assigns the flower", assign.kind === "assign" && assign.job.id === "flower");
t.ok("the assigned job is saved as active", assign.progress.active === "flower");

const remind = applyTalk(assign.progress, {}, []);
t.ok("talking again without the flower is a reminder", remind.kind === "remind");
t.ok("a reminder does not consume the job", remind.progress.active === "flower");

const complete = applyTalk(assign.progress, { [B.FLOWER_Y]: 1 }, [], 0, []);
t.ok("bringing a yellow flower completes the job", complete.kind === "complete");
t.ok("the flower is marked done", complete.progress.done.includes("flower"));
t.ok("the next starter is offered in the same thank-you", complete.next?.id === "wood" && complete.progress.active === "wood");
t.ok("thanks names the flower", complete.line.toLowerCase().includes("flower"));

const allDone = {
  done: JOBS.map((j) => j.id),
  active: null,
};
const chat = applyTalk(allDone, {}, ["flower"], 0);
t.ok("when every job is done the friend just chats", chat.kind === "chat" && chat.line.length > 0);

const dailyAfter = applyTalk({ done: ["flower", "wood", "ladder"], active: null }, {}, ["rock"], 0, ["gold"]);
t.ok("after starters, a daily leftover is assigned", dailyAfter.kind === "assign" && dailyAfter.job.word === "gold");

await t.finish();
