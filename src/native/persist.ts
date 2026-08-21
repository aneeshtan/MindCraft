// Keeps the game's localStorage mirrored into native Preferences (UserDefaults).
//
// The whole of Wordcraft — the world, the learned words, the awards — lives in
// localStorage. Inside WKWebView that store is real but evictable: iOS can
// reclaim it under storage pressure, and a kid would open the app to find their
// world gone. UserDefaults is durable and rides along with the device backup,
// so we mirror writes there and restore on launch.
//
// Mirroring by wrapping setItem keeps all ~19 existing call sites synchronous
// and untouched; only the restore at boot is async.
import { Preferences } from "@capacitor/preferences";
import { isNative } from "./platform";

const PREFIX = "wc_";
const INDEX_KEY = "wc__keys";

let mirroring = false;
const pending = new Map<string, string | null>();
let flushHandle: number | null = null;

function scheduleFlush(): void {
  if (flushHandle !== null) return;
  flushHandle = window.setTimeout(() => {
    flushHandle = null;
    void flush();
  }, 400);
}

async function flush(): Promise<void> {
  if (!pending.size) return;
  const batch = Array.from(pending.entries());
  pending.clear();
  for (const [k, v] of batch) {
    try {
      if (v === null) await Preferences.remove({ key: k });
      else await Preferences.set({ key: k, value: v });
    } catch {
      /* a failed mirror must never break the game */
    }
  }
  try {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
    await Preferences.set({ key: INDEX_KEY, value: JSON.stringify(keys) });
  } catch {
    /* noop */
  }
}

/**
 * Pull anything the web layer is missing back out of Preferences. Runs before
 * React mounts so the first read of localStorage already sees restored data.
 */
export async function restoreNativeStorage(): Promise<void> {
  if (!isNative()) return;
  try {
    const idx = await Preferences.get({ key: INDEX_KEY });
    if (!idx.value) return;
    const keys = JSON.parse(idx.value) as string[];
    for (const k of keys) {
      if (localStorage.getItem(k) !== null) continue; // web copy wins
      const v = await Preferences.get({ key: k });
      if (v.value !== null && v.value !== undefined) localStorage.setItem(k, v.value);
    }
  } catch {
    /* first launch, or unreadable — nothing to restore */
  }
}

/** Wrap localStorage so every wc_* write also lands in Preferences. */
export function startNativeMirror(): void {
  if (!isNative() || mirroring) return;
  mirroring = true;

  const proto = Object.getPrototypeOf(localStorage) as Storage;
  const rawSet = proto.setItem.bind(localStorage);
  const rawRemove = proto.removeItem.bind(localStorage);

  localStorage.setItem = (key: string, value: string) => {
    rawSet(key, value);
    if (key.startsWith(PREFIX)) {
      pending.set(key, value);
      scheduleFlush();
    }
  };
  localStorage.removeItem = (key: string) => {
    rawRemove(key);
    if (key.startsWith(PREFIX)) {
      pending.set(key, null);
      scheduleFlush();
    }
  };

  // belt and braces: never lose the last few seconds on backgrounding
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });
}
