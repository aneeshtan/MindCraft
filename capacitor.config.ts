import type { CapacitorConfig } from "@capacitor/cli";

// Wordcraft ships as a bundled offline app: no server URL, no remote assets.
// Everything the game needs is inside dist/, which is what makes the native
// build reviewable under App Store guideline 4.2 — it is a real offline game,
// not a browser pointed at a website.
const config: CapacitorConfig = {
  appId: "com.aneeshtan.wordcraft",
  appName: "Wordcraft",
  webDir: "dist",
  ios: {
    // the game canvas fills the screen and manages its own safe areas
    contentInset: "never",
    scrollEnabled: false,
    backgroundColor: "#f7c9ec",
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: "#f7c9ec",
      showSpinner: false,
    },
  },
};

export default config;
