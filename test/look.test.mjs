// Look-at names, pickable plants, extra pockets — shared Web / iOS rules.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("look");

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-look-")), "look.mjs");
execFileSync("npx", ["esbuild", "src/game/look.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], {
  stdio: "inherit",
});
const {
  B,
  isPickablePlant,
  isSeeThrough,
  rayHits,
  lookWordForBlock,
  lookWordForMob,
  extrasFromInv,
} = await import(out);

t.ok("red and yellow flowers are pickable plants", isPickablePlant(B.FLOWER_R) && isPickablePlant(B.FLOWER_Y));
t.ok("wood is not a plant", !isPickablePlant(B.LOG));
t.ok("water is see-through for mining", isSeeThrough(B.WATER) && isSeeThrough(B.AIR));
t.ok("stone is not see-through", !isSeeThrough(B.STONE));

t.ok("break ray hits a flower so kids can pick it", rayHits(B.FLOWER_R, "break"));
t.ok("break ray skips water so riverbeds stay reachable", !rayHits(B.WATER, "break"));
t.ok("place ray skips flowers so you build on the ground behind them", !rayHits(B.FLOWER_Y, "place"));
t.ok("place ray hits stone", rayHits(B.STONE, "place"));
t.ok("look ray names water", rayHits(B.WATER, "look"));
t.ok("look ray names a flower", rayHits(B.FLOWER_R, "look"));
t.ok("air never stops a ray", !rayHits(B.AIR, "break") && !rayHits(B.AIR, "place") && !rayHits(B.AIR, "look"));

const flower = lookWordForBlock(B.FLOWER_R);
t.ok("a flower looks like the word flower", flower?.speak === "flower" && flower?.anchor === "flower");
t.ok("wood looks like the word wood", lookWordForBlock(B.LOG)?.speak === "wood");
t.ok("a ladder has an English name", lookWordForBlock(B.LADDER)?.speak === "ladder");

t.ok("sheep has a look-at name", lookWordForMob("sheep")?.speak === "sheep");
t.ok("pig has a look-at name", lookWordForMob("pig")?.speak === "pig");
t.ok("chicken has a look-at name", lookWordForMob("chicken")?.speak === "chicken");
t.ok("the village friend is named Friend", lookWordForMob("villager")?.speak === "friend");
t.ok("bunny has a look-at name", lookWordForMob("bunny")?.speak === "bunny");

const hotbar = [B.GRASS, B.DIRT, B.STONE, B.SAND, B.LOG, B.PLANK, B.LEAVES, B.GLASS, B.BRICK, B.LADDER];
const extras = extrasFromInv(
  { [B.GRASS]: 4, [B.FLOWER_R]: 2, [B.COBBLE]: 3, [B.WATER]: 9, [B.AIR]: 1 },
  hotbar
);
t.ok("flowers sit in extra pockets", extras.includes(B.FLOWER_R));
t.ok("cobble sits in extra pockets", extras.includes(B.COBBLE));
t.ok("hotbar blocks do not duplicate into pockets", !extras.includes(B.GRASS));
t.ok("water never appears as a pocket", !extras.includes(B.WATER));
t.ok("empty stacks are skipped", extrasFromInv({ [B.FLOWER_Y]: 0 }, hotbar).length === 0);

await t.finish();
