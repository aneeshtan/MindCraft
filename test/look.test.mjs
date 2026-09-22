// Look-at names, pickable flowers, and extra pockets — the shared play rules.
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
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const dir = mkdtempSync(path.join(tmpdir(), "wc-look-"));
const lookOut = path.join(dir, "look.mjs");
const blocksOut = path.join(dir, "blocks.mjs");
const wordsOut = path.join(dir, "words.mjs");
execFileSync("npx", ["esbuild", "src/game/look.ts", "--bundle", "--format=esm", `--outfile=${lookOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${blocksOut}`, "--log-level=error"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "src/game/words.ts", "--bundle", "--format=esm", `--outfile=${wordsOut}`, "--log-level=error"], { stdio: "inherit" });
const { extrasFromInv, isPickablePlant, lookWordForBlock, lookWordForMob, rayStops } = await import(lookOut);
const { B, hotbarFor, BLOCK_NAME } = await import(blocksOut);
const { WORDS } = await import(wordsOut);

t.ok("a flower is a pickable plant", isPickablePlant(B.FLOWER_R) && isPickablePlant(B.FLOWER_Y) && !isPickablePlant(B.GRASS));
t.ok("breaking a flower stops the ray so kids can pick it", rayStops(B.FLOWER_Y, "break") && rayStops(B.FLOWER_R, "break"));
t.ok("placing goes through flowers onto the ground behind them", !rayStops(B.FLOWER_Y, "place") && rayStops(B.GRASS, "place"));
t.ok("looking at water names the water instead of skipping it", rayStops(B.WATER, "look") && !rayStops(B.WATER, "break") && !rayStops(B.WATER, "place"));
t.ok("air never stops any ray", !rayStops(B.AIR, "look") && !rayStops(B.AIR, "break") && !rayStops(B.AIR, "place"));
t.ok("stone stops break, place and look", rayStops(B.STONE, "break") && rayStops(B.STONE, "place") && rayStops(B.STONE, "look"));

t.ok("looking at wood teaches the word wood", lookWordForBlock(B.LOG)?.speak === "wood" && lookWordForBlock(B.LOG)?.anchor === "wood");
t.ok("red and yellow flowers share the word flower", lookWordForBlock(B.FLOWER_R)?.speak === "flower" && lookWordForBlock(B.FLOWER_Y)?.speak === "flower");
t.ok("a ladder has an English name a child can read", lookWordForBlock(B.LADDER)?.speak === "ladder");
t.ok("the villager is named friend, not an NPC", lookWordForMob("villager")?.speak === "friend");
t.ok("sheep, pig and chicken keep their real English names", lookWordForMob("sheep")?.speak === "sheep" && lookWordForMob("pig")?.speak === "pig");

const bar = hotbarFor([]);
t.ok("the hotbar still starts with grass and ends with a ladder", bar[0] === B.GRASS && bar[bar.length - 1] === B.LADDER);

const inv = { [B.GRASS]: 8, [B.FLOWER_Y]: 3, [B.COBBLE]: 5, [B.COAL]: 2, [B.WATER]: 9, [B.LOG]: 0 };
const extras = extrasFromInv(inv, bar);
t.ok("flowers you pick show up in extra pockets", extras.includes(B.FLOWER_Y), extras.join(","));
t.ok("cobble and coal are extra because they are not on the bar", extras.includes(B.COBBLE) && extras.includes(B.COAL));
t.ok("grass stays off extras because it is already on the bar", !extras.includes(B.GRASS));
t.ok("empty stacks and water never become pockets", !extras.includes(B.LOG) && !extras.includes(B.WATER));
t.ok("every extra pocket has a block name the HUD can show", extras.every((id) => !!BLOCK_NAME[id]));

t.ok("ladder is a real vocabulary word, not just a block", WORDS.some((w) => w.w === "ladder" && w.anchor === "ladder"));
t.ok("looking at a chest teaches the word box", lookWordForBlock(B.CHEST)?.speak === "box");

await t.finish();
