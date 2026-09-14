# WordCraft platform parity

Shared client: React + Three.js in `src/`. iOS is Capacitor wrapping the same `dist/` bundle, plus native speech (`WordcraftSpeechPlugin.swift`) and a UserDefaults mirror (`src/native/persist.ts`).

| FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES |
| --- | --- | --- | --- | --- | --- |
| Movement | YES | YES | PARITY | - | Keyboard on web; joystick on iOS |
| Camera | YES | YES | PARITY | - | Mouse look vs drag-to-look |
| Jump / climb | YES | YES | PARITY | - | Space vs hold jump button |
| Break / place blocks | YES | YES | PARITY | - | Flowers are now ray targets on both |
| Inventory + hotbar | YES | YES | PARITY | - | Extra held slot for off-hotbar finds (flowers, ore) |
| Crafting | YES | YES | PARITY | - | Shared recipes |
| Friend fetch quests | YES | YES | PARITY | - | Flower → wood → ladder → camp lamp |
| Vocabulary discovery | YES | YES | PARITY | - | Toast + spoken name; optional “Say it?” chip (no freeze) |
| Word chests | YES | YES | PARITY | - | Still a say-it challenge (treasure lock) |
| Daily word book | YES | YES | PARITY | - | |
| Awards / XP unlocks | YES | YES | PARITY | - | |
| Onboarding | YES | YES | PARITY | - | Touch hints mention the friend; desktop uses first-play toast |
| Save state | YES | YES | PARITY | - | localStorage; iOS mirrors to UserDefaults |
| Settings / parent PIN | YES | YES | PARITY | - | |
| Multiplayer | YES | YES | PARITY | - | Same WebSocket server |
| Speech recognition | PARTIAL | YES | IOS NATIVE | P2 | Web: Web Speech API. iOS: on-device SFSpeechRecognizer |
| Haptic feedback | N/A | NO | GAP | P3 | No haptics plugin yet |
| Keyboard controls | YES | N/A | WEB NATIVE | - | |
| Touch controls | YES (mobile web) | YES | PARITY | - | |
| Safe areas | PARTIAL | YES | IOS NATIVE | P3 | CSS `safe-t` / `safe-b` |
| App Store / signing | N/A | YES | IOS NATIVE | - | Do not change signing in automation |

Last reviewed: 2026-09-14
