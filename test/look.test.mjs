// Look-at names, plant rays, extra pockets, and friend-fetch jobs — no browser needed.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("look");
const eq = (name, got, want) => t.ok(name, got === want, `got ${JSON.stringify(got)}`);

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

const { rayStopsAt, labelForBlock, labelForMob, labelForSky, extraPocketIds } = await import(lookOut);
const { B, hotbarFor, DECOR, FOOD_ITEMS } = await import(blocksOut);
const { pickJob, completeJob, STARTER_JOBS, resetJobs, activeJob, jobForWord } = await import(jobsOut);

// --- rays ---
t.ok("break ray stops on every little plant", [...DECOR].every((id) => rayStopsAt(id, "break")));
t.ok("place ray walks through plants to the ground behind", [...DECOR].every((id) => !rayStopsAt(id, "place")));
t.ok("the look ray names water; break and place pass through it", rayStopsAt(B.WATER, "look") && !rayStopsAt(B.WATER, "break") && !rayStopsAt(B.WATER, "place"));
t.ok("air never stops a ray", !rayStopsAt(B.AIR, "look") && !rayStopsAt(B.AIR, "break"));
t.ok("solid blocks stop every ray", rayStopsAt(B.STONE, "place") && rayStopsAt(B.STONE, "break") && rayStopsAt(B.STONE, "look"));

// --- names ---
eq("a candy pink flower is still a flower", labelForBlock(B.FLOWER_P)?.word, "flower");
eq("pink tree fluff is a leaf", labelForBlock(B.LEAVES_PINK)?.word, "leaf");
eq("candy wood is wood", labelForBlock(B.LOG_CANDY)?.word, "wood");
eq("stone is called rock", labelForBlock(B.STONE)?.word, "rock");
t.ok("every visible block has a name", Object.values(B).filter((id) => id !== B.AIR && id !== B.BEDROCK).every((id) => labelForBlock(id)));
t.ok("bedrock and air get no label", labelForBlock(B.AIR) === null && labelForBlock(B.BEDROCK) === null);
eq("the trader is your friend", labelForMob("trader")?.word, "friend");
eq("a cow is a cow", labelForMob("cow")?.name, "Cow");
t.ok("unknown creatures get no label", labelForMob("dragon") === null);
t.ok("looking ahead names no sky", labelForSky(0, 0.8, false) === null);
eq("looking up by day names the sun", labelForSky(0.9, 0.8, false)?.word, "sun");
eq("looking up at night names the moon", labelForSky(0.9, -0.6, false)?.word, "moon");
eq("looking up in the rain names the rain", labelForSky(0.9, 0.8, true)?.word, "rain");

// --- extra pockets ---
const bar = hotbarFor([]);
const inv = { [B.GRASS]: 3, [B.FLOWER_P]: 2, [B.COBBLE]: 1, [B.APPLE]: 4, [B.SEED]: 2, [B.GOLDORE]: 0 };
const extra = extraPocketIds(inv, bar);
t.ok("flowers and cobble go in the extra pockets", extra.includes(B.FLOWER_P) && extra.includes(B.COBBLE));
t.ok("hotbar blocks are not repeated in the pockets", !extra.includes(B.GRASS));
t.ok("food stays in the food tray, not the pockets", FOOD_ITEMS.every((id) => !extra.includes(id)));
t.ok("seeds and empty stacks are not pockets", !extra.includes(B.SEED) && !extra.includes(B.GOLDORE));

// --- friend jobs ---
resetJobs();
eq("the first job is a flower", pickJob([], [])?.id, "flower");
t.ok("any colour of flower will do", STARTER_JOBS[0].wantIds.includes(B.FLOWER_B));
t.ok("candy wood counts as wood", STARTER_JOBS[1].wantIds.includes(B.LOG_CANDY));
eq("then wood", pickJob(["flower"], [])?.id, "wood");
eq("then a ladder", pickJob(["flower", "wood"], [])?.id, "ladder");
eq("then one of today's words that is a block", pickJob(["flower", "wood", "ladder"], ["cat", "sand"])?.id, "word-sand");
t.ok("words that are not blocks never become jobs", pickJob(["flower", "wood", "ladder"], ["cat", "dog"]) === null);
eq("asks politely with the right article", jobForWord("egg")?.ask, "Hi! Can you find an egg for me?");
completeJob("flower");
eq("finished jobs are remembered", activeJob([])?.id, "wood");
resetJobs();
eq("parent reset starts the jobs again", activeJob([])?.id, "flower");

await t.finish();
