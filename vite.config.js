import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// public/sw.js ships with placeholders for the emitted bundle names, which are
// content-hashed and therefore unknown until the build runs. Fill them in so
// the service worker precaches the real JS/CSS instead of discovering them
// through its fetch handler — which never sees the first visit's requests.
//
// sw.js lives in public/, so Vite copies it straight to disk rather than
// routing it through rollup: collect the names during generateBundle, then
// rewrite the copied file once the build has finished writing.
function swAssets() {
  let outDir;
  let assets = [];

  return {
    name: "wordcraft-sw-assets",
    apply: "build",
    enforce: "post",

    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },

    generateBundle(_options, bundle) {
      assets = Object.keys(bundle)
        .filter((name) => !name.endsWith(".html"))
        .sort()
        .map((name) => `./${name}`);
    },

    closeBundle() {
      const swPath = path.join(outDir, "sw.js");
      if (!fs.existsSync(swPath)) {
        this.warn("dist/sw.js missing — offline precache left unpatched");
        return;
      }

      const buildId = crypto
        .createHash("sha256")
        .update(assets.join("\n"))
        .digest("hex")
        .slice(0, 12);

      const src = fs.readFileSync(swPath, "utf8");
      if (!src.includes("/* __BUILD_ASSETS__ */")) {
        this.warn("sw.js has no __BUILD_ASSETS__ placeholder — precache left unpatched");
        return;
      }

      fs.writeFileSync(
        swPath,
        src
          .replace(
            "/* __BUILD_ASSETS__ */",
            assets.map((a) => `\n  ${JSON.stringify(a)},`).join("") + "\n"
          )
          .replace("__BUILD_ID__", buildId)
      );

      this.info(`sw.js: precaching ${assets.length} built assets (build ${buildId})`);
    },
  };
}

export default defineConfig({
  // Relative asset paths so dist/ works from any host, including a subpath
  // like https://user.github.io/wordcraft/ (matches manifest + sw scope).
  base: "./",
  plugins: [react(), tailwindcss(), swAssets()],
  build: {
    rollupOptions: {
      output: {
        // Three.js is the bulk of the bundle and changes only when the
        // dependency is upgraded. Splitting it out means a redeploy of the
        // game code leaves its chunk hash untouched, so the service worker
        // keeps the copy already on the iPad instead of re-downloading it.
        manualChunks: { three: ["three"] },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    hmr: {
      port: 3000,
    },
  },
});
