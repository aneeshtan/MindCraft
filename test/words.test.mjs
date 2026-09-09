// Daily word progress: saying a word — even a review — must mark it done.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("words");

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
  get length() { return store.size; },
  key: (i) => Array.from(store.keys())[i] ?? null,
};
globalThis.window = globalThis;

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-test-")), "words.mjs");
execFileSync("npx", ["esbuild", "src/game/words.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], { stdio: "inherit" });
const { getTodaySet, recordWord, getStats, resetProgress } = await import(out);

const today = getTodaySet();
const firstFive = today.words.filter((d) => d.isNew).map((d) => d.word.w);
t.ok("a new day has five new words", firstFive.length === 5, `${today.words.length} total`);
t.ok("none of today's words start done", today.words.every((d) => !d.done));

const sample = today.words[0].word.w;
// isNewToday=false is how discovery/reviews used to skip the done flag.
const after = recordWord(sample, true, false);
t.ok("saying a word counts it as spoken", after.spoken === 1);
t.ok("saying a word adds it to learned", after.learned.includes(sample));

const again = getTodaySet();
const stillFive = again.words.filter((d) => d.isNew).map((d) => d.word.w);
t.ok(
  "today's five words stay the same after a success",
  JSON.stringify(stillFive) === JSON.stringify(firstFive),
  stillFive.join(",")
);
const marked = again.words.find((d) => d.word.w === sample);
t.ok("the word is marked done even when recorded as a review", !!marked && marked.done === true);
t.ok("exactly one new word is done", again.words.filter((d) => d.isNew && d.done).length === 1);

const other = today.words[1]?.word.w;
if (other && other !== sample) {
  recordWord(other, false, false);
  const missed = getTodaySet().words.find((d) => d.word.w === other);
  t.ok("a missed try does not mark the word done", !!missed && missed.done === false);
}

const stats = getStats();
t.ok("stats persist after a successful say", stats.spoken >= 1);

resetProgress();
const afterReset = getTodaySet();
t.ok("a parent reset starts today's quest over", afterReset.words.every((d) => !d.done));
t.ok("a parent reset clears spoken progress", getStats().spoken === 0);

await t.finish();
