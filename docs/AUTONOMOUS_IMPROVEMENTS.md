# Autonomous improvements

## 2026-09-11

WEB TESTED: yes (typecheck, unit/play tests, production build, headless Chrome play)
IOS TESTED: no Simulator on this Linux host — Swift plugin + shared JS reviewed
SHARED SYSTEMS TESTED: look-at names, fetch quests, review-word flags, first-pickup, reset

### Problems found

P1 [SHARED] Walking up to a tree paused the game on a “say the word” card. That reads as homework, not play.

P1 [SHARED] Review words said correctly never flipped to done (`recordWord` only marked `isNewToday`).

P1 [SHARED] Flowers could not be aimed at or picked — raycast skipped them, so “flower” was almost unlearnable in the world.

P2 [SHARED] Nothing under the crosshair had an English name (no water / sky / mob labels either).

P2 [SHARED] The villager only cycled flavor lines. No reason to collect or craft for someone.

P2 [IOS] No haptic feedback on collect / quest / spoken words.

P3 [SHARED] Early-game lamp required rare gems; no coal + planks camp lamp.

### Changes implemented

- Look-at names on the HUD for blocks, water, flowers, animals, the friend, sun, moon, rain, and sky.
- First pickup of a block type speaks its English word and can complete today’s word — no overlay.
- Nearby vocabulary now teaches in-world (toast + voice) instead of opening a quiz card. Chests and the book still use say-it.
- Friend fetch quests (flower / wood / sand / rock / planks / glass). Desert spawns never ask for flowers.
- Flowers are pickable; last mined hotbar block is selected.
- Camp Lamp recipe (1 coal + 2 planks).
- Review words mark done; parent reset clears day flags and fetch flags.
- iOS `haptic` on the existing speech plugin (light / medium / success); web uses a short vibrate.
- Shared tests in `test/play.test.mjs`.

### Test results

- `npm run typecheck` — pass
- `npm test` — pass (server 26, world 6, net 19, play 22, browser 26, reconnect 9)
- Headless Chrome play: title → Start Adventure (no quiz overlay), Camp Lamp in craft, Help mentions look-at + friend fetch, no console errors
- iOS Xcode / Simulator — not available on this Linux host

### Parity changes

Look-at names, fetch quests, first-pickup speech, and camp lamp are shared JS (web + iOS). Haptics are iOS-native with a web vibrate fallback.

### Remaining priorities

1. Real-device iOS pass for speech + haptics.
2. A friend who asks for a ladder or camp lamp after the first craft quest.
3. Place collected flowers (held override when the block is not on the hotbar).
4. Look-at names for clouds as their own word when aimed at a cloud sprite.

### Future ideas

- Adaptive fetch difficulty (skip starter-inventory giveaways after day 1).
- Short “sound it out” whisper on first look without pausing.
- iPad landscape-only layout polish for the friend-ask banner.
