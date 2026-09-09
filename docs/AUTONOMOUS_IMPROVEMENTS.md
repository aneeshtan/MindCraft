# Autonomous improvements log

Daily product-engineer runs. Newest first.

---

## 2026-09-09

WEB TESTED: yes (typecheck, unit tests, production build, headless Chrome play)
IOS TESTED: sources reviewed; no Xcode/Simulator on this Linux host
SHARED SYSTEMS TESTED: blocks, words/progress, speech matching, world, net, browser, reconnect

### Problems found

- P1 [SHARED] Mining a block never taught its English name — collect did not reinforce vocabulary.
- P1 [SHARED] Flowers could not be picked (raycast skipped them), even though "flower" is a level-1 world word.
- P1 [SHARED] Review / Memory Booster words never marked done when spoken (`recordWord` only flagged `isNewToday`).
- P1 [SHARED] Completing a daily word added it to `learned`, which reshuffled today's five words and wiped quest stars.
- P2 [SHARED] No on-screen name for the block under the crosshair (harder to read while exploring).
- P2 [IOS] No haptic feedback on mine / place / damage.
- P3 [SHARED] Speech matching and daily-word progress had no unit tests.

### Changes implemented

- Collect-to-learn: breaking a block pops its English word, outlines the target, and speaks the word the first time that session.
- Flowers are pickable; look-at HUD shows the block name (Water, Wood, Flower, …).
- Crafting speaks the result noun.
- `recordWord` marks any of today's words done, including reviews.
- Today's five words are locked in `localStorage` so a success no longer reshuffles the quest.
- iOS: `WordcraftSpeechPlugin.haptic` + `src/native/haptics.ts` (UIImpactFeedbackGenerator). Web uses a short vibrate where the browser allows it.
- Tests: `test/speech.test.mjs`, `test/words.test.mjs`, `test/blocks.test.mjs`.
- Onboarding / How to Play mention collecting words from blocks.

### Test results

- `npx tsc --noEmit`
- `npm test` (unit, net, world, browser, reconnect, and a headless play-through)
- `npm run build`

### Parity changes

- Look-at names + collect pickups: PARITY (shared engine).
- Haptics: IOS NATIVE (web has no equivalent tactile API on desktop).

### Remaining priorities

- P2 [IOS] Verify haptics + speech on a real iPad (Simulator has no mic / weak Taptic).
- P2 [SHARED] Flowers collected into inventory are not on the hotbar, so they cannot be placed yet.
- P2 [PARITY] iPhone layout is landscape-only; portrait overlay is iPad-oriented copy.
- P3 [SHARED] More recipes that reuse collected nouns (coal, iron, flowers).
- IDEA: optional "say it" chip after collecting a daily-quest block, without auto-opening a quiz.

### Future ideas

- Biome-specific vocabulary (beach, cave, village).
- NPC fetch quests that need a named block.
- Adaptive difficulty from speech-match distance, not only word counts.
