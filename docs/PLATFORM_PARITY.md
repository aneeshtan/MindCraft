# Platform parity — Web vs iOS

WordCraft is **one game codebase**. The native iOS app is the same Vite/React/Three.js client wrapped by Capacitor (WKWebView). Gameplay rules, vocabulary, crafting, quests, and saves are shared. Native code only fills gaps WKWebView cannot do.

| FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES |
|---|---|---|---|---|---|
| Movement | YES | YES | PARITY | - | WASD + pointer lock on web; on-screen joystick on iOS |
| Camera | YES | YES | PARITY | - | Mouse look (web); drag-to-look (iOS) |
| Jump / coyote / ladder climb | YES | YES | PARITY | - | Touch jump button holds climb like Space |
| Break / place blocks | YES | YES | PARITY | - | Shared engine; flowers are now pickable on both |
| Look-at block name | YES | YES | PARITY | - | Crosshair label + selection outline; reading practice while exploring |
| Collect-to-learn pickups | YES | YES | PARITY | - | Mining pops the English word and speaks it the first time that session |
| Inventory / hotbar | YES | YES | PARITY | - | Shared `hotbarFor` + save |
| Crafting | YES | YES | PARITY | - | Speaks the crafted noun |
| Vocabulary discovery (anchors) | YES | YES | PARITY | - | Walk near trees, water, flowers, etc. |
| Word chests | YES | YES | PARITY | - | Shared loot + speech card |
| Daily word quest | YES | YES | PARITY | - | Reviews now mark done when spoken |
| Speech recognition | YES | YES | PARITY | - | Web: `webkitSpeechRecognition`. iOS: on-device `SFSpeechRecognizer` |
| Save / continue world | YES | YES | PARITY | - | `localStorage`; iOS mirrors to UserDefaults |
| Settings / parent PIN | YES | YES | PARITY | - | Shared |
| Multiplayer | YES | YES | PARITY | - | Same WS protocol; iOS ATS allows local network |
| Keyboard controls | YES | N/A | WEB NATIVE | - | 1-9/0 hotbar, E words, P pause |
| Hover / pointer lock | YES | N/A | WEB NATIVE | - | |
| Touch controls | PARTIAL | YES | IOS NATIVE | - | Web touch works in mobile Safari/PWA |
| Haptic feedback | N/A | YES | IOS NATIVE | - | Light/medium/heavy on mine, place, craft, damage |
| On-device speech | N/A | YES | IOS NATIVE | - | Audio never leaves the device |
| Durable save mirror | N/A | YES | IOS NATIVE | - | UserDefaults backup of `wc_*` keys |
| PWA / Add to Home Screen | YES | N/A | WEB NATIVE | - | Native app is the iOS install path |
| iPhone portrait | N/A | NO | IOS NATIVE | P2 | Landscape iPad-first; portrait overlay asks to rotate |
| Status bar / splash | N/A | YES | IOS NATIVE | - | Hidden status bar, branded splash |

## Architecture

- **Web:** `src/` + Vite. Tests: `npm test` (includes headless Chrome).
- **iOS:** `ios/App/App.xcodeproj`. Run `npm run build && npx cap sync ios` after web changes. This Linux environment cannot compile or launch the Simulator.
- **Shared:** `src/game/*` (world, engine, words, blocks), `src/components/*`, `src/net/*`.
- **iOS-only:** `ios/App/App/WordcraftSpeechPlugin.swift` (speech + haptics), `src/native/persist.ts`, `src/native/speech.ts`, `src/native/haptics.ts`.

Do not force identical chrome. Keep pointer-lock on web and haptics on iOS.
