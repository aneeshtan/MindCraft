/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * The multiplayer server this build points at, baked in at build time so a
   * kid never has to type an address. Override per build:
   *   VITE_WC_SERVER=wordcraft.example.com npm run build
   */
  readonly VITE_WC_SERVER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
