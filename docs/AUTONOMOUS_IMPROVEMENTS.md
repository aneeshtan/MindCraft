# Autonomous improvement log

## 2026-09-13

WEB TESTED: yes (unit + typecheck + production build + headless Chrome play)
IOS TESTED: code review only — no Xcode / Simulator on this Linux host
SHARED SYSTEMS TESTED: fetch quests, block targeting, first-pickup heard words, parent reset

PROBLEMS FOUND

- P1 [SHARED] Flowers spawned in the grass but the break/place ray skipped them, so a child could never pick a flower.
- P1 [SHARED] The world friend only recited random lines. Nothing asked the player to collect, craft, or deliver.
- P2 [SHARED] Parent reset left daily word ticks, heard-word memory, and (new) quest progress behind.
- P2 [WEB] First-run hints only appeared on touch, so a laptop player never heard about the friend or look-at play.
- P3 [SHARED] Star Lamp needed gems + glass, so an early “make a lamp” goal was unreachable.

CHANGES IMPLEMENTED

- Flowers (and any non-air, non-water block) are valid mine/place targets.
- Last-mined off-hotbar blocks (flowers, coal, ore) occupy an extra held slot so they can be placed.
- Shared friend fetch quests: flower → 3 wood → craft a ladder → craft a Camp Lamp. Delivery talks, rewards blocks, fireworks; optional “Say it!” chip if that word is in today’s list. Play does not freeze to ask.
- First time a named block is picked up, the game speaks the English word once.
- Camp Lamp recipe (1 coal + 2 planks) so the lamp quest is actually playable.
- Parent reset clears `wc_day_*`, `wc_heard_v1`, and `wc_quests_*`.
- Desktop onboarding + Help mention the friend fetch loop.
- Tests in `test/quests.test.mjs`.

TEST RESULTS

- `npx tsc --noEmit` passed
- `npm run build` passed
- `npm test` passed: server 26, world 6, quests 29, net 19, browser 27, reconnect 9
- iOS: no Xcode on this host; Capacitor wraps the same client, so fetch quests/flower targeting/pickup names ship with the next web bundle

PARITY CHANGES

- Fetch quests, extra held slot, Camp Lamp, and pickup names ship in the shared client, so iOS Capacitor gets them with the next web bundle. No native Swift change.

REMAINING PRIORITIES

1. Real-device iOS pass for speech + haptics on quest delivery.
2. Proximity word discovery still pauses the game with a full card — toast + optional chip would match fetch-quest feel.
3. Skip starter-inventory giveaways once players reliably find/craft through fetches.
4. Look-at English names for sun/moon/sky without opening a quiz.

FUTURE IDEAS

- Friend compass when a fetch is active.
- Adaptive next-fetch based on what the child has already mined.
- Light iOS haptic on a successful delivery.
