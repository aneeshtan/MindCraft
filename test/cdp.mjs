// Just enough Chrome DevTools Protocol to drive real tabs — no browser deps.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { sleep, freePort } from "./harness.mjs";

const CHROME_PATHS = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

export function findChrome() {
  return CHROME_PATHS.find((p) => existsSync(p)) ?? null;
}

export async function launchChrome() {
  const bin = findChrome();
  if (!bin) return null;
  const port = await freePort();
  const profile = mkdtempSync(path.join(tmpdir(), "wc-chrome-"));
  const proc = spawn(bin, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--enable-unsafe-swiftshader",   // WebGL without a GPU
    "--window-size=1280,820",
    "about:blank",
  ], { stdio: "ignore" });

  for (let i = 0; i < 100; i++) {
    await sleep(100);
    try {
      await fetch(`http://127.0.0.1:${port}/json/version`);
      return { proc, port, close: () => proc.kill("SIGKILL") };
    } catch {
      /* still starting */
    }
  }
  proc.kill("SIGKILL");
  throw new Error("Chrome did not start");
}

export async function newTab(chrome, url) {
  const info = await fetch(`http://127.0.0.1:${chrome.port}/json/new?${encodeURIComponent(url)}`, { method: "PUT" }).then((r) => r.json());
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const errors = [];
  const sockets = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
    if (m.method === "Runtime.exceptionThrown") {
      errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    }
    if (m.method === "Network.webSocketCreated") sockets.push(m.params.url);
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, (m) => resolve(m.result ?? m.error));
      ws.send(JSON.stringify({ id: mid, method, params }));
    });

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");

  const tab = {
    errors,
    sockets,
    send,
    async evaluate(expr) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate failed");
      return r?.result?.value;
    },
    async reload(waitMs = 2500) {
      await send("Page.reload");
      await sleep(waitMs);
    },
    async offline(is) {
      await send("Network.emulateNetworkConditions", {
        offline: is, latency: 0,
        downloadThroughput: is ? 0 : -1,
        uploadThroughput: is ? 0 : -1,
      });
    },
    text: () => tab.evaluate("document.body.innerText"),
    click: (label) => tab.evaluate(
      `(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.textContent||'').includes(${JSON.stringify(label)})); if(!b) return false; b.click(); return true; })()`
    ),
    clickLabel: (aria) => tab.evaluate(
      `(() => { const b=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(aria)}); if(!b) return false; b.click(); return true; })()`
    ),
    async waitForText(needle, what = needle, ms = 20000) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if ((await tab.text()).includes(needle)) return true;
        await sleep(300);
      }
      throw new Error(`timed out waiting for ${what}`);
    },
    close: () => fetch(`http://127.0.0.1:${chrome.port}/json/close/${info.id}`),
  };
  return tab;
}
