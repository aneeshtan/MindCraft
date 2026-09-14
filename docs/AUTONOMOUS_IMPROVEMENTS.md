# Autonomous improvement log

## 2026-09-14

WEB TESTED: yes (typecheck, unit/browser tests, production build, local play)
IOS TESTED: no Xcode on this Linux host — iOS ships the same `dist/` bundle plus native speech/persist (unchanged)
SHARED SYSTEMS TESTED: quests, block ray targets, words reset, starter inventory

PROBLEMS FOUND
- P1 [SHARED] Walking near a daily-word anchor froze the world on a say-it card (homework interrupt).
- P1 [SHARED] Flowers spawned in plains/forest but the look-ray skipped them, so they could never be picked.
- P1 [SHARED] Off-hotbar drops (flowers, ore) vanished from the HUD — kids thought they were lost.
- P2 [SHARED] The villager only said random lines. No job, no reason to explore.
- P2 [SHARED] Starter inventory handed out wood, so a “bring wood” job would have been free.
- P3 [PARITY] No PLATFORM_PARITY.md or AUTONOMOUS_IMPROVEMENTS.md on `main`.

CHANGES IMPLEMENTED
- Friend fetch chain: flower → wood → ladder, rewarded with a camp lamp. Shared in `src/game/quests.ts` (Web + iOS).
- Raycast now hits flowers (`isRayTarget`); extra hotbar slot shows off-hotbar finds.
- Proximity discovery speaks the English name and toasts it; play continues. Optional “Say it?” chip.
- Look-at sun / moon / sky / rain uses the same non-blocking path.
- Starter kit no longer includes wood. Parent reset clears quest + today’s word flags.
- Help, title splash, and first-play hints point at the friend.

TEST RESULTS
- `npm run typecheck` — pass
- `npm test` — pass (103 checks: server, world, net, quests, browser, reconnect)
- `npm run build` — pass
- Headless Chrome play — title, help, first-session flower banner, wood-job HUD after delivery, Word Adventure after the chain, no console errors

PARITY CHANGES
- Fetch quests, flower mining, extra slot, and non-blocking discovery ship on both platforms (same client).

REMAINING PRIORITIES
1. Real-device iOS pass: speech + (future) haptics on quest delivery.
2. Look-at names for more world things that are not in today’s word list.
3. Soften remaining say-it interrupts (word chests) into play when a kid is already holding the item.
4. iPad / iPhone layout pass in Simulator when macOS is available.

FUTURE IDEAS
- Adaptive next-friend jobs from words the child has not mastered.
- A small camp the friend builds as you deliver items.
- Shared quest state in multiplayer so two kids can help the same friend.
