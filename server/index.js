#!/usr/bin/env node
/**
 * Wordcraft multiplayer server.
 *
 * Two jobs, one process:
 *   1. Serve the built game (dist/) over plain HTTP, so an iPad on the same
 *      Wi-Fi only needs the laptop's address to play.
 *   2. Relay a room's world between the players in it over WebSocket.
 *
 * Everything is in memory: a room lives while somebody is inside it, plus a
 * short grace period so a reload or a flaky iPad Wi-Fi does not delete the
 * world out from under the players. Nothing is written to disk and no account,
 * password or free-typed text ever crosses the wire — players are identified by
 * a random fun name their own device made up.
 *
 *   node server/index.js            # port 8787
 *   PORT=3210 node server/index.js
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, "..", "dist");
const PORT = Number(process.env.PORT || 8787);

// ---- limits (a family server, not a public MMO — these only stop runaways) --
const MAX_ROOMS = 40;
const MAX_PLAYERS_PER_ROOM = 8;
const MAX_EDITS = 120000;      // block changes kept per room
const EMPTY_ROOM_GRACE = 10 * 60 * 1000;
const MSG_BUDGET = 240;        // messages per second per socket
const MAX_MSG_BYTES = 4 * 1024 * 1024;

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I/O — they read as 1/0

// ---------------------------------------------------------------- static ----
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

function serveStatic(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");

  // A plain readout for uptime checks and for a grown-up wondering who is on.
  if (pathname === "/status" || pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(
      JSON.stringify(
        {
          ok: true,
          worlds: rooms.size,
          players: [...rooms.values()].reduce((n, r) => n + r.players.size, 0),
          open: lobbyList(),
        },
        null,
        2
      )
    );
    return;
  }

  if (!fs.existsSync(DIST)) {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end(
      "Wordcraft multiplayer server is running.\n\n" +
        "No dist/ folder here yet, so the game itself is not being served.\n" +
        "Run `npm run build` first if you want this address to serve the game too.\n"
    );
    return;
  }
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  // resolve inside dist/ only — a request may not climb out with ../
  const file = path.join(DIST, path.normalize(rel));
  const target = file.startsWith(DIST) && fs.existsSync(file) && fs.statSync(file).isFile()
    ? file
    : path.join(DIST, "index.html");
  if (!fs.existsSync(target)) {
    res.writeHead(404).end("not found");
    return;
  }
  const ext = path.extname(target);
  res.writeHead(200, {
    "content-type": MIME[ext] || "application/octet-stream",
    // The service worker does the real caching; keep the shell fresh.
    "cache-control": ext === ".html" ? "no-cache" : "public, max-age=3600",
  });
  fs.createReadStream(target).pipe(res);
}

// ----------------------------------------------------------------- rooms ----
/** @type {Map<string, Room>} */
const rooms = new Map();
let nextId = 1;

function newCode() {
  for (let attempt = 0; attempt < 200; attempt++) {
    let c = "";
    for (let i = 0; i < 4; i++) c += CODE_LETTERS[(Math.random() * CODE_LETTERS.length) | 0];
    if (!rooms.has(c)) return c;
  }
  return null;
}

function makeRoom(code, seed) {
  return {
    code,
    seed: seed | 0,
    /** @type {Map<string, number>} "x,y,z" -> block id */
    edits: new Map(),
    /** @type {Set<string>} chests already opened */
    opened: new Set(),
    day: 1,
    dayFrac: 0.03,
    hostId: null,
    hostName: "",
    /** @type {Map<number, Player>} */
    players: new Map(),
    emptyAt: 0,
  };
}

function roomCard(r) {
  return {
    code: r.code,
    name: r.hostName || "Someone's World",
    players: r.players.size,
    day: r.day,
    waiting: r.players.size === 0,
  };
}

function lobbyList() {
  return [...rooms.values()]
    .sort((a, b) => b.players.size - a.players.size || a.code.localeCompare(b.code))
    .map(roomCard);
}

// ------------------------------------------------------------ sanitizing ----
const num = (v, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (v) => Math.round(v * 100) / 100;

/** Names are generated from a word list on the device; still, never trust the wire. */
function cleanName(v) {
  const s = String(v ?? "").replace(/[^A-Za-z0-9 '-]/g, "").trim().slice(0, 24);
  return s || "Mystery Builder";
}
function cleanColor(v) {
  return /^#[0-9a-fA-F]{6}$/.test(String(v ?? "")) ? String(v) : "#6ee7ff";
}
function cleanWord(v) {
  return String(v ?? "").replace(/[^A-Za-z '-]/g, "").slice(0, 24);
}
function cleanCode(v) {
  return String(v ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}

// --------------------------------------------------------------- sockets ----
const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_MSG_BYTES });

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room, msg, exceptId) {
  const raw = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.id === exceptId) continue;
    if (p.ws.readyState === p.ws.OPEN) p.ws.send(raw);
  }
}

function leaveRoom(p, why = "left") {
  const room = p.room;
  if (!room) return;
  p.room = null;
  room.players.delete(p.id);
  broadcast(room, { t: "gone", id: p.id, name: p.name, why });
  if (room.hostId === p.id) {
    // The world outlives its host: whoever is still building keeps it open.
    const next = room.players.values().next().value;
    if (next) {
      room.hostId = next.id;
      room.hostName = next.name;
      broadcast(room, { t: "host", id: next.id, name: next.name });
    }
  }
  room.emptyAt = room.players.size === 0 ? Date.now() : 0;
}

wss.on("connection", (ws, req) => {
  /** @type {Player} */
  const p = {
    id: nextId++,
    ws,
    name: "Mystery Builder",
    color: "#6ee7ff",
    room: null,
    x: 0, y: 40, z: 0, yaw: 0, mv: 0,
    budget: MSG_BUDGET,
    alive: true,
  };
  ws.player = p;
  void req;

  send(ws, { t: "welcome", id: p.id });

  ws.on("pong", () => (p.alive = true));

  ws.on("message", (data) => {
    if (p.budget-- <= 0) return; // refilled once a second by the tick below
    let m;
    try {
      m = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    const room = p.room;

    switch (m.t) {
      case "hello":
        p.name = cleanName(m.name);
        p.color = cleanColor(m.color);
        send(ws, { t: "me", id: p.id, name: p.name, color: p.color });
        break;

      case "rooms":
        send(ws, { t: "rooms", rooms: lobbyList() });
        break;

      case "host": {
        if (room) leaveRoom(p);
        if (rooms.size >= MAX_ROOMS) {
          send(ws, { t: "nope", why: "This server is full of worlds right now." });
          break;
        }
        const code = newCode();
        if (!code) {
          send(ws, { t: "nope", why: "Could not find a free world code." });
          break;
        }
        const r = makeRoom(code, num(m.seed, 1));
        const edits = Array.isArray(m.edits) ? m.edits.slice(0, MAX_EDITS) : [];
        for (const e of edits) {
          if (!Array.isArray(e) || e.length < 4) continue;
          r.edits.set(`${e[0] | 0},${e[1] | 0},${e[2] | 0}`, e[3] | 0);
        }
        if (Array.isArray(m.opened)) {
          for (const k of m.opened.slice(0, MAX_EDITS)) r.opened.add(String(k).slice(0, 24));
        }
        r.day = clamp(num(m.day, 1) | 0, 1, 100000);
        r.dayFrac = clamp(num(m.dayFrac, 0.03), 0, 1);
        r.hostId = p.id;
        r.hostName = p.name;
        rooms.set(code, r);
        joinRoom(p, r);
        break;
      }

      case "join": {
        const code = cleanCode(m.code);
        const r = rooms.get(code);
        if (!r) {
          send(ws, { t: "nope", why: `No world called ${code || "that"} is open right now.` });
          break;
        }
        if (r.players.size >= MAX_PLAYERS_PER_ROOM) {
          send(ws, { t: "nope", why: "That world is full — try again in a bit." });
          break;
        }
        if (room) leaveRoom(p);
        joinRoom(p, r);
        break;
      }

      case "leave":
        leaveRoom(p);
        send(ws, { t: "left" });
        break;

      case "pose":
        if (!room) break;
        p.x = r2(num(m.x));
        p.y = r2(num(m.y));
        p.z = r2(num(m.z));
        p.yaw = r2(num(m.yaw));
        p.mv = m.mv ? 1 : 0;
        break;

      case "block": {
        if (!room) break;
        const x = m.x | 0, y = m.y | 0, z = m.z | 0, id = m.id | 0;
        if (y < 0 || y > 255) break;
        if (room.edits.size >= MAX_EDITS && !room.edits.has(`${x},${y},${z}`)) break;
        room.edits.set(`${x},${y},${z}`, id);
        broadcast(room, { t: "block", x, y, z, id, by: p.id }, p.id);
        break;
      }

      case "chest": {
        if (!room) break;
        const x = m.x | 0, y = m.y | 0, z = m.z | 0;
        const k = `${x},${y},${z}`;
        if (room.opened.has(k)) break;
        room.opened.add(k);
        room.edits.set(k, 0); // chest block becomes air for everyone
        broadcast(room, { t: "chest", x, y, z, by: p.id, name: p.name }, p.id);
        break;
      }

      case "cheer":
        if (!room) break;
        broadcast(
          room,
          { t: "cheer", w: cleanWord(m.w), x: r2(num(m.x)), y: r2(num(m.y)), z: r2(num(m.z)), name: p.name },
          p.id
        );
        break;

      case "time":
        // Only the host drives the clock, so guests cannot fight over it.
        if (!room || room.hostId !== p.id) break;
        room.day = clamp(num(m.day, room.day) | 0, 1, 100000);
        room.dayFrac = clamp(num(m.dayFrac, room.dayFrac), 0, 1);
        broadcast(room, { t: "time", day: room.day, dayFrac: room.dayFrac }, p.id);
        break;

      case "ping":
        send(ws, { t: "pong" });
        break;
    }
  });

  ws.on("close", () => leaveRoom(p, "gone"));
  ws.on("error", () => leaveRoom(p, "gone"));
});

function joinRoom(p, r) {
  p.room = r;
  r.players.set(p.id, p);
  r.emptyAt = 0;
  if (!r.hostId || !r.players.has(r.hostId)) {
    r.hostId = p.id;
    r.hostName = p.name;
  }
  send(p.ws, {
    t: "joined",
    code: r.code,
    seed: r.seed,
    day: r.day,
    dayFrac: r.dayFrac,
    host: r.hostId === p.id,
    hostName: r.hostName,
    edits: [...r.edits.entries()].map(([k, id]) => {
      const [x, y, z] = k.split(",");
      return [x | 0, y | 0, z | 0, id];
    }),
    opened: [...r.opened],
    players: [...r.players.values()]
      .filter((o) => o.id !== p.id)
      .map((o) => ({ id: o.id, name: o.name, color: o.color, x: o.x, y: o.y, z: o.z, yaw: o.yaw })),
  });
  broadcast(r, { t: "add", p: { id: p.id, name: p.name, color: p.color, x: p.x, y: p.y, z: p.z, yaw: p.yaw } }, p.id);
  console.log(`[room ${r.code}] ${p.name} joined (${r.players.size} playing)`);
}

// ------------------------------------------------------------- heartbeats ---
// Positions go out as one batched snapshot per room instead of a message per
// move, which is what keeps this cheap on a phone hotspot.
setInterval(() => {
  for (const r of rooms.values()) {
    if (r.players.size < 2) continue;
    const all = [...r.players.values()].map((o) => [o.id, o.x, o.y, o.z, o.yaw, o.mv]);
    for (const o of r.players.values()) {
      send(o.ws, { t: "poses", p: all.filter((row) => row[0] !== o.id) });
    }
  }
}, 100);

setInterval(() => {
  for (const ws of wss.clients) {
    const p = ws.player;
    if (p) p.budget = MSG_BUDGET;
    if (p && !p.alive) {
      ws.terminate();
      continue;
    }
    if (p) p.alive = false;
    try {
      ws.ping();
    } catch {
      /* socket already going away */
    }
  }
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (r.players.size === 0 && r.emptyAt && now - r.emptyAt > EMPTY_ROOM_GRACE) {
      rooms.delete(code);
      console.log(`[room ${code}] closed (empty)`);
    }
  }
}, 1000 * 5);

// ------------------------------------------------------------------ boot ----
function addresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list ?? []) {
      if (ni.family === "IPv4" && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`\n  Port ${PORT} is already busy — another Wordcraft server is probably running.`);
    console.error(`  Close it, or pick another port:  PORT=8788 npm run server\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, "0.0.0.0", () => {
  const lan = addresses();
  console.log("");
  console.log("  Wordcraft multiplayer server");
  console.log("  ----------------------------");
  console.log(`  On this computer:  http://localhost:${PORT}`);
  for (const a of lan) console.log(`  On the iPad:       http://${a}:${PORT}`);
  if (!fs.existsSync(DIST)) console.log("  (run `npm run build` so this address serves the game too)");
  console.log("");
  console.log("  Open that address on both devices, tap Play with a Friend, done.");
  console.log("");
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    console.log("\n  Closing worlds. Bye!");
    for (const ws of wss.clients) ws.close(1001, "server stopping");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500);
  });
}
