// Two skins for one game. "candy" is the soft cotton-candy world; "dark" is
// the game's own original dark pixel-block look, with proper green zombies.
//
// The choice is purely cosmetic and local to the device: block ids, world
// generation, saves and the multiplayer protocol are identical in both, so two
// friends can share a world while each sees their own theme.
//
// Switching reloads the page. Textures, materials and meshes are all built
// once from the theme, and a reload is far simpler (and safer) than rebuilding
// every one of them in place.

export type ThemeId = "candy" | "dark";

export const THEMES: { id: ThemeId; name: string; blurb: string }[] = [
  { id: "candy", name: "Candy World", blurb: "Soft, fluffy and colourful" },
  { id: "dark", name: "Dark Blocks", blurb: "Pixel blocks, dark nights, green zombies" },
];

const KEY = "wc_theme";

/**
 * The active theme. Always call this at the moment of use (in a constructor or
 * a function body) and never cache it at module top level: in the native app,
 * saved settings are restored from device storage after modules have loaded.
 */
export function getTheme(): ThemeId {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "candy";
  } catch {
    return "candy";
  }
}

export function isDark(): boolean {
  return getTheme() === "dark";
}

/** Stamp the theme on <html data-theme="…"> so the stylesheets can follow it. */
export function applyThemeToDocument(): void {
  if (typeof document === "undefined") return;
  const t = getTheme();
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "dark" ? "#10131a" : "#ffb3d9");
}

/** Save the choice and restart the game in the new skin. */
export function setTheme(id: ThemeId): void {
  if (id === getTheme()) return;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* private mode — the theme just won't stick */
  }
  // let the native storage mirror (400ms debounce) and any pending save flush
  window.setTimeout(() => window.location.reload(), 500);
}
