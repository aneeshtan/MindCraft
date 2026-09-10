// Light taps on iOS when a kid picks a block or finishes a friend quest.
// No-op on web — there is no matching browser API we want to depend on.
import { registerPlugin } from "@capacitor/core";
import { isNative } from "./platform";

interface FeelPlugin {
  haptic(opts: { style?: string }): Promise<void>;
}

const Feel = registerPlugin<FeelPlugin>("WordcraftSpeech");

export type HapticStyle = "light" | "medium" | "success";

export function haptic(style: HapticStyle = "light"): void {
  if (!isNative()) return;
  void Feel.haptic({ style }).catch(() => undefined);
}
