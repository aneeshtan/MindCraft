# Autonomous improvements log

## 2026-09-21

WEB TESTED: yes (typecheck, unit + browser tests, production build, headless Chrome play)
IOS TESTED: no Simulator / Xcode on this Linux host. iOS is Capacitor wrapping the same `dist/` plus `WordcraftSpeechPlugin.swift`. Inspected native project; no signing or plugin changes this run.
SHARED SYSTEMS TESTED: look-at names, pickable flowers, extra pockets, ray rules, ladder vocab

### Problems found

P1 [SHARED] Flowers were visible but the break ray skipped them, so picking a flower did nothing.
P1 [SHARED] Walking near today's word froze the world on a quiz overlay — homework, not play.
P1 [SHARED] Off-hotbar loot (flowers, cobble, ores) went into inventory the child could never open.
P2 [SHARED] Looking at the world did not show English names, so reading never happened during exploration.
P2 [PARITY] Friend fetch jobs, look-at names, and extra pockets existed on unmerged daily branches but not on `main`.
P2 [IOS] No haptics on pickup / word success (needs a device + Capacitor Haptics).
P3 [IOS] Extra-pocket hit boxes on a prior attempt were 32px — too small for fingers.

### Changes implemented

- Shared look-at vocabulary in `src/game/look.ts`: blocks and animals have child-facing English names aligned with daily word anchors.
- Break ray stops on flowers; place ray still goes through so you can build on the ground behind them. Look ray names water instead of the riverbed.
- Extra pockets above the hotbar hold off-hotbar finds. Touch targets are 44px for iOS. First pickup of a named block speaks its English word.
- Nearby word discovery is a toast + hint chip — the world keeps moving. The child opts in with SAY IT (tap the glowing name, or F on web). In-world say-it skips the picture-match warm-up because they already saw the thing.
- Ladder is a real vocabulary word. Help and onboarding teach look-at names.

### Test results

- `npm run typecheck` — pass
- `npm test` — pass (includes new `test/look.test.mjs` and How to Play browser checks)
- `npm run build` — pass
- iOS Simulator — not available on this host

### Parity changes

Look-at names, pickable flowers, extra pockets, and non-pausing discovery now exist on both platforms because they live in the shared web bundle.

### Remaining priorities

1. Real-device iOS pass for speech, look-label taps, extra-pocket hit boxes, and safe areas.
2. iOS haptics on pickup / word success / chest open.
3. Soften word-chest overlay when the child already knows the word.
4. Friend fetch jobs (flower → wood → ladder) so the villager asks for help instead of only chatting.
5. Friend that leads toward the biome matching today's word.

### Future ideas

- Look-at jobs for animals ("find a sheep").
- Adaptive chest difficulty from mastery.
- Placeable flowers from extra pockets as a tiny garden loop.
