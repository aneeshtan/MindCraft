# Autonomous improvements log

## 2026-09-19

WEB TESTED: yes (typecheck, production build, unit/integration, headless Chrome play + multiplayer browser suite)
IOS TESTED: no Simulator/Xcode on this Linux host — iOS is the Capacitor wrap of the same `src/` client; Swift speech plugin reviewed, not compiled
SHARED SYSTEMS TESTED: look-at names + extra pockets (`test/look.test.mjs`), friend fetch jobs (`test/jobs.test.mjs`), world edits, multiplayer server

### Problems found

P1 [SHARED] Flowers spawned in the world but the mining ray treated them as air, so children could not pick them. A village “bring me a flower” job would have been impossible.
P2 [SHARED] The village friend only cycled tip lines. No fetch/craft loop, so exploration and crafting were not tied to a character.
P2 [SHARED] Looking at a block or animal did not show its English name, so the world itself was not teaching vocabulary.
P2 [SHARED] Off-hotbar loot (flowers, cobble, ores) vanished into an invisible bag — collecting was not useful.
P3 [SHARED] Nearby-word discovery paused the whole world with a card, which felt like homework interrupting play.
P3 [SHARED] `ladder` was a craftable block but not a vocabulary word.

### Changes implemented

- Break rays now hit flowers so they can be picked; place rays still pass through onto the ground behind them (`rayHits` in `src/game/look.ts`).
- Look-at English names for blocks **and** animals (sheep, pig, chicken, bunny, friend). Today's word glows with a SAY IT chip (F on web) without auto-pausing.
- Nearby discovery is a toast + hint chip; play continues until the child taps Say it.
- Extra pockets show off-hotbar loot and let the child hold/place it.
- Village friend fetch jobs (`src/game/jobs.ts`): flower → wood → ladder, then leftover jobs whose word is in today's unfinished list. Completing a job takes the item, gifts blocks, and offers a skippable “Say it!” chip.
- First pickup of a named block speaks the word. Picking a job item toasts “Take it to your friend!”
- `ladder` added to the vocabulary list. Kind Friend achievement after 3 jobs.
- Help + onboarding mention look-at names and the friend.

### Test results

- `tsc --noEmit` clean
- `vite build` clean
- `npm test` — server (26), world (6), look (24), jobs (23), net (19), browser (28, including help copy), reconnect (9) — all passed
- Headless Chrome play: title → Start Adventure → Day 1 HUD, How to Play names look-at words and the friend, pause saves, multiplayer join/leave intact

### Parity changes

Look-at names (including animals), extra pockets, non-pausing discovery, and adaptive friend jobs live in the shared client, so web and iOS stay aligned once iOS is rebuilt from `dist/`.

### Remaining priorities

1. Real-device iOS pass for speech, look-label size, friend-job tap targets, and extra-pocket hit boxes.
2. iOS haptics on pickup / job complete / word success (needs a device).
3. Soften word-chest say-it when the child already knows the word (still a pause overlay).
4. Look-at jobs for animals (friend asks you to find a sheep, not only fetch a block).
5. Friend that leads you toward the biome that matches the job (beach for sand, hill for snow).

### Future ideas

- Optional “say it” that never pauses the world (chip + TTS only).
- More craft recipes whose ingredients are today's words.
- Adaptive difficulty that swaps a hard daily word for a nearby look-at noun.
