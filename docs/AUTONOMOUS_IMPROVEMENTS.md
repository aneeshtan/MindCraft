# WordCraft autonomous improvements

## 2026-09-23

WEB TESTED: yes (typecheck, unit tests, production build, headless Chrome play)
IOS TESTED: no (Linux host, no Xcode / Simulator). Native wrapper reviewed; play rules are the shared JS bundle.
SHARED SYSTEMS TESTED: `src/game/look.ts`, `src/game/jobs.ts`, flower ray rules, extra pockets, daily words, job persistence key `wc_jobs_v1`

### Problems found

P1 [SHARED] Flowers were visible but the break ray skipped them, so children could not pick them. Place already walked through plants — break did not.
P1 [SHARED] Walking near today’s word opened a full say-it card and **paused the world** — homework popping over play.
P1 [SHARED] Nothing named the block or animal in the crosshair, so exploration did not teach English while moving.
P2 [SHARED] Collected flowers / cobble / ores vanished from the hotbar, so loot felt lost.
P2 [SHARED] Word chests always forced the full picture-match + say-it overlay, even for words the child already knew.
P2 [SHARED] The villager friend only said random lines — no reason to bring them something.
P3 [IOS] Touch hotbar slots were 38px (under 44pt).
IDEA [IOS] Haptics on pickup / gift / word success need a real device.
IDEA [SHARED] Friend could walk toward the biome that matches the active job.

### Changes implemented

- Shared look-at vocabulary (`look.ts`): English name of the aimed block, animal, friend, sun/moon/rain. “You see Grass” chip never pauses play.
- SAY IT chip (F on web) opens the say-it card only when the child asks.
- Nearby discovery is a toast + spoken word, not an overlay.
- Break ray hits flowers; place ray still goes through them onto the block behind.
- Extra pockets for off-hotbar finds; tap to hold and place. Touch slots 44px.
- Friend fetch jobs (`jobs.ts`): flower → wood → ladder, then leftover daily words that map to blocks. Use/place next to the friend delivers the gift, teaches the word, and counts toward Kind Friend (3 gifts).
- Known-word chests open immediately with a cheer.
- Ladder added to the level-1 word list; craft panel highlights Ladder while that job is active.
- New players look slightly down so the first seconds name a block.
- Tests: `test/look.test.mjs` plus browser checks for “You see” and “Friend wants flower”.

### Test results

- `npm run typecheck` — pass
- `npm test` — pass (server 26, world 6, look 30, net 19, browser 29, reconnect 9)
- Headless Chrome: new game showed “You see Sand”, “Friend wants flower”, and did not freeze on a discovery card. Multiplayer join/leave and guest-save isolation still hold.
- iOS: not compiled (no Xcode). Capacitor still serves `dist/`; `wc_jobs_v1` is mirrored by the existing `wc_*` UserDefaults path.

### Parity changes

Look-at, extra pockets, flower picking, friend jobs, and known-word chests ship in the shared client, so Web and iOS stay aligned. Speech backends stay platform-native.

### Remaining priorities

1. Real-device iOS pass: look-label tap, extra-pocket hit boxes, job delivery, on-device speech.
2. iOS haptics on pickup / gift / word success.
3. Friend walks toward the biome that matches the active job.
4. Adaptive difficulty that shortens say-it for high-mastery words outside chests (already skipped for known chests).

### Future ideas

- Collections of found words as a museum wall in the village.
- Soft weather words (rain / snow) as optional fetch jobs.
- iPhone-friendly native layout if the family wants phones, not only iPads.
