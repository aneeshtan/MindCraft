import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);

// PWA: register the service worker so Wordcraft can be installed on an iPad
// home screen and works offline.
if ("serviceWorker" in navigator && window.isSecureContext) {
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
