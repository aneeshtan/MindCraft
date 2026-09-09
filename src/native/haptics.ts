// Touch feedback. On iOS this is a real UIImpactFeedbackGenerator via the
// native plugin; on web it is a short Vibration API pulse where the browser
// allows it (desktop Chrome often no-ops, which is fine).
import { isNative } from "./platform";
import { nativeHaptic } from "./speech";

export type HapticStyle = "light" | "medium" | "heavy";

export function playHaptic(style: HapticStyle = "light"): void {
  if (isNative()) {
    nativeHaptic(style);
    return;
  }
  try {
    navigator.vibrate?.(style === "heavy" ? 18 : style === "medium" ? 12 : 8);
  } catch {
    /* unsupported */
  }
}
