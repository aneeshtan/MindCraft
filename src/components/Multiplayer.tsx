import { useEffect, useRef, useState } from "react";
import { sfx } from "../game/audio";
import type { FriendInfo } from "../game/engine";
import type { NetStatus, RoomCard } from "../net/client";
import type { Identity } from "../net/names";
import { IconX, IconPlay, IconRotate, IconStar } from "./icons";
import { ParentPinGate } from "./ParentPin";

/** Little coloured square that stands in for a player, matching their body. */
function Blob({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <span
      className="inline-block border-2 border-black shrink-0"
      style={{ width: size, height: size, background: color }}
    />
  );
}

/** "wss://wordcraft.ctrlaltl.com/ws" reads better as "wordcraft.ctrlaltl.com". */
function prettyHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^wss?:\/\//, "").replace(/\/ws$/, "");
  }
}

const STATUS_TEXT: Record<NetStatus, string> = {
  offline: "Not connected",
  connecting: "Looking for the server…",
  online: "Connected!",
  error: "Could not connect",
};

const STATUS_COLOR: Record<NetStatus, string> = {
  offline: "#9aa4b4",
  connecting: "#ffd83d",
  online: "#7dff8a",
  error: "#ff8a8a",
};

interface LobbyProps {
  identity: Identity;
  status: NetStatus;
  detail: string;
  rooms: RoomCard[];
  serverUrl: string;
  /** The server this build belongs to — what everyone gets without doing anything. */
  usualServer: string;
  /** True when a grown-up has pinned a different address on this device. */
  customServer: boolean;
  currentCode: string | null;
  onReroll: () => void;
  onConnect: (url: string) => void;
  onRefresh: () => void;
  onHost: () => void;
  onJoin: (code: string) => void;
  onClose: () => void;
}

export function MultiplayerScreen(p: LobbyProps) {
  const [url, setUrl] = useState(p.customServer ? p.serverUrl : "");
  const [code, setCode] = useState("");
  // The address box can point the app at any server. A five-year-old must not
  // reach that without a grown-up, so it stays behind the parent PIN. The
  // usual server still connects on its own when the lobby opens.
  const [showServer, setShowServer] = useState(false);
  const [askPin, setAskPin] = useState(false);
  const refreshRef = useRef(p.onRefresh);
  refreshRef.current = p.onRefresh;

  useEffect(() => setUrl(p.customServer ? p.serverUrl : ""), [p.serverUrl, p.customServer]);

  // Keep the world list warm while the lobby is open, so a world your friend
  // opens a second after you arrived still shows up without any tapping.
  useEffect(() => {
    if (p.status !== "online") return;
    const id = window.setInterval(() => refreshRef.current(), 2500);
    return () => window.clearInterval(id);
  }, [p.status]);

  const online = p.status === "online";

  return (
    <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-5" style={{ zIndex: 70, background: "rgba(6,8,16,0.82)" }}>
      <div className="wc-panel w-full max-w-2xl p-4 sm:p-6 anim-pop relative max-h-full overflow-y-auto">
        <button onClick={p.onClose} className="absolute top-2.5 right-2.5 wc-btn px-2.5 py-2" aria-label="Close">
          <IconX size={15} />
        </button>

        <h2 className="font-display text-2xl sm:text-3xl text-[#6ee7ff] pixel-shadow pr-10">Play with a Friend</h2>
        <p className="text-[12px] font-bold text-white/55 mt-1">
          No sign-up, no passwords — just a silly name and a world to share.
        </p>

        {/* who you are */}
        <div className="wc-panel mt-4 px-3.5 py-3 flex items-center gap-3" style={{ background: "rgba(12,14,22,0.9)" }}>
          <Blob color={p.identity.color} size={26} />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black tracking-widest text-white/45">YOU ARE</p>
            <p className="font-display text-lg sm:text-xl text-white pixel-shadow truncate">{p.identity.name}</p>
          </div>
          <button
            className="wc-btn px-3 py-2 text-[12px] shrink-0"
            onClick={() => {
              sfx.click();
              p.onReroll();
            }}
          >
            <IconRotate size={15} /> New name
          </button>
        </div>

        {/* connection */}
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <span className="wc-panel px-2.5 py-1.5 text-[12px] font-black flex items-center gap-2" style={{ color: STATUS_COLOR[p.status] }}>
            <span className="inline-block w-2.5 h-2.5 border-2 border-black" style={{ background: STATUS_COLOR[p.status] }} />
            {STATUS_TEXT[p.status]}
          </span>
          {p.currentCode && (
            <span className="wc-panel px-2.5 py-1.5 text-[12px] font-black text-[#ffd83d]">In world {p.currentCode}</span>
          )}
          {p.status === "online" && (
            <span className="text-[11px] font-bold text-white/40 truncate max-w-[46%]">
              on {prettyHost(p.serverUrl)}
              {p.customServer ? " (custom)" : ""}
            </span>
          )}
          <button
            className="wc-btn px-2.5 py-1.5 text-[11px] ml-auto"
            onClick={() => {
              sfx.click();
              if (showServer) setShowServer(false);
              else setAskPin(true);
            }}
          >
            {showServer ? "Hide server" : "Server settings"}
          </button>
        </div>

        {p.detail && <p className="text-[12px] font-bold text-[#ffb37a] mt-2">{p.detail}</p>}

        {showServer && (
          <div className="wc-panel mt-2 px-3.5 py-3" style={{ background: "rgba(12,14,22,0.9)" }}>
            <p className="text-[10px] font-black tracking-widest text-white/45">SERVER ADDRESS</p>
            <div className="flex gap-2 mt-1.5">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="192.168.1.20:8787"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="flex-1 min-w-0 bg-black/50 border-2 border-black px-3 py-2 text-sm font-bold text-white outline-none focus:border-[#6ee7ff]"
              />
              <button
                className="wc-btn wc-btn-blue px-3 py-2 text-sm"
                onClick={() => {
                  sfx.click();
                  p.onConnect(url);
                }}
              >
                Connect
              </button>
            </div>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <p className="text-[11px] font-bold text-white/45 flex-1 min-w-[200px]">
                {p.usualServer ? (
                  <>
                    Normally there is nothing to do here — this game plays on{" "}
                    <b className="text-white/70">{prettyHost(p.usualServer)}</b> on its own. Type an address only to use a
                    different server, like a laptop running <b className="text-white/70">npm run play</b>.
                  </>
                ) : (
                  <>
                    Run <b className="text-white/70">npm run play</b> on the computer — it prints the address to type here.
                  </>
                )}
              </p>
              {p.customServer && (
                <button
                  className="wc-btn px-2.5 py-1.5 text-[11px]"
                  onClick={() => {
                    sfx.click();
                    setUrl("");
                    p.onConnect("");
                  }}
                >
                  Use the usual server
                </button>
              )}
            </div>
          </div>
        )}

        {/* worlds */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm text-[#ffd83d] pixel-shadow flex items-center gap-2">
              <IconStar size={15} /> Worlds you can join
            </p>
            <button
              className="wc-btn px-2.5 py-1.5 text-[11px]"
              disabled={!online}
              onClick={() => {
                sfx.click();
                p.onRefresh();
              }}
            >
              <IconRotate size={13} /> Refresh
            </button>
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {p.rooms.map((r) => (
              <button
                key={r.code}
                className="wc-btn text-left px-3 py-3 flex items-center gap-3"
                onClick={() => {
                  sfx.click();
                  p.onJoin(r.code);
                }}
              >
                <span className="font-display text-xl text-[#ffd83d] pixel-shadow">{r.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[13px] text-white truncate">{r.name}</span>
                  <span className="block text-[11px] font-bold text-white/55">
                    {r.waiting ? "waiting for players" : `${r.players} playing`} · day {r.day}
                  </span>
                </span>
              </button>
            ))}
            {online && p.rooms.length === 0 && (
              <p className="text-[12px] font-bold text-white/45 sm:col-span-2 py-2">
                Nobody has opened a world yet. Tap “Open My World” below and read your code out loud!
              </p>
            )}
            {!online && (
              <p className="text-[12px] font-bold text-white/45 sm:col-span-2 py-2">
                Connect to a server to see the worlds your family has open.
              </p>
            )}
          </div>
        </div>

        {/* host + code entry */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2 sm:items-stretch">
          <button
            className="wc-btn wc-btn-green py-3 px-4 text-lg flex-1"
            disabled={!online}
            onClick={() => {
              sfx.click();
              p.onHost();
            }}
          >
            <IconPlay size={20} /> Open My World
          </button>
          <div className="flex gap-2 flex-1">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
              placeholder="CODE"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="w-full min-w-0 bg-black/50 border-2 border-black px-3 py-2 font-display text-2xl tracking-[0.4em] text-center text-[#ffd83d] outline-none focus:border-[#6ee7ff]"
            />
            <button
              className="wc-btn wc-btn-blue px-4 text-sm shrink-0"
              disabled={!online || code.length !== 4}
              onClick={() => {
                sfx.click();
                p.onJoin(code);
              }}
            >
              Join
            </button>
          </div>
        </div>

        <p className="text-[11px] font-bold text-white/40 mt-3">
          Opening your world shares the world you have been building. Your words, stars and awards always stay
          private on this device.
        </p>
      </div>

      {askPin && (
        <div className="absolute inset-0 flex items-center justify-center p-4" style={{ background: "rgba(6,8,16,0.88)" }}>
          <div className="wc-panel p-6 w-full max-w-sm anim-pop">
            <ParentPinGate
              title="Server settings"
              reason="Enter your Parent PIN to change which server this iPad talks to."
              onUnlock={() => {
                setAskPin(false);
                setShowServer(true);
              }}
              onCancel={() => setAskPin(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** The in-game "where is everyone" panel: a compass per friend, and a way to get there. */
export function FriendsBar({
  friends,
  code,
  onWarp,
}: {
  friends: FriendInfo[];
  code: string;
  onWarp: (id: number) => void;
}) {
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  return (
    /* Left edge, mid-height: clear of the hearts above and the joystick below. */
    <div className="absolute left-0 top-[46%] -translate-y-1/2 p-2 sm:p-3 flex flex-col gap-1.5 items-start pointer-events-auto" style={{ zIndex: 24 }}>
      {friends.length === 0 ? (
        <span className="wc-panel px-2.5 py-1.5 font-display text-[12px] text-[#6ee7ff] pixel-shadow">
          World {code} · waiting for a friend
        </span>
      ) : (
        friends.slice(0, 4).map((f) => (
          <button
            key={f.id}
            className="wc-panel px-2.5 py-1.5 flex items-center gap-2 hover:brightness-125 active:translate-y-[2px]"
            style={{ background: "rgba(10,12,18,0.86)" }}
            onClick={() => {
              if (cooldown > 0) return;
              sfx.click();
              onWarp(f.id);
              setCooldown(5);
            }}
            aria-label={`Go to ${f.name}`}
          >
            <Blob color={f.color} />
            {/* arrow points the way to turn to face them */}
            <span
              className="inline-block text-[13px] leading-none"
              style={{ transform: `rotate(${-f.bearing}rad)`, color: f.color }}
            >
              ▲
            </span>
            <span className="font-display text-[12px] text-white pixel-shadow max-w-[130px] truncate">{f.name}</span>
            <span className="text-[11px] font-black text-white/60">{Math.round(f.dist)}m</span>
            <span className="text-[10px] font-black tracking-wider" style={{ color: cooldown > 0 ? "#9aa4b4" : "#7dff8a" }}>
              {cooldown > 0 ? `${cooldown}s` : "GO"}
            </span>
          </button>
        ))
      )}
    </div>
  );
}
