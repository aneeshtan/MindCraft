# WordCraft platform parity

Web and iOS share one TypeScript game (`src/`). iOS is a Capacitor wrapper around `dist/` plus native speech and haptics.

| FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES |
| --- | --- | --- | --- | --- | --- |
| Movement | YES | YES | PARITY | - | Keyboard / joystick |
| Camera | YES | YES | PARITY | - | Mouse / drag |
| Jump / climb | YES | YES | PARITY | - | Hold Space or jump to climb ladders |
| Break / place / collect | YES | YES | PARITY | - | Flowers are pickable on both |
| Look-at names | YES | YES | PARITY | - | Crosshair label + sky / water / mobs |
| First-pickup word | YES | YES | PARITY | - | Speaks English name, no quiz |
| Friend fetch quests | YES | YES | PARITY | - | Villager asks for world / crafted items |
| Inventory + hotbar | YES | YES | PARITY | - | Last mined hotbar slot auto-selects |
| Crafting | YES | YES | PARITY | - | Includes Camp Lamp (coal + planks) |
| Vocabulary discovery | YES | YES | PARITY | - | Contextual; chests still use say-it |
| Learn panel (say / spell) | YES | YES | PARITY | - | Native SFSpeech on iOS |
| Quests / daily words | YES | YES | PARITY | - | Shared `words.ts` + `quests.ts` |
| Rewards / achievements | YES | YES | PARITY | - | Shared |
| Save state | YES | YES | PARITY | - | localStorage; iOS mirrors to UserDefaults |
| Settings / parent PIN | YES | YES | PARITY | - | Shared |
| Multiplayer | YES | YES | PARITY | - | WebSocket; iOS ATS allows LAN |
| Onboarding hints | YES | YES | PARITY | - | Touch-first copy |
| Keyboard controls | YES | N/A | WEB NATIVE | - | WASD, 1-0, E, P |
| Pointer lock | YES | N/A | WEB NATIVE | - | |
| Touch controls | YES | YES | PARITY | - | Required on iPhone/iPad |
| Haptic feedback | PARTIAL | YES | IOS NATIVE | - | Web vibrate fallback |
| Speech recognition | YES | YES | PARITY | P2 | Web Speech vs on-device SFSpeech |
| Offline PWA | YES | N/A | WEB NATIVE | - | Native app ships assets |

Last reviewed: 2026-09-11
