# Autonomous improvements

Daily engineer log. Newest run first.

---

## 2026-09-10

WEB TESTED: yes (typecheck, play/unit tests, production build, headless Chrome). In-game HUD showed “Friend wants sand 12/16”; help mentions the hunt; no console errors.
IOS TESTED: no Simulator on this Linux host. iOS changes are the shared web bundle plus `WordcraftSpeechPlugin` haptics. Not signed or uploaded.
SHARED SYSTEMS TESTED: daily words, fetch-quest inventory math, pickable-block rules, parent reset

### Problems found

P1 [SHARED] Review / Memory Booster words never marked `done` — `recordWord` only flipped the star when `isNewToday` was true.
P1 [SHARED] Today's five words reshuffled after each success, because the list was rebuilt from remaining unlearned words.
P1 [SHARED] Flowers could not be aimed at, mined, or placed. The ray skipped them, so "flower" was a word without a toy.
P2 [SHARED] Mined coal / flowers / ores had no hotbar slot, so kids could not place what they found.
P2 [SHARED] The villager only recited tips. No gather-and-return loop, so collecting never paid off socially.
P2 [SHARED] Parent reset left `wc_day_*` (and would have left fetch flags) so today's lesson still looked finished.
P3 [IOS] No haptic feedback on pickups or quest rewards.
IDEA [SHARED] NPC "bring me wood" hunt using real inventory counts.

### Changes implemented

- Flowers (and any non-air/water block) are targetable. First time a block type is picked, the game says its English word and toasts the name — no quiz popup.
- Extra "just picked" hotbar slot so flowers, coal, iron, snow can be placed. Web: `-` key.
- Daily friend fetch quest (flowers / wood / sand / leaves) with ask → almost (counts) → thanks + gift. Completing it can star today's matching word via play, not a worksheet.
- Camp Lamp recipe: coal + planks.
- Review words mark done; parent reset clears day stars and fetch flags.
- iOS: `haptic` on the existing speech plugin (light on pickup, success on delivery).

### Test results

See this run's `npm test` / `npm run typecheck` / `npm run build` output. `test/play.test.mjs` covers the new shared rules.

### Parity changes

Look-at names, pickups, fetch quests, and collect-to-learn ship on both clients. Haptics are iOS-native only.

### Remaining priorities

1. Real-device iOS pass for speech + haptics (no Xcode here).
2. Adaptive fetch that notices the local biome (no flower hunt in a desert spawn).
3. A second friend who asks for a crafted item, so recipes reuse spoken nouns.
4. Look-at names for water / sky (currently the ray skips water).

### Future ideas

- Seasonal word hunts (rain day → "rain" / "wet").
- Place a gifted lamp automatically near the friend so the thank-you is visible in the world.
- Quiet mode: parents can turn off pickup TTS without muting the whole game.

---

## Open backlog (do not duplicate)

P2 [PARITY] No Xcode / Simulator on the Linux cloud host — never claim an iOS runtime pass from this environment.
P3 [WEB] Inventory counts for off-hotbar items are easy to miss until the pickup slot appears.
IDEA [SHARED] Crafting recipes that require saying the ingredient (optional, never blocking).
IDEA [SHARED] More biomes / animals with anchored words.
