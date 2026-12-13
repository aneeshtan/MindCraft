// Two promises worth proving: the game finds its own server wherever the page
// is hosted, and it comes back on its own when the network or server hiccups.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";
import { openFriends } from "./gamelib.mjs";

if (!findChrome()) {
  console.log("reconnect: skipped (no Chrome found — set CHROME=/path/to/chrome)\n");
  process.exit(0);
}

const t = suite("reconnect");
const WS_PORT = await freePort();
const STATIC_PORT = await freePort();
const OUT = "test/.tmp-dist";

// A build that points at "our server", the way wordcraft.ctrlaltl.com would.
execFileSync("npx", ["vite", "build", "--outDir", OUT, "--logLevel", "error"], {
  stdio: "inherit",
  env: { ...process.env, VITE_WC_SERVER: `127.0.0.1:${WS_PORT}` },
});

// A dumb static host — a stand-in for Netlify or GitHub Pages, with no /ws.
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2" };
const statics = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.join(OUT, rel === "/" ? "index.html" : rel);
  if (!file.startsWith(path.resolve(OUT)) && !file.startsWith(OUT)) return res.writeHead(403).end();
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end("no");
  res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => statics.listen(STATIC_PORT, "127.0.0.1", r));

let server = await startServer(WS_PORT);
const chrome = await launchChrome();
const cleanup = () => {
  stopServer(server);
  chrome.close();
  statics.close();
  fs.rmSync(OUT, { recursive: true, force: true });
};

try {
  // ------------------------------------------- hosted apart from the server ---
  const tab = await newTab(chrome, `http://127.0.0.1:${STATIC_PORT}/`);
  await sleep(500);
  await tab.evaluate("localStorage.clear(); true");
  await tab.evaluate(`localStorage.setItem('wc_net_name','Sunny Otter'); localStorage.setItem('wc_net_color','#ffd83d'); true`);
  await tab.reload(3000);
  t.ok("the game runs from a plain static host", (await tab.text()).includes("Play with a Friend"));

  await openFriends(tab);
  await tab.waitForText("Connected!", "the built-in server to be found", 20000);
  const used = await tab.evaluate(`localStorage.getItem('wc_net_last')`);
  t.ok("it finds the server this build belongs to, with nothing typed", used === `ws://127.0.0.1:${WS_PORT}/ws`, used);
  t.ok("the lobby names the server it is on", (await tab.text()).includes(`127.0.0.1:${WS_PORT}`), (await tab.text()).match(/on 127[^\n]*/)?.[0]);

  await tab.click("Open My World");
  await tab.waitForText("waiting for a friend", "a world to open");
  const code1 = (await tab.text()).match(/World ([A-Z]{4})/)?.[1] ?? "";
  t.ok("you can open a world from the hosted page", /^[A-Z]{4}$/.test(code1), code1);

  // -------------------------------------------- the iPad loses Wi-Fi briefly ---
  await tab.offline(true);
  await sleep(2500);
  await tab.offline(false);
  await sleep(9000);
  t.ok("after a Wi-Fi blip you are still in the same world", (await tab.text()).includes(`World ${code1}`), code1);

  const rooms = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${WS_PORT}/ws`);
    const timer = setTimeout(() => reject(new Error("server silent")), 4000);
    ws.onopen = () => ws.send(JSON.stringify({ t: "rooms" }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === "rooms") { clearTimeout(timer); ws.close(); resolve(m.rooms); }
    };
    ws.onerror = reject;
  });
  t.ok("the server sees the player back in that world", rooms.some((r) => r.code === code1 && r.players === 1), JSON.stringify(rooms));

  // ------------------------------------------------- the server is restarted ---
  stopServer(server);
  await sleep(1500);
  server = await startServer(WS_PORT);

  const t0 = Date.now();
  let code2 = code1;
  while (Date.now() - t0 < 30000 && code2 === code1) {
    code2 = (await tab.text()).match(/World ([A-Z]{4})/)?.[1] ?? code1;
    if (code2 === code1) await sleep(500);
  }
  t.ok("a server restart re-opens the host's world by itself", /^[A-Z]{4}$/.test(code2) && code2 !== code1, `${code1} -> ${code2}`);
  t.ok("and it is joinable again", (await tab.text()).includes("waiting for a friend"));
  t.ok("no errors through any of that", tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));

  await tab.close();
} catch (err) {
  t.ok(`the run finished without blowing up: ${err.message}`, false);
}

await t.finish(cleanup);
