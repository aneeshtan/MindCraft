# WordCraft platform parity

Single React + Three.js client in `src/`. iOS is Capacitor wrapping the same `dist/` bundle, plus native speech (`WordcraftSpeechPlugin.swift`) and a UserDefaults mirror (`src/native/persist.ts`, `wc_*` keys).

| FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES |
| --- | --- | --- | --- | --- | --- |
| Movement | YES | YES | PARITY | - | WASD / joystick |
| Camera | YES | YES | PARITY | - | Mouse / drag |
| Jump + climb | YES | YES | PARITY | - | Ladder is climbable on both |
| Mine / place | YES | YES | PARITY | - | Flowers now pickable; place ray still goes through plants |
| Look-at English names | YES | YES | PARITY | - | Shared `src/game/look.ts` |
| Extra pockets | YES | YES | PARITY | - | Off-hotbar loot (flowers, cobble, ores) |
| Nearby word discovery | YES | YES | PARITY | - | Toast + hint; does not pause play |
| Friend fetch jobs | YES | YES | PARITY | - | Flower → wood → ladder, then today's leftover words |
| Inventory | YES | YES | PARITY | - | Hotbar + extras |
| Crafting | YES | YES | PARITY | - | Shared recipes |
| Vocabulary / daily quest | YES | YES | PARITY | - | Shared `src/game/words.ts` |
| Word chests | YES | YES | PARITY | - | Still a deliberate pause overlay |
| Speech practice | YES | YES | PARITY | - | Web Speech API vs SFSpeechRecognizer |
| Save state | YES | YES | PARITY | - | localStorage; iOS mirrors to Preferences |
| Multiplayer | YES | YES | PARITY | - | Same WebSocket server |
| Keyboard controls | YES | N/A | WEB NATIVE | - | F = say look-at word; 0 = ladder slot |
| Touch controls | PARTIAL | YES | IOS NATIVE | - | Joystick + look drag + 44px extra pockets |
| Haptic feedback | N/A | NO | GAP | P2 | Needs Capacitor Haptics + a real device |
| Pointer lock | YES | N/A | WEB NATIVE | - | |
| Speech on-device | N/A | YES | IOS NATIVE | - | `requiresOnDeviceRecognition` |

iOS Simulator / Xcode are not available on this Linux host. Capacitor serves the same bundle, so shared play-rule changes apply to both clients. Native-only gaps (haptics, real-device speech) stay listed above.
