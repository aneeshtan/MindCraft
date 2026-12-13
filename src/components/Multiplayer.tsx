import { useEffect, useRef, useState } from "react";
import { sfx } from "../game/audio";
import type { FriendInfo } from "../game/engine";
import type { NetStatus, RoomCard } from "../net/client";
import type { Identity } from "../net/names";
import { IconX, IconPlay, IconRefresh, IconStar, IconNeedle } from "./icons";
import { ParentPinGate } from "./ParentPin";
import { Veil } from "./Screens";

/** A little round-headed buddy that stands in for a player, in their body colour. */
function Blob({ color, size = 18 }: { color: string; size?: number }) {
  return <span className="mp-blob" style={{ width: size, height: size, background: color }} />;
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
    <div className="cc-veil absolute inset-0 flex items-center justify-center p-2 sm:p-5" style={{ zIndex: 70 }}>
      <div className="wc-panel mp-panel w-full max-w-2xl p-4 sm:p-6 anim-pop relative max-h-full overflow-y-auto">
        <button onClick={p.onClose} className="wc-btn wc-btn-soft cc-round cc-close" aria-label="Close">
          <IconX size={18} />
        </button>

        <h2 className="cc-title text-[26px] sm:text-4xl pr-12">Play with a Friend</h2>
        <p className="text-[13px] sm:text-sm cc-sub mt-1 pr-10">
          No sign-up, no passwords — just a silly name and a world to share.
        </p>

        {/* who you are */}
        <div className="cc-inset cc-inset-blue mt-3 sm:mt-4 px-3 py-2.5 flex items-center gap-3">
          <span className="anim-floaty inline-flex">
            <Blob color={p.identity.color} size={42} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="cc-label">YOU ARE</p>
            <p className="cc-title text-xl sm:text-2xl truncate">{p.identity.name}</p>
          </div>
          <button
            className="wc-btn wc-btn-pink mp-small shrink-0"
            onClick={() => {
              sfx.click();
              p.onReroll();
            }}
          >
            <IconRefresh size={17} /> New name
          </button>
        </div>

        {/* connection */}
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <span className={`wc-chip mp-status is-${p.status}`}>
            <span className={`mp-dot ${p.status === "connecting" ? "is-busy" : ""}`} />
            {STATUS_TEXT[p.status]}
          </span>
          {p.currentCode && <span className="wc-chip mp-status hud-chip-treasure">In world {p.currentCode}</span>}
          {p.status === "online" && (
            <span className="text-[12px] font-bold text-cc-ink-soft truncate max-w-[46%]">
              on {prettyHost(p.serverUrl)}
              {p.customServer ? " (custom)" : ""}
            </span>
          )}
          <button
            className="mp-quiet ml-auto"
            onClick={() => {
              sfx.click();
              if (showServer) setShowServer(false);
              else setAskPin(true);
            }}
          >
            {showServer ? "Hide server" : "Server settings"}
          </button>
        </div>

        {p.detail && <p className="text-[13px] font-extrabold cc-warm mt-2">{p.detail}</p>}

        {showServer && (
          <div className="cc-inset mt-2 px-3.5 py-3">
            <p className="cc-label">SERVER ADDRESS</p>
            <div className="flex gap-2 mt-1.5">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="192.168.1.20:8787"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="cc-input flex-1 min-w-0 px-3.5 py-2 text-[15px]"
              />
              <button
                className="wc-btn wc-btn-blue mp-small"
                onClick={() => {
                  sfx.click();
                  p.onConnect(url);
                }}
              >
                Connect
              </button>
            </div>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <p className="text-[12px] font-bold text-cc-ink-soft flex-1 min-w-[200px]">
                {p.usualServer ? (
                  <>
                    Normally there is nothing to do here — this game plays on{" "}
                    <b className="text-cc-ink">{prettyHost(p.usualServer)}</b> on its own. Type an address only to use a
                    different server, like a laptop running <b className="text-cc-ink">npm run play</b>.
                  </>
                ) : (
                  <>
                    Run <b className="text-cc-ink">npm run play</b> on the computer — it prints the address to type here.
                  </>
                )}
              </p>
              {p.customServer && (
                <button
                  className="wc-btn wc-btn-soft mp-small"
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
        <div className="mt-3 sm:mt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="cc-title text-lg flex items-center gap-2">
              <IconStar size={18} className="cc-star" /> Worlds you can join
            </p>
            <button
              className="wc-btn wc-btn-soft mp-small"
              disabled={!online}
              onClick={() => {
                sfx.click();
                p.onRefresh();
              }}
            >
              <IconRefresh size={15} /> Refresh
            </button>
          </div>

          <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
            {p.rooms.map((r) => (
              <button
                key={r.code}
                className="wc-btn wc-btn-soft mp-room"
                onClick={() => {
                  sfx.click();
                  p.onJoin(r.code);
                }}
              >
                <span className="mp-code">{r.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block cc-title text-[16px] truncate">{r.name}</span>
                  <span className="block text-[12px] font-extrabold text-cc-ink-soft font-sans">
                    {r.waiting ? "waiting for players" : `${r.players} playing`} · day {r.day}
                  </span>
                </span>
                <span className="mp-go">JOIN</span>
              </button>
            ))}
            {online && p.rooms.length === 0 && (
              <p className="cc-inset cc-inset-dashed text-[13px] cc-sub sm:col-span-2 px-3.5 py-3">
                Nobody has opened a world yet. Tap “Open My World” below and read your code out loud!
              </p>
            )}
            {!online && (
              <p className="cc-inset cc-inset-dashed text-[13px] cc-sub sm:col-span-2 px-3.5 py-3">
                Connect to a server to see the worlds your family has open.
              </p>
            )}
          </div>
        </div>

        {/* host + code entry */}
        <div className="mt-3 sm:mt-4 flex flex-col sm:flex-row gap-3 sm:items-stretch">
          <button
            className="wc-btn wc-btn-green mp-host flex-1"
            disabled={!online}
            onClick={() => {
              sfx.click();
              p.onHost();
            }}
          >
            <IconPlay size={22} /> Open My World
          </button>
          <div className="flex gap-2 flex-1">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
              placeholder="CODE"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="cc-input mp-code-input w-full min-w-0"
            />
            <button
              className="wc-btn wc-btn-blue mp-join shrink-0"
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

        <p className="text-[12px] font-bold text-cc-ink-soft mt-3">
          Opening your world shares the world you have been building. Your words, stars and awards always stay
          private on this device.
        </p>
      </div>

      {askPin && (
        <Veil z={75} veil="calm">
          <div className="wc-panel wc-dialog max-w-sm anim-pop">
            <div className="wc-dialog-body wc-pin-host" style={{ paddingTop: "1.25rem" }}>
              <ParentPinGate
                title="Server settings"
                reason="Enter your Parent PIN to change which server this device talks to."
                onUnlock={() => {
                  setAskPin(false);
                  setShowServer(true);
                }}
                onCancel={() => setAskPin(false)}
              />
            </div>
          </div>
        </Veil>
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
    /* iPad: down the left edge under the hearts. Phone: a row under the quest banner (see hud.css). */
    <div className="mp-friends" style={{ zIndex: 24 }}>
      {friends.length === 0 ? (
        <span className="wc-chip mp-friend mp-waiting">
          <span className="mp-dot is-busy" />
          World {code} · waiting for a friend
        </span>
      ) : (
        friends.slice(0, 4).map((f) => (
          <button
            key={f.id}
            className="wc-chip mp-friend"
            onClick={() => {
              if (cooldown > 0) return;
              sfx.click();
              onWarp(f.id);
              setCooldown(5);
            }}
            aria-label={`Go to ${f.name}`}
          >
            <Blob color={f.color} size={26} />
            {/* needle points the way to turn to face them */}
            <span className="hud-needle" style={{ transform: `rotate(${-f.bearing}rad)`, color: f.color }}>
              <IconNeedle size={13} />
            </span>
            <span className="mp-name font-display max-w-[130px] truncate">{f.name}</span>
            <span className="text-[12px] font-black text-cc-ink-soft">{Math.round(f.dist)}m</span>
            <span className={`mp-go ${cooldown > 0 ? "is-wait" : ""}`}>{cooldown > 0 ? `${cooldown}s` : "GO"}</span>
          </button>
        ))
      )}
    </div>
  );
}
