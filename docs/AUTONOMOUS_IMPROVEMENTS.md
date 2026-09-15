# Autonomous improvements

## 2026-09-15

WEB TESTED: yes (typecheck, unit/integration, production build, Chrome browser suite, headless play of title + Start Adventure)
IOS TESTED: no Simulator (Linux cloud host, no Xcode). iOS is the same Capacitor-wrapped `dist/` plus unchanged Swift speech plugin. Shared quest/block rules apply on device.
SHARED SYSTEMS TESTED: `src/game/quests.ts`, `isRayTarget` / `BLOCK_WORD`, `resetProgress` day+job keys, Kind Friend achievement data

PROBLEMS FOUND:
- P1 [SHARED] World friend only recited tips — no reason to explore, collect, or craft for them.
- P1 [SHARED] Flowers were skipped by the mine/place ray, so “pick a flower” was impossible.
- P1 [WEB]/[IOS] Walking onto a vocab anchor paused the whole game with a say-it card (homework overlay).
- P2 [SHARED] Off-hotbar drops (flowers, ores, cobble) vanished from the hotbar even though they sat in `inv`.
- P2 [SHARED] Starter bag included free wood, so a “chop a tree” job would have been skippable.
- P2 [SHARED] Parent reset left `wc_day_*` flags in place so today’s words still looked finished.

CHANGES IMPLEMENTED:
- Friend fetch chain (flower → wood → ladder → Star Lamp) in shared `src/game/quests.ts`, HUD job chip, talk-on-use/poke, rewards, Kind Friend award.
- Flowers (and other non-water blocks) are ray targets; first pickup speaks the English word.
- Extra held chip for off-hotbar items so a picked flower can be placed or handed over.
- Discovery is a toast + optional “Say it?” chip; play does not pause until the child taps it.
- Starter inventory no longer includes wood. Parent reset clears daily flags and friend jobs.
- Help, title splash, and touch onboarding mention the world friend.
- Regression tests in `test/quests.test.mjs`.

TEST RESULTS:
- `npx tsc --noEmit` — pass
- `npm test` — pass (server 26, world 6, quests 28, net 19, browser 27 including “the world friend already has a job”, reconnect 9)
- Extra Chrome play-through: title, How to Play (world friend + “Say it?”), Start Adventure, HUD flower job, craft (ladder recipe), pause/resume — no console errors, no surprise network
- iOS `xcodebuild` — not available on this Linux host

PARITY CHANGES:
- Fetch jobs, flower picking, held chip, and non-blocking discovery ship in the shared web client, so Capacitor iOS matches Web. Native speech/haptics unchanged.

REMAINING PRIORITIES:
1. Real-device iOS pass (speech + handing items to the friend + haptics).
2. Soften word-chest say-it when the child already holds the needed item.
3. Look-at English names for world things not on today’s list.
4. Adaptive next-friend jobs from unmastered words after the four-job chain.
5. iPad / iPhone layout pass in Simulator when macOS is available.

FUTURE IDEAS:
- Haptic tap on iOS when a job is delivered.
- Friend compass when they wander off-screen in solo play.
- A second biome-specific helper (snow / cave) with new words.
