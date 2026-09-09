// Speech scoring for the listen-and-say cards — generous on purpose.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("speech");

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-test-")), "speechMatch.mjs");
execFileSync("npx", ["esbuild", "src/game/speechMatch.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], { stdio: "inherit" });
const { speechMatches, levenshtein, normWords } = await import(out);

t.ok("empty speech never matches", speechMatches("", "tree", 0) === false);
t.ok("exact word matches", speechMatches("tree", "tree", 0));
t.ok("capital letters and extra talk still match", speechMatches("I see a TREE!", "tree", 0));
t.ok("a close miss is accepted when generous", speechMatches("tee", "tree", 0));
t.ok("a close miss is rejected when strict", speechMatches("tee", "tree", 2) === false);
t.ok("two-word phrases match if most words are heard", speechMatches("big tree", "big tree", 0));
t.ok("one missing word in a phrase is still ok", speechMatches("tree", "big tree", 0));
t.ok("unrelated speech does not match", speechMatches("banana", "tree", 0) === false);
t.ok("levenshtein of identical strings is 0", levenshtein("flower", "flower") === 0);
t.ok("levenshtein of one-letter typos is 1", levenshtein("flowr", "flower") === 1);
t.ok("normWords strips punctuation", JSON.stringify(normWords("Hello, Tree!")) === JSON.stringify(["hello", "tree"]));

await t.finish();
