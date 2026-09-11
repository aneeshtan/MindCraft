// Light taps on iOS (and a short vibrate on web) when something satisfying happens.
// Speech plugin already lives in the native app, so haptics ride along there
// instead of adding another Capacitor package.
import { registerPlugin } from "@capacitor/core";
import { isNative } from "./platform";

interface HapticBridge {
  haptic(opts: { style?: string }): Promise<void>;
}

const Speech = registerPlugin<HapticBridge>("WordcraftSpeech");

export type HapticStyle = "light" | "medium" | "success";

export function haptic(style: HapticStyle = "light"): void {
  if (isNative()) {
    void Speech.haptic({ style }).catch(() => undefined);
    return;
  }
  try {
    navigator.vibrate?.(style === "light" ? 10 : 18);
  } catch {
    /* vibrate is optional */
  }
}
