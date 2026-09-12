// Look-at names, first-pickup words, and heard-word memory — the shared
// "learn by playing" layer used on both Web and iOS.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  get length() {
    return store.size;
  },
  key: (i) => Array.from(store.keys())[i] ?? null,
};

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-look-")), "look.mjs");
execFileSync("npx", ["esbuild", "src/game/look.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], {
  stdio: "inherit",
});
const look = await import(out);
const t = suite("look");

// ids match src/game/blocks.ts (B.GRASS=1, LOG=5, WATER=13, FLOWER_R=19, FLOWER_Y=20)
t.ok("grass is named grass", look.blockWord(1) === "grass");
t.ok("wood logs teach wood", look.pickupWord(5) === "wood");
t.ok("both flowers share the word flower", look.blockWord(19) === "flower" && look.blockWord(20) === "flower");
t.ok("water has a look name", look.blockWord(13) === "water");
t.ok("a villager is a friend", look.mobWord("villager") === "friend");
t.ok("a bunny is a bunny", look.mobWord("bunny") === "bunny");
t.ok("looking up on a sunny day names the sun", look.skyWord(-0.7, false, 0.8) === "sun");
t.ok("looking up in the rain names rain", look.skyWord(-0.7, true, 0.8) === "rain");
t.ok("looking up at night names the moon", look.skyWord(-0.7, false, -0.5) === "moon");
t.ok("looking forward does not invent a sky word", look.skyWord(0.1, false, 0.8) === null);
t.ok("title case keeps short phrases readable", look.titleCase("red flower") === "Red Flower");

t.ok("first hear is new", look.markHeard("grass") === true);
t.ok("second hear is not", look.markHeard("grass") === false);
t.ok("wasHeard remembers", look.wasHeard("grass") === true);
look.clearHeard();
t.ok("clearHeard forgets", look.wasHeard("grass") === false);

await t.finish();
