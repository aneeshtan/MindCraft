# Autonomous improvements

## 2026-09-12

WEB TESTED: yes (typecheck, unit/integration tests, production build, headless Chrome play)
IOS TESTED: no Simulator (Linux host). Swift haptic method added and type-checked by review only.
SHARED SYSTEMS TESTED: `look.ts` names/heard memory, daily-word flags, Camp Lamp recipe, flower raycast path

### Problems found

P1 [SHARED] Walking near a daily-word anchor froze the game on a full Say-it card. That feels like homework, not play.
P1 [SHARED] Review / Memory Booster words never marked done (`recordWord` only flagged `isNewToday`).
P1 [SHARED] Today's 5-word list reshuffled after each success, so finishing one word could replace the other four.
P1 [SHARED] Parent reset left `wc_day_*` and first-heard keys, so a reset still looked finished.
P2 [SHARED] Raycast skipped flowers, so children could see them but never pick or place them.
P2 [SHARED] Looking at the world did not teach its English name.
P2 [SHARED] Coal had no recipe, so mining it felt pointless.
P3 [IOS] No haptic reward when a word was said right.

### Changes implemented

- Look-at names: the HUD shows the English word for the aimed block, creature, water, sun, moon, rain, or sky.
- First pickup speaks the word once and toasts it. No quiz.
- Proximity discovery speaks + toasts and offers a non-blocking **Say it** chip. Chests still open with a spoken word.
- Flowers (and other off-hotbar blocks) can be mined, held in an extra slot, and placed.
- Last-mined hotbar block is selected automatically.
- Camp Lamp recipe: 1 coal + 2 planks → 1 lamp.
- Review words mark done; parent reset clears day flags and heard words.
- iOS `haptic` on the speech plugin (success / impact).
- Tests: `test/look.test.mjs`, `test/words.test.mjs`.

### Test results

- `tsc --noEmit`: pass
- `look` 15, `words` 7, `world` 6, `server` 26, `net` 19: pass
- `browser` 26, `reconnect` 9, `play-explore` 11: pass (headless Chrome)
- `vite build`: pass
- iOS: no Xcode on this host; Swift `haptic` method added, not Simulator-run

### Parity changes

Look-at names, pickup speech, flower collect/place, Camp Lamp, and discovery UX ship on both clients (same JS). Haptics are iOS-only.

### Remaining priorities

1. Real-device iOS pass for speech + haptics.
2. A later friend-fetch quest so recipes stay in play after day 1.
3. Skip starter-inventory giveaways once fetch/delivery quests exist.
4. Desktop-specific onboarding (keyboard + look-at) to match the touch hints.

### Future ideas

- Soft say-it from looking at a named block (tap the floating name).
- Adaptive difficulty from look/pickup hearing vs spoken mastery.
- More craftable lighting so caves stay inviting at night.

---

## Open backlog (not duplicated)

P2 [PARITY] Vocabulary discovery used to quiz on Web the same way as iOS — now both introduce the word in-world. Spoken practice is still opt-in via Say it / the book.
P3 [WEB] Pointer-lock drop still pauses; fine, but a “click to look again” hint would help.
IDEA [SHARED] Friend fetch quests (flowers, camp lamp, ladder) so NPCs give the world a reason to collect.
