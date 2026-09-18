# Autonomous improvements log

## 2026-09-18

WEB TESTED: yes (typecheck, production build, unit/integration, headless Chrome play + multiplayer browser suite)
IOS TESTED: no Simulator/Xcode on this Linux host — iOS is the Capacitor wrap of the same `src/` client; Swift speech plugin reviewed, not compiled
SHARED SYSTEMS TESTED: friend fetch jobs (`test/jobs.test.mjs`), block ray rules, world edits, multiplayer server

### Problems found

P1 [SHARED] Flowers spawned in the world but the mining ray treated them as air, so children could not pick them. A village “bring me a flower” job would have been impossible.
P2 [SHARED] The village friend only cycled tip lines. No fetch/craft loop, so exploration and crafting were not tied to a character.
P2 [SHARED] Looking at a block did not show its English name, so the world itself was not teaching vocabulary.
P3 [SHARED] `ladder` was a craftable block but not a vocabulary word.

### Changes implemented

- Break rays now hit flowers so they can be picked; place rays still pass through onto the ground behind them (`rayHits` in `src/game/blocks.ts`).
- Village friend fetch jobs (`src/game/jobs.ts`): flower → wood → ladder, then collectibles the child has not learned yet. Completing a job takes the item, speaks the word, gifts blocks, and optionally offers a skippable “Say it!” chip without auto-pausing play.
- HUD shows “Friend wants …” plus the English name of the block under the crosshair (16-block look ray).
- First pickup of a named block (flower, wood, ladder, …) speaks the word. Picking a job item toasts “Take it to your friend!”
- `ladder` added to the vocabulary list and discovery scanner. Kind Friend achievement after 3 jobs.
- Help + onboarding mention the friend. 28 job/ray regression tests.

### Test results

- `tsc --noEmit` clean
- `npm test` — server, world, jobs (28), net, browser (27, including help copy), reconnect — all passed
- Headless Chrome play: title → Start Adventure → Day 1 HUD, WebGL canvas, no exceptions, pause works

### Parity changes

Friend jobs, pickable flowers, and look-at names live in the shared client, so web and iOS stay aligned once iOS is rebuilt from `dist/`.

### Remaining priorities

1. Real-device iOS pass for speech, look-label size, and friend-job tap targets.
2. iOS haptics on pickup / job complete / word success (needs a device).
3. Soften word-chest say-it when the child already holds the needed item (still a pause overlay).
4. Extra pockets so off-hotbar loot (flowers) is visible without a job banner.
5. Adaptive friend jobs that retarget today’s unmastered *daily* words, not only the collectible set.

### Future ideas

- Friend follows you on a job (leads toward a biome: beach for sand, hill for snow).
- Optional “say it” that never pauses the world (chip + TTS only).
- Look-at names for animals (sheep, pig, chicken) as well as blocks.
