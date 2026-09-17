# Autonomous improvement log

Daily runs of the WordCraft product engineer. Newest first.

---

## 2026-09-17

**WEB TESTED:** yes — `tsc`, production build, `npm test` (unit + headless Chrome). Played title → How to Play → Start Adventure → look-at Grass HUD → craft → pause. No console errors. Discovery did not open a quiz overlay.

**IOS TESTED:** no Simulator / Xcode on this Linux host. iOS is Capacitor wrapping `dist/`; today's work is in the shared client so it lands on iOS at the next native bundle. Speech plugin unchanged.

**SHARED SYSTEMS TESTED:** `src/game/look.ts` rules (15 unit tests), vocabulary (`ladder` word), engine raycast/HUD fields, browser assertion that nearby words do not pause play.

### Problems found

- P1 [SHARED] Flowers were skipped by the mine/look ray, so a child could not pick or aim at a vocab-anchored flower.
- P1 [SHARED] Walking near today's word opened a full Listen→Say (and picture-match) overlay and **paused the world** — homework interrupting the first 30 seconds of play.
- P2 [SHARED] Looking at the world had no English name. Kids could not read what they were pointing at.
- P2 [SHARED] Mined cobble, coal, flowers and ores went into inventory but could not be held or placed (not on the 10-slot bar).
- P3 [SHARED] Ladder was a craftable block with no vocabulary word.

### Changes implemented

- Shared `src/game/look.ts`: English names for blocks and creatures, pickable-plant / see-through-water rules, extra-pocket list.
- Engine raycast stops on flowers and ladders, sees through water (riverbeds stay mineable), reports look-at + extras on the HUD.
- HUD: look-at label (glows + tap/F when it is today's word); extra pockets above the hotbar.
- Nearby-word discovery is a toast + optional “Say it” chip — the world keeps running. World/chest say-it skips picture-match (they already saw the thing). Learn panel still uses the warmup.
- First pickup of a named block this session is spoken aloud.
- `ladder` added to the level-1 word list.
- Tests: `test/look.test.mjs`; browser check that “Which picture is it?” does not hijack solo play.

### Test results

- `npx tsc --noEmit` clean
- `npm run build` ok
- `npm test` — server 26, world 6, look 15, net 19, browser 27, reconnect 9 — all passed
- Headless play: Day 1, Grass look-at, craft Ladder, pause, zero runtime exceptions

### Parity changes

- Look-at names, flower picking, extra pockets, non-blocking discovery: WEB = IOS (shared bundle)
- See `docs/PLATFORM_PARITY.md`

### Remaining priorities

1. Real-device iOS pass (speech, haptics, look-label tap targets) when macOS/Simulator exists
2. Villager fetch jobs (flower → wood → ladder) so the friend asks for things the child can now actually pick
3. Soften word-chest say-it when the child already holds the needed item
4. Adaptive next-friend jobs from unmastered words
5. Optional iOS haptics on pickup / word success

### Future ideas

- Look-at names for more non-list world things (coal/iron as their own words)
- A tiny “read it” prompt that never pauses, even for non-daily blocks
- iPad vs iPhone HUD density pass
