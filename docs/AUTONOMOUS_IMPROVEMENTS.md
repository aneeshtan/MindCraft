# Autonomous improvement log

## 2026-09-16

WEB TESTED: yes (unit, typecheck, production build, headless Chrome when available)
IOS TESTED: compile/Simulator not available on this Linux host. iOS is Capacitor wrapping the same `src/` bundle; friend jobs, flower mining and extras ship in that shared client. Native speech/persist unchanged.
SHARED SYSTEMS TESTED: `src/game/quests.ts`, `isRayTarget`, `offHotbarItems`, vocabulary/stats reset

PROBLEMS FOUND:
- P1 [SHARED] Flowers were skipped by the look-ray, so they could not be picked. The villager could ask for a flower only after this was fixed.
- P1 [SHARED] The villager was flavour-only — no jobs, no reason to collect or craft for someone.
- P1 [SHARED] Off-hotbar drops (flowers, coal, extras) vanished from the HUD even though they sat in `inv`.
- P2 [SHARED] Look-at vocabulary paused the whole game behind a say-it card (felt like homework).
- P2 [SHARED] Starter inventory handed out wood, so a “bring wood” job would complete without chopping a tree.
- P2 [SHARED] Parent reset left daily flags and would have left friend-job progress.

CHANGES IMPLEMENTED:
- Flowers (and any non-air, non-water block) are look-ray targets via `isRayTarget`.
- Friend fetch chain: flower → wood → ladder, with a Star Lamp gift and Kind Friend award. Shared in `src/game/quests.ts`.
- Off-hotbar extras row; tap to hold and place.
- First pickup of a new block type speaks its English name.
- Look-at words speak + toast + optional “Say it?” chip; gameplay keeps running.
- Starter bag no longer includes free wood.
- Parent reset clears `wc_day_*` and friend jobs.
- Help, title, onboarding mention the friend.
- `test/quests.test.mjs` covers ray targets, the job chain, extras.

TEST RESULTS: typecheck clean; `npm run build` ok; full `npm test` passed (server 26, world 6, quests 24, net 19, browser 27 including in-game “Friend wants: flower”, reconnect 9). No Xcode on this host.

PARITY CHANGES: friend jobs, flower mining, extras are shared JS, so web and iOS stay aligned. Native-only gaps (haptics, Simulator layout) unchanged.

REMAINING PRIORITIES:
1. Real-device iOS pass for speech + friend delivery.
2. Soften word-chest say-it into play when the child already holds the needed item.
3. Adaptive next-friend jobs from unmastered words after the three-job chain.
4. iPad / iPhone layout pass in Simulator when macOS is available.
5. Optional iOS haptics on job delivery.

FUTURE IDEAS:
- Friend follows you to the thing they asked for.
- Place-a-ladder “climb with me” job.
- Look-at English names for world things not on today’s word list.
