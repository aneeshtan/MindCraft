// Look-at names, plant rays, extra pockets, and friend-fetch jobs — no browser needed.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("look");

const ctx2d = new Proxy(
  {},
  {
    get: (_o, k) => {
      if (k === "canvas") return {};
      if (k === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
      if (k === "createLinearGradient" || k === "createPattern") return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  }
);
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, toDataURL: () => "" }) };
globalThis.window = globalThis;
globalThis.localStorage = {
  _s: new Map(),
  getItem(k) {
    return this._s.has(k) ? this._s.get(k) : null;
  },
  setItem(k, v) {
    this._s.set(k, String(v));
  },
  removeItem(k) {
    this._s.delete(k);
  },
};

const dir = mkdtempSync(path.join(tmpdir(), "wc-look-"));
const lookOut = path.join(dir, "look.mjs");
const jobsOut = path.join(dir, "jobs.mjs");
const blocksOut = path.join(dir, "blocks.mjs");
execFileSync("npx", ["esbuild", "src/game/look.ts", "--bundle", "--format=esm", `--outfile=${lookOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/jobs.ts", "--bundle", "--format=esm", `--outfile=${jobsOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${blocksOut}`, "--log-level=error"], { stdio: "inherit" });

const { rayStopsAt, labelForBlock, labelForMob, labelForSky, extraPocketIds, BLOCK_WORD } = await import(lookOut);
const { B, hotbarFor } = await import(blocksOut);
const { pickJob, completeJob, jobMatches, STARTER_JOBS, resetJobs, activeJob } = await import(jobsOut);

t.ok("break ray stops on a flower", rayStopsAt(B.FLOWER_R, "break") && rayStopsAt(B.FLOWER_Y, "break"));
t.ok("place ray walks through a flower onto the block behind it", !rayStopsAt(B.FLOWER_R, "place") && !rayStopsAt(B.FLOWER_Y, "place"));
t.ok("look ray names a flower", rayStopsAt(B.FLOWER_Y, "look"));
t.ok("look ray names water, but place still skips it", rayStopsAt(B.WATER, "look") && !rayStopsAt(B.WATER, "place"));
t.ok("air never stops a ray", !rayStopsAt(B.AIR, "break") && !rayStopsAt(B.AIR, "look"));
t.ok("solid blocks stop every ray", rayStopsAt(B.GRASS, "place") && rayStopsAt(B.STONE, "break"));

const grass = labelForBlock(B.GRASS);
t.ok("grass is named Grass / grass", grass?.name === "Grass" && grass?.word === "grass");
const flower = labelForBlock(B.FLOWER_R);
t.ok("a red flower is named as flower, not a homework code", flower?.name === "Red Flower" && flower?.word === "flower");
t.ok("wood logs teach the word wood", labelForBlock(B.LOG)?.word === "wood");
t.ok("air and bedrock stay unnamed", labelForBlock(B.AIR) === null && labelForBlock(B.BEDROCK) === null);

t.ok("a pig is named Pig", labelForMob("pig")?.name === "Pig" && labelForMob("pig")?.word === "pig");
t.ok("the villager is a Friend", labelForMob("villager")?.word === "friend");
t.ok("looking up on a sunny day names the sun", labelForSky(-0.6, 0.8, false)?.word === "sun");
t.ok("looking up in the rain names rain", labelForSky(-0.6, 0.8, true)?.word === "rain");
t.ok("looking ahead does not invent a sky word", labelForSky(-0.1, 0.8, false) === null);

const bar = hotbarFor([]);
const inv = { [B.GRASS]: 8, [B.FLOWER_Y]: 2, [B.COBBLE]: 4, [B.GOLDORE]: 1, [B.STONE]: 0 };
const extra = extraPocketIds(inv, bar);
t.ok("flowers sit in an extra pocket, not the hotbar", extra.includes(B.FLOWER_Y));
t.ok("cobble and gold ore sit in extra pockets", extra.includes(B.COBBLE) && extra.includes(B.GOLDORE));
t.ok("hotbar grass is not duplicated as a pocket", !extra.includes(B.GRASS));
t.ok("empty stacks are hidden", !extra.includes(B.STONE));

t.ok("every named block has a vocab word", Object.keys(BLOCK_WORD).every((id) => BLOCK_WORD[id].length > 0));

resetJobs();
const first = pickJob([], ["tree", "sun"]);
t.ok("a new player is asked for a flower first", first?.id === "flower" && first?.word === "flower");
t.ok("either colour of flower counts as the gift", jobMatches(first, B.FLOWER_R) && jobMatches(first, B.FLOWER_Y));
t.ok("wood is not the first gift", !jobMatches(first, B.LOG));

const second = pickJob(["flower"], []);
t.ok("after the flower, the friend wants wood", second?.id === "wood");
const third = pickJob(["flower", "wood"], []);
t.ok("then the friend wants a crafted ladder", third?.id === "ladder" && jobMatches(third, B.LADDER));

const leftover = pickJob(["flower", "wood", "ladder"], ["sand", "tree"]);
t.ok("after the starter loop, today's sand becomes a fetch", leftover?.word === "sand");
t.ok("words with no block (tree) are skipped when sand is available", leftover?.id === "word-sand");
t.ok("unmappable leftover words do not invent a job", pickJob(["flower", "wood", "ladder"], ["tree", "sun"]) === null);

resetJobs();
const p1 = completeJob("flower");
t.ok("completing a job counts a gift", p1.gifts === 1 && p1.done.includes("flower"));
const next = activeJob([]);
t.ok("progress persists, so the next job is wood", next?.id === "wood");

await t.finish();
