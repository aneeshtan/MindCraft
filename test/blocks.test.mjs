// Block names kids hear when they collect something.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("blocks");

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-test-")), "blocks.mjs");
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], { stdio: "inherit" });
const { B, BLOCK_NAME, LEARN_WORD, UNBREAKABLE, CROSS, RECIPES, hotbarFor } = await import(out);

const skip = new Set([B.AIR, B.BEDROCK]);
const missingLearn = Object.values(B).filter((id) => id !== B.AIR && id !== B.BEDROCK && !LEARN_WORD[id]);
t.ok("every collectable block has a spoken English word", missingLearn.length === 0, missingLearn.join(","));

t.ok("flowers are pickable (not unbreakable)", !UNBREAKABLE.has(B.FLOWER_R) && !UNBREAKABLE.has(B.FLOWER_Y));
t.ok("flowers are cross-shaped plants", CROSS.has(B.FLOWER_R) && CROSS.has(B.FLOWER_Y));
t.ok("flower's spoken word is flower", LEARN_WORD[B.FLOWER_R] === "flower" && LEARN_WORD[B.FLOWER_Y] === "flower");
t.ok("wood logs teach the word wood", LEARN_WORD[B.LOG] === "wood");
t.ok("stone teaches the word rock", LEARN_WORD[B.STONE] === "rock");
t.ok("every named block has a HUD label", Object.keys(B).filter((k) => B[k] && B[k] !== B.AIR).every((k) => BLOCK_NAME[B[k]] || B[k] === B.AIR));

const bar = hotbarFor([]);
t.ok("hotbar still has 10 slots", bar.length === 10);
t.ok("ladder stays on the hotbar", bar.includes(B.LADDER));

t.ok("planks recipe still turns wood into planks", RECIPES.some((r) => r.gives[0] === B.PLANK && r.needs.some(([id]) => id === B.LOG)));

void skip;

await t.finish();
