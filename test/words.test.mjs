// Daily quest flags and parent reset — easy to get wrong, and kids notice.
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

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-words-")), "words.mjs");
execFileSync("npx", ["esbuild", "src/game/words.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], {
  stdio: "inherit",
});
const blocksOut = path.join(mkdtempSync(path.join(tmpdir(), "wc-blocks-")), "blocks.mjs");
execFileSync("npx", ["esbuild", "src/game/blocks.ts", "--bundle", "--format=esm", `--outfile=${blocksOut}`, "--log-level=error"], {
  stdio: "inherit",
});

const w = await import(out);
const b = await import(blocksOut);
const t = suite("words");

const today = w.getTodaySet();
t.ok("a new day has five new words", today.words.filter((d) => d.isNew).length === 5, `${today.words.length} total`);
const sample = today.words[0];
t.ok("today's first word starts unfinished", sample.done === false);

// The old bug: review / Memory Booster words never flipped to done because
// recordWord only wrote the day flag when isNewToday was true.
const locked = today.words.map((d) => d.word.w).join(",");
w.recordWord(sample.word.w, true, false);
const after = w.getTodaySet();
const flagged = after.words.find((d) => d.word.w === sample.word.w);
t.ok("saying a word marks the quest even when it is a review", flagged?.done === true, sample.word.w);
t.ok(
  "finishing one word does not reshuffle the other four",
  after.words.map((d) => d.word.w).join(",") === locked,
  after.words.map((d) => d.word.w).join(",")
);

store.set("wc_heard_v1", JSON.stringify(["grass"]));
w.resetProgress();
const reset = w.getTodaySet();
t.ok("parent reset clears today's quest stars", reset.words.every((d) => !d.done));
t.ok("parent reset forgets first-heard pickups", store.get("wc_heard_v1") == null);

t.ok(
  "camp lamps are craftable from coal and planks",
  b.RECIPES.some((r) => r.name === "Camp Lamp" && r.needs.some(([id]) => id === b.B.COAL)),
);

await t.finish();
