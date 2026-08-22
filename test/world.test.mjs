// The world two people share: same seed, same edits, same blocks.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("world");

// world.ts builds a texture atlas on a canvas; stub just enough of the DOM.
const ctx2d = new Proxy({}, {
  get: (_o, k) => {
    if (k === "canvas") return {};
    if (k === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
    if (k === "createLinearGradient" || k === "createPattern") return () => ({ addColorStop() {} });
    return () => {};
  },
  set: () => true,
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, toDataURL: () => "" }) };
globalThis.window = globalThis;

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-test-")), "world.mjs");
execFileSync("npx", ["esbuild", "src/game/world.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error"], { stdio: "inherit" });
const { World } = await import(out);

const SEED = 987654;
const host = new World(SEED);
const changes = [
  [5, 30, 7, 3], [6, 30, 7, 3], [-20, 12, -33, 9], [200, 40, -5, 2],
  [0, 25, 0, 4], [15, 25, 15, 5], [16, 25, 16, 6], [-1, 25, -1, 7],
];
for (const [x, y, z, id] of changes) host.setBlock(x, y, z, id);

const edits = host.exportEdits();
t.ok("every change is exported", edits.length === changes.length, `${edits.length} of ${changes.length}`);
const key = (e) => `${e[0]},${e[1]},${e[2]}=${e[3]}`;
t.ok(
  "coordinates survive the trip, negatives and chunk edges included",
  JSON.stringify(edits.map(key).sort()) === JSON.stringify(changes.map(key).sort())
);

const guest = new World(SEED);
guest.applyEdits(edits);
let wrong = 0;
for (const [x, y, z, id] of changes) if (guest.getBlockGen(x, y, z) !== id) wrong++;
t.ok("a guest sees every block the host placed", wrong === 0, `${wrong} wrong`);

let differing = 0;
for (let x = -40; x < 40; x += 3)
  for (let z = -40; z < 40; z += 3)
    for (let y = 1; y < 60; y += 7)
      if (host.getBlockGen(x, y, z) !== guest.getBlockGen(x, y, z)) differing++;
t.ok("untouched land is identical from the same seed", differing === 0, `${differing} blocks differ`);

const other = new World(SEED + 1);
let anyDiff = false;
for (let x = 0; x < 40 && !anyDiff; x++) if (other.getBlockGen(x, 24, 5) !== host.getBlockGen(x, 24, 5)) anyDiff = true;
t.ok("a different seed really is a different world", anyDiff);

t.ok("a rebuilt world can be re-shared", guest.exportEdits().length === changes.length);

await t.finish();
