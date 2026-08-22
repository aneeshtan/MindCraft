// Shared bits for Wordcraft's test suites: a tiny assert, a server to talk to,
// and (for the browser suite) a Chrome tab driven over the DevTools protocol.
import { spawn } from "node:child_process";
import net from "node:net";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function suite(title) {
  const results = [];
  return {
    ok(name, cond, extra = "") {
      results.push([!!cond, name, extra]);
      console.log(`${cond ? "  ok  " : "FAIL  "}${name}${extra ? `  (${extra})` : ""}`);
      return !!cond;
    },
    async finish(cleanup) {
      if (cleanup) await cleanup();
      const bad = results.filter((r) => !r[0]).length;
      console.log(bad ? `\n${title}: ${bad} of ${results.length} FAILED\n` : `\n${title}: all ${results.length} passed\n`);
      process.exit(bad ? 1 : 0);
    },
  };
}

/** An OS-assigned free port, so suites never collide with each other or a real server. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

export async function startServer(port, { quiet = true } = {}) {
  const proc = spawn("node", ["server/index.js"], {
    env: { ...process.env, PORT: String(port) },
    stdio: quiet ? "ignore" : "inherit",
  });
  for (let i = 0; i < 60; i++) {
    await sleep(100);
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      return proc;
    } catch {
      /* not up yet */
    }
  }
  throw new Error(`server did not start on ${port}`);
}

export function stopServer(proc) {
  if (proc && !proc.killed) proc.kill("SIGKILL");
}

/** A protocol-level player: connects, sends, and waits for specific messages. */
export function player(port, label = "player") {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    inbox.push(m);
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].match(m)) {
        waiters[i].resolve(m);
        waiters.splice(i, 1);
      }
    }
  };
  return {
    label,
    inbox,
    open: () => new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; }),
    send: (m) => ws.send(JSON.stringify(m)),
    close: () => ws.close(),
    wait(t, ms = 3000) {
      const match = typeof t === "function" ? t : (m) => m.t === t;
      const hit = inbox.find(match);
      if (hit) return Promise.resolve(hit);
      return new Promise((resolve, reject) => {
        waiters.push({ match, resolve });
        setTimeout(() => reject(new Error(`${label}: timed out waiting for ${t}`)), ms);
      });
    },
  };
}
