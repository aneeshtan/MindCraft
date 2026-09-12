// Native speech recognition for the iOS build.
//
// WKWebView does not expose webkitSpeechRecognition — only Safari proper does —
// so the wrapped app would otherwise lose every "say it" step and fall through
// to the letter-tap game. This routes recognition to SFSpeechRecognizer via the
// app's own WordcraftSpeech plugin (ios/App/App/WordcraftSpeechPlugin.swift),
// which is the better engine anyway: it runs on-device, so it keeps working
// with no network, and it can be biased toward the word being taught.
//
// The contract deliberately matches the web implementation exactly, so the
// cards do not care which backend answered.
import { registerPlugin } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { isNative } from "./platform";

export type ListenReason = "spoke" | "silent" | "denied" | "unsupported";

export interface ListenHandle {
  stop: () => void;
}

export interface ListenOptions {
  onPartial?: (text: string) => void;
  onDone: (heard: string, reason: ListenReason) => void;
  maxMs?: number;
  /** the word on screen — biases the recogniser toward it */
  target?: string;
}

interface WordcraftSpeechPlugin {
  available(): Promise<{ available: boolean; onDevice: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  start(opts: { target?: string }): Promise<{ started: boolean }>;
  stop(): Promise<void>;
  haptic(opts: { style?: string }): Promise<void>;
  addListener(
    event: "partial" | "final",
    cb: (data: { transcript: string }) => void
  ): Promise<PluginListenerHandle>;
}

const Speech = registerPlugin<WordcraftSpeechPlugin>("WordcraftSpeech");

let availabilityCache: boolean | null = null;

/** Light native buzz — no-op on web. Success feels like a gold star. */
export function nativeHaptic(style: "success" | "warning" | "error" | "impact" = "success"): void {
  if (!isNative()) return;
  void Speech.haptic({ style }).catch(() => undefined);
}

/** Cached because it is asked on every card render. */
export async function nativeSpeechAvailable(): Promise<boolean> {
  if (availabilityCache !== null) return availabilityCache;
  try {
    const r = await Speech.available();
    availabilityCache = !!r.available;
  } catch {
    availabilityCache = false;
  }
  return availabilityCache;
}

export function listenNative(opts: ListenOptions): ListenHandle {
  let finished = false;
  let heard = "";
  let timer: number | null = null;
  let partialSub: PluginListenerHandle | null = null;
  let finalSub: PluginListenerHandle | null = null;

  const cleanup = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    partialSub?.remove().catch(() => undefined);
    finalSub?.remove().catch(() => undefined);
    partialSub = null;
    finalSub = null;
    Speech.stop().catch(() => undefined);
  };

  const finish = (reason?: ListenReason) => {
    if (finished) return;
    finished = true;
    cleanup();
    const text = heard.trim();
    opts.onDone(text, reason ?? (text ? "spoke" : "silent"));
  };

  void (async () => {
    try {
      if (!(await nativeSpeechAvailable())) {
        finish("unsupported");
        return;
      }
      const perm = await Speech.requestPermission();
      if (!perm.granted) {
        finish("denied");
        return;
      }
      if (finished) return;

      partialSub = await Speech.addListener("partial", (d) => {
        // SFSpeechRecognizer reports the whole running transcript, so this
        // replaces rather than appends — appending is what made the web path
        // duplicate every word.
        if (d?.transcript) {
          heard = d.transcript;
          opts.onPartial?.(d.transcript);
        }
      });
      finalSub = await Speech.addListener("final", (d) => {
        if (d?.transcript) heard = d.transcript;
        finish();
      });

      if (finished) return;
      await Speech.start({ target: opts.target });
    } catch {
      finish("unsupported");
    }
  })();

  timer = window.setTimeout(() => finish(), opts.maxMs ?? 7000);

  return {
    stop: () => {
      if (finished) return;
      finished = true;
      cleanup();
    },
  };
}
