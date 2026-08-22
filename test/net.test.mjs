// Addresses: what the game types for you, and in what order it tries them.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { suite } from "./harness.mjs";

const t = suite("net");
const SITE = "wordcraft.ctrlaltl.com";

const out = path.join(mkdtempSync(path.join(tmpdir(), "wc-test-")), "client.mjs");
execFileSync("npx", [
  "esbuild", "src/net/client.ts", "--bundle", "--format=esm", `--outfile=${out}`, "--log-level=error",
  `--define:import.meta.env=${JSON.stringify({ VITE_WC_SERVER: SITE })}`,
], { stdio: "inherit" });

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
globalThis.window = { location: { protocol: "http:", host: "192.168.1.9:8787" }, localStorage: globalThis.localStorage };

const { normalizeServerUrl, defaultServerUrl, configuredServerUrl, serverCandidates, mixedContentWarning } = await import(out);

// --- what a grown-up might type ---------------------------------------------
for (const [input, want] of [
  ["192.168.1.20", "ws://192.168.1.20:8787/ws"],
  ["192.168.1.20:8787", "ws://192.168.1.20:8787/ws"],
  ["localhost", "ws://localhost:8787/ws"],
  ["localhost:3000", "ws://localhost:3000/ws"],
  ["http://192.168.1.20:8787", "ws://192.168.1.20:8787/ws"],
  ["macbook.local", "ws://macbook.local:8787/ws"],
  [SITE, `wss://${SITE}/ws`],
  [`https://${SITE}`, `wss://${SITE}/ws`],
  [`wss://${SITE}/ws`, `wss://${SITE}/ws`],
  ["  192.168.1.20  ", "ws://192.168.1.20:8787/ws"],
]) {
  t.ok(`"${input}" means ${want}`, normalizeServerUrl(input) === want, normalizeServerUrl(input));
}

// --- what the build knows on its own ----------------------------------------
t.ok("the build knows its own server", configuredServerUrl() === `wss://${SITE}/ws`, configuredServerUrl());
t.ok("a page served by a Wordcraft server points at itself", defaultServerUrl() === "ws://192.168.1.9:8787/ws", defaultServerUrl());

// --- the order the game tries them in ---------------------------------------
store.clear();
t.ok(
  "with nothing saved: this page first, then the usual server",
  JSON.stringify(serverCandidates()) === JSON.stringify(["ws://192.168.1.9:8787/ws", `wss://${SITE}/ws`]),
  serverCandidates().join(" then ")
);

store.set("wc_net_last", `wss://${SITE}/ws`);
t.ok(
  "whatever worked last time is tried first",
  serverCandidates()[0] === `wss://${SITE}/ws`,
  serverCandidates().join(" then ")
);

store.set("wc_net_url", "192.168.1.50");
t.ok(
  "an address a grown-up typed wins outright",
  JSON.stringify(serverCandidates()) === JSON.stringify(["ws://192.168.1.50:8787/ws"]),
  serverCandidates().join(" then ")
);

store.clear();
globalThis.window.location = { protocol: "https:", host: SITE };
t.ok(
  "on the real site there is only one address, not a duplicate",
  JSON.stringify(serverCandidates()) === JSON.stringify([`wss://${SITE}/ws`]),
  serverCandidates().join(" then ")
);

// --- browsers refusing to mix http and https --------------------------------
t.ok("an https page is warned about a plain ws:// server", !!mixedContentWarning("ws://192.168.1.20:8787/ws"));
t.ok("wss from https is fine", !mixedContentWarning(`wss://${SITE}/ws`));
globalThis.window.location = { protocol: "http:", host: "192.168.1.9:8787" };
t.ok("a LAN page may use a plain ws:// server", !mixedContentWarning("ws://192.168.1.20:8787/ws"));

await t.finish();
