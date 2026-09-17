# WordCraft platform parity

WordCraft is one game: a React + Three.js client in `src/`. The **web** app is that client in a browser. The **iOS** app is the same `dist/` bundle inside Capacitor, plus a native speech plugin.

Native-only capabilities stay native. Shared play rules live in `src/game/`.

| FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES |
| --- | --- | --- | --- | --- | --- |
| Movement | YES | YES | PARITY | - | WASD vs left stick |
| Camera | YES | YES | PARITY | - | Mouse / pointer-lock vs right-side drag |
| Jump / climb | YES | YES | PARITY | - | Space vs hold jump; ladders climbable on both |
| Break / place blocks | YES | YES | PARITY | - | Click vs pickaxe / hand buttons |
| Flower picking | YES | YES | PARITY | - | Flowers stop the look/mine ray (2026-09-17) |
| Look-at English names | YES | YES | PARITY | - | Crosshair label; tap/F to say today's word (2026-09-17) |
| Extra pockets | YES | YES | PARITY | - | Off-hotbar picks (flowers, cobble, ores) are holdable (2026-09-17) |
| Inventory hotbar | YES | YES | PARITY | - | 10 slots; 1–9/0 on web |
| Crafting | YES | YES | PARITY | - | Shared recipes in `blocks.ts` |
| Vocabulary list | YES | YES | PARITY | - | `src/game/words.ts` |
| In-world word discovery | YES | YES | PARITY | - | Toast + whisper; does **not** pause play |
| Word chests | YES | YES | PARITY | - | Say-it to open; skips picture-match warmup |
| Daily word quest panel | YES | YES | PARITY | - | Picture-match warmup kept here (lesson, not world) |
| First-pickup TTS | YES | YES | PARITY | - | First time a named block is collected this session |
| Quests / NPC jobs | PARTIAL | PARTIAL | PARITY | P2 | Villager chats; no fetch jobs yet |
| Rewards / achievements | YES | YES | PARITY | - | Unlocks trail, lamp, pet, blocks |
| Onboarding | YES | YES | PARITY | - | Touch-first hints; web uses How to Play |
| Save state | YES | YES | PARITY | - | `localStorage`; iOS also mirrors via Preferences |
| Settings / parent PIN | YES | YES | PARITY | - | Same dashboard |
| Multiplayer | YES | YES | PARITY | - | WebSocket server; iOS ATS allows LAN |
| Speech recognition | YES (Web Speech) | YES (SFSpeechRecognizer) | PARITY (native impl) | - | iOS on-device; web uses browser API |
| Haptic feedback | N/A | NO | IOS NATIVE | P3 | Not wired yet |
| Keyboard controls | YES | N/A | WEB NATIVE | - | Including F = say looked-at word |
| Pointer lock | YES | N/A | WEB NATIVE | - | |
| Touch controls | YES (mobile web) | YES | PARITY | - | |
| Safe area / landscape lock | PARTIAL | YES | IOS NATIVE | P2 | iOS locked landscape; web portrait overlay on touch |
| Offline play | YES (PWA) | YES (bundled dist) | PARITY | - | |
| App Store speech privacy strings | N/A | YES | IOS NATIVE | - | |

## 2026-09-17

Look-at names, pickable flowers, extra pockets, and non-blocking discovery shipped in the **shared** client, so Web and iOS stay in parity after the next iOS Capacitor `dist/` sync. No native Swift change was required.
