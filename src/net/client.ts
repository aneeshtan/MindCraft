// Talks to server/index.js over one WebSocket.
//
// The client is deliberately dumb: it forwards what the player does and applies
// what everybody else did. There is no client-side prediction to unwind and no
// authority to argue about, because the only shared state is "which block is at
// this spot" — last write wins, which is exactly how two people building a house
// together expect it to behave.

export type NetStatus = "offline" | "connecting" | "online" | "error";

export interface RoomCard {
  code: string;
  name: string;
  players: number;
  day: number;
  waiting: boolean;
}

export interface PeerInit {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type BlockEdit = [number, number, number, number];
/** [id, x, y, z, yaw, moving] */
export type PoseRow = [number, number, number, number, number, number];

export interface JoinedInfo {
  code: string;
  seed: number;
  day: number;
  dayFrac: number;
  host: boolean;
  hostName: string;
  edits: BlockEdit[];
  opened: string[];
  players: PeerInit[];
}

export interface HostPayload {
  seed: number;
  day: number;
  dayFrac: number;
  edits: BlockEdit[];
  opened: string[];
}

export interface NetHandlers {
  onStatus: (s: NetStatus, detail?: string) => void;
  onRooms: (rooms: RoomCard[]) => void;
  onJoined: (info: JoinedInfo) => void;
  onRejected: (why: string) => void;
  /** An automatic rejoin found no such world — usually the server restarted. */
  onRejoinFailed: (why: string) => void;
  onPeerAdd: (p: PeerInit) => void;
  onPeerGone: (id: number, name: string) => void;
  onPoses: (rows: PoseRow[]) => void;
  onBlock: (x: number, y: number, z: number, id: number) => void;
  onChest: (x: number, y: number, z: number, name: string) => void;
  onCheer: (word: string, x: number, y: number, z: number, name: string) => void;
  onTime: (day: number, dayFrac: number) => void;
  onHostChange: (id: number, name: string) => void;
}

const URL_KEY = "wc_net_url";     // a grown-up typed this one; it always wins
const LAST_KEY = "wc_net_last";   // the address that actually worked last time

/**
 * The server this build belongs to, baked in by Vite at build time
 * (`VITE_WC_SERVER`). This is what makes the iPad "just connect": the website
 * knows its own server, so nobody types an address.
 */
export function configuredServerUrl(): string {
  const raw = (import.meta.env.VITE_WC_SERVER ?? "").trim();
  return raw ? normalizeServerUrl(raw) : "";
}

function loadLastWorking(): string {
  try {
    return localStorage.getItem(LAST_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Every address worth trying, best first:
 *   1. one a grown-up typed in, if any — never second-guess that
 *   2. the address that worked last time
 *   3. wherever this page came from (so `npm run play` on the laptop works)
 *   4. the server this build was made for
 * The client walks the list until a socket opens, then remembers the winner.
 */
export function serverCandidates(): string[] {
  const saved = loadServerUrl().trim();
  if (saved) return [normalizeServerUrl(saved)];
  const list = [loadLastWorking(), defaultServerUrl(), configuredServerUrl()]
    .filter(Boolean)
    .map((u) => normalizeServerUrl(u));
  return [...new Set(list)];
}

const isLocalHost = (host: string): boolean =>
  host === "localhost" ||
  host.endsWith(".local") ||
  /^127\./.test(host) ||
  /^10\./.test(host) ||
  /^192\.168\./.test(host) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(host);

/** The address to try when the player has not typed one: wherever this page came from. */
export function defaultServerUrl(): string {
  if (typeof window === "undefined") return "";
  const loc = window.location;
  if (loc.protocol !== "http:" && loc.protocol !== "https:") return "";
  return `${loc.protocol === "https:" ? "wss" : "ws"}://${loc.host}/ws`;
}

export function loadServerUrl(): string {
  try {
    return localStorage.getItem(URL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveServerUrl(url: string): void {
  try {
    localStorage.setItem(URL_KEY, url);
  } catch {
    /* noop */
  }
}

/**
 * Turn whatever a grown-up typed into a WebSocket URL.
 * "192.168.1.20" and "wordcraft.fly.dev" both need to just work.
 */
export function normalizeServerUrl(input: string): string {
  const raw = input.trim();
  if (!raw) return defaultServerUrl();
  let url = raw;
  if (/^https:\/\//i.test(url)) url = "wss://" + url.slice(8);
  else if (/^http:\/\//i.test(url)) url = "ws://" + url.slice(7);
  else if (!/^wss?:\/\//i.test(url)) {
    const hostOnly = url.split("/")[0].split(":")[0];
    const hasPort = /:\d+/.test(url.split("/")[0]);
    if (isLocalHost(hostOnly)) url = `ws://${hasPort ? url : `${url.replace(/\/+$/, "")}:8787`}`;
    else url = `wss://${url}`;
  }
  try {
    const u = new URL(url);
    if (u.pathname === "/" || u.pathname === "") u.pathname = "/ws";
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}

/** Browsers refuse a plain ws:// socket from an https:// page. Say so in words a human can act on. */
export function mixedContentWarning(url: string): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.protocol === "https:" && url.startsWith("ws://")) {
    return "This page is on https, so it can only reach a server address that starts with https/wss. Open the game from the server's own address instead.";
  }
  return null;
}

export class NetClient {
  handlers: Partial<NetHandlers> = {};
  status: NetStatus = "offline";
  myId = 0;
  code: string | null = null;
  isHost = false;
  url = "";

  private ws: WebSocket | null = null;
  private name = "";
  private color = "";
  private retry = 0;
  private retryTimer = 0;
  private candidates: string[] = [];
  private candIndex = 0;
  private probeTimer = 0;
  private wanted = false;   // player asked to be online (vs. we closed on purpose)
  private rejoin: string | null = null;
  private rejoinPending = false;
  private poseTimer = 0;
  private lastPose = { x: 0, y: 0, z: 0, yaw: 0, mv: 0 };

  setIdentity(name: string, color: string): void {
    this.name = name;
    this.color = color;
    this.send({ t: "hello", name, color });
  }

  /** Connect to one specific address — what the "Change server" box does. */
  connect(url: string): void {
    this.connectAuto([normalizeServerUrl(url)]);
  }

  /** Try each address in turn and keep the first that answers. */
  connectAuto(candidates: string[]): void {
    this.candidates = candidates.filter(Boolean);
    this.candIndex = 0;
    this.retry = 0;
    this.wanted = true;
    window.clearTimeout(this.retryTimer);
    if (!this.candidates.length) {
      this.setStatus("error", "No server address to try. Tap “Change server” and type one.");
      return;
    }
    this.open();
  }

  /** This candidate is not answering — move to the next one. */
  private nextCandidate(reason: string): boolean {
    if (this.candIndex + 1 >= this.candidates.length) return false;
    this.candIndex++;
    this.setStatus("connecting", reason);
    this.open();
    return true;
  }

  private open(): void {
    this.closeSocket();
    window.clearTimeout(this.probeTimer);

    // Skip any candidate the browser would refuse outright (a plain ws://
    // server from an https:// page), so a bad one never blocks a good one.
    while (this.candIndex < this.candidates.length) {
      const warn = mixedContentWarning(this.candidates[this.candIndex]);
      if (!warn) break;
      if (this.candIndex + 1 >= this.candidates.length) {
        this.setStatus("error", warn);
        return;
      }
      this.candIndex++;
    }

    this.url = this.candidates[this.candIndex] ?? "";
    if (!this.url) {
      this.setStatus("error", "Could not reach a Wordcraft server.");
      return;
    }
    this.setStatus("connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.setStatus("error", "That address does not look like a server.");
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.retry = 0;
      window.clearTimeout(this.probeTimer);
      // Remember the winner and try it first next time.
      try {
        localStorage.setItem(LAST_KEY, this.url);
      } catch {
        /* noop */
      }
      this.candidates = [this.url, ...this.candidates.filter((c) => c !== this.url)];
      this.candIndex = 0;
      this.setStatus("online");
      if (this.name) this.send({ t: "hello", name: this.name, color: this.color });
      if (this.rejoin) {
        this.rejoinPending = true;
        this.send({ t: "join", code: this.rejoin });
      } else {
        this.send({ t: "rooms" });
      }
    };

    ws.onmessage = (ev) => this.handle(ev.data);

    ws.onclose = () => {
      this.ws = null;
      window.clearTimeout(this.probeTimer);
      if (!this.wanted) {
        this.setStatus("offline");
        return;
      }
      // Never got a word out of this address: try the next one straight away.
      if (this.status === "connecting" && this.nextCandidate("Trying another address…")) return;
      // Keep the room code so a dropped iPad walks straight back into the world.
      this.rejoin = this.code ?? this.rejoin;
      this.setStatus("connecting", "Reconnecting…");
      this.scheduleRetry();
    };

    ws.onerror = () => {
      // onclose always follows, and that is where the fallback lives.
    };

    // A dead address can hang instead of failing; do not wait forever for it.
    this.probeTimer = window.setTimeout(() => {
      if (this.ws !== ws || ws.readyState === WebSocket.OPEN) return;
      this.closeSocket();
      if (!this.nextCandidate("Trying another address…")) {
        this.setStatus("error", "Could not reach the Wordcraft server. Is it running?");
        this.scheduleRetry();
      }
    }, 4500);
  }

  private scheduleRetry(): void {
    this.retry = Math.min(this.retry + 1, 6);
    const wait = Math.min(8000, 400 * 2 ** this.retry);
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => {
      if (!this.wanted) return;
      this.candIndex = 0; // start again from the best address
      this.open();
    }, wait);
  }

  disconnect(): void {
    this.wanted = false;
    this.rejoin = null;
    this.code = null;
    this.isHost = false;
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.probeTimer);
    this.closeSocket();
    this.setStatus("offline");
  }

  private closeSocket(): void {
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try {
      ws.close();
    } catch {
      /* already closed */
    }
  }

  private setStatus(s: NetStatus, detail?: string): void {
    this.status = s;
    this.handlers.onStatus?.(s, detail);
  }

  private send(msg: Record<string, unknown>): void {
    const ws = this.ws;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  // ------------------------------------------------------------- actions ---
  refreshRooms(): void {
    this.send({ t: "rooms" });
  }

  hostWorld(payload: HostPayload): void {
    this.rejoinPending = false;
    this.rejoin = null;
    this.send({ t: "host", ...payload });
  }

  joinRoom(code: string): void {
    this.rejoinPending = false;
    this.rejoin = code.toUpperCase();
    this.send({ t: "join", code: code.toUpperCase() });
  }

  leaveRoom(): void {
    this.send({ t: "leave" });
    this.code = null;
    this.isHost = false;
    this.rejoin = null;
  }

  /** Called every frame; only actually sends ~12x a second, and only when something moved. */
  sendPose(x: number, y: number, z: number, yaw: number, moving: boolean, dt: number): void {
    if (!this.code) return;
    this.poseTimer -= dt;
    if (this.poseTimer > 0) return;
    this.poseTimer = 1 / 12;
    const mv = moving ? 1 : 0;
    const p = this.lastPose;
    if (Math.abs(p.x - x) < 0.02 && Math.abs(p.y - y) < 0.02 && Math.abs(p.z - z) < 0.02 && Math.abs(p.yaw - yaw) < 0.02 && p.mv === mv) {
      return;
    }
    this.lastPose = { x, y, z, yaw, mv };
    this.send({ t: "pose", x, y, z, yaw, mv });
  }

  sendBlock(x: number, y: number, z: number, id: number): void {
    if (this.code) this.send({ t: "block", x, y, z, id });
  }

  sendChest(x: number, y: number, z: number): void {
    if (this.code) this.send({ t: "chest", x, y, z });
  }

  sendCheer(word: string, x: number, y: number, z: number): void {
    if (this.code) this.send({ t: "cheer", w: word, x, y, z });
  }

  sendTime(day: number, dayFrac: number): void {
    if (this.code && this.isHost) this.send({ t: "time", day, dayFrac });
  }

  // ------------------------------------------------------------ incoming ---
  private handle(data: unknown): void {
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(String(data));
    } catch {
      return;
    }
    const h = this.handlers;
    switch (m.t) {
      case "welcome":
        this.myId = Number(m.id) || 0;
        break;
      case "rooms":
        h.onRooms?.((m.rooms as RoomCard[]) ?? []);
        break;
      case "joined": {
        this.rejoinPending = false;
        const info = m as unknown as JoinedInfo;
        this.code = info.code;
        this.isHost = !!info.host;
        this.rejoin = info.code;
        h.onJoined?.(info);
        break;
      }
      case "nope": {
        const why = String(m.why ?? "That did not work.");
        const wasRejoin = this.rejoinPending;
        this.rejoinPending = false;
        this.rejoin = null;
        this.code = null;
        this.isHost = false;
        if (wasRejoin) h.onRejoinFailed?.(why);
        else h.onRejected?.(why);
        break;
      }
      case "left":
        this.code = null;
        this.isHost = false;
        break;
      case "add":
        h.onPeerAdd?.(m.p as PeerInit);
        break;
      case "gone":
        h.onPeerGone?.(Number(m.id), String(m.name ?? "Someone"));
        break;
      case "poses":
        h.onPoses?.((m.p as PoseRow[]) ?? []);
        break;
      case "block":
        h.onBlock?.(Number(m.x), Number(m.y), Number(m.z), Number(m.id));
        break;
      case "chest":
        h.onChest?.(Number(m.x), Number(m.y), Number(m.z), String(m.name ?? "A friend"));
        break;
      case "cheer":
        h.onCheer?.(String(m.w ?? ""), Number(m.x), Number(m.y), Number(m.z), String(m.name ?? "A friend"));
        break;
      case "time":
        h.onTime?.(Number(m.day), Number(m.dayFrac));
        break;
      case "host":
        this.isHost = Number(m.id) === this.myId;
        h.onHostChange?.(Number(m.id), String(m.name ?? ""));
        break;
    }
  }
}
