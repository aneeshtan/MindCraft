# Autonomous daily improvements

## 2026-09-22

WEB TESTED: yes (typecheck, unit/integration, production build, headless Chrome play-through)
IOS TESTED: no (no Xcode / Simulator on this Linux host). iOS is Capacitor wrapping the same `dist/` plus native speech and Preferences mirror.
SHARED SYSTEMS TESTED: `src/game/look.ts`, `src/game/jobs.ts`, `src/game/words.ts`, `src/game/engine.ts` ray/inventory/friend talk

### Problems found

P1 [SHARED] Flowers were invisible to the mining ray, so children could see them and hear "flower" but could never pick one up.

P1 [SHARED] Nearby word discovery paused the whole world with a picture-match + say-it overlay — homework inside the game.

P1 [SHARED] Picked flowers, cobble and ores vanished into inventory the HUD never showed.

P2 [SHARED] The village friend only recited random tips. No reason to explore, collect or craft for them.

P2 [SHARED] Looking at a block or animal never named it in English.

P3 [SHARED] Ladder existed as a block but not as a vocabulary word.

### Changes implemented

- Break ray now hits flowers; place ray still goes through so you can build on the ground behind them.
- Look-at chip names the block or animal under the crosshair (F / tap to say today's word).
- Nearby discovery is a toast + hint — play continues. "Say it" is optional.
- Extra pockets hold off-hotbar loot (44px touch targets); tap to hold and place.
- First pickup of a named block speaks its English word once per session.
- Village friend fetch jobs: flower → wood → ladder, then leftover jobs that match today's words. Completing a job takes the item, gives a gift, and offers an optional "Say it".
- Kind Friend award for bringing 3 gifts. Parent reset also clears jobs.
- New players look slightly down so the first seconds show a named block.

### Test results

- `npm run typecheck`
- `npm test` (includes `look.test.mjs`, `jobs.test.mjs`, headless Chrome)
- `npm run build`

### Parity changes

Look-at names, pickable flowers, extra pockets and friend jobs are shared play rules. iOS inherits them via Capacitor. Native haptics remain a gap.

### Remaining priorities

1. Real-device iOS pass for speech, look-label tap targets, extra-pocket hit boxes, friend-job delivery.
2. iOS haptics on pickup / word success / job complete (Capacitor Haptics — only with a device).
3. Soften word-chest say-it when the child already knows the word (still a pause overlay).
4. Friend that walks toward the biome matching the active job / today's word.
5. Craft panel highlight when the active job wants a crafted item (ladder).

### Future ideas

- Animal follow-the-friend jobs ("bring me to a sheep").
- Place a gifted ladder on a cliff as a shared building moment.
- Quiet mode: look-at names without TTS until the child taps.
