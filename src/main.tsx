import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./hud.css";
import App from "./App.tsx";
import { isNative } from "./native/platform";
import { restoreNativeStorage, startNativeMirror } from "./native/persist";
import { applyThemeToDocument } from "./game/theme";

async function boot() {
  if (isNative()) {
    // Pull any saved world/progress out of native storage *before* React mounts,
    // because the first render already reads localStorage for stats and settings.
    startNativeMirror();
    await restoreNativeStorage();
    document.documentElement.classList.add("native");

    // Fullscreen game: hide the status bar and dismiss the launch screen once
    // the first frame is up rather than on a timer.
    try {
      const { StatusBar } = await import("@capacitor/status-bar");
      await StatusBar.hide();
    } catch {
      /* status bar plugin optional */
    }
  }

  // after the native restore, so a saved theme choice is honoured
  applyThemeToDocument();

  ReactDOM.createRoot(document.getElementById("root")!).render(<App />);

  if (isNative()) {
    try {
      const { SplashScreen } = await import("@capacitor/splash-screen");
      requestAnimationFrame(() => void SplashScreen.hide());
    } catch {
      /* splash plugin optional */
    }
  }
}

void boot();

// PWA: register the service worker so Wordcraft can be installed on an iPad
// home screen and works offline. The native build already ships its assets
// locally, so the worker is pure overhead there — and a stale cache inside the
// app bundle would be a genuine liability.
if (!isNative() && "serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      // Ask for the worker script explicitly rather than waiting for the
      // browser's own update check: that is what retires the previous build's
      // chunks from the cache after a redeploy.
      .then((reg) => reg.update())
      .catch(() => {
        /* preview iframes may block SW — game still works */
      });
  });
}
