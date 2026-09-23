# WordCraft platform parity

Single React + Three.js client in `src/`. The native iOS app is that same bundle inside Capacitor / WKWebView (`ios/`). Shared play rules live in `src/game/`. Do not assume a Web-only fix exists on iOS, or the reverse.

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
---|---|---|---|---|---
Movement | YES | YES | PARITY | - | Keyboard + touch joystick share the same engine
Camera | YES | YES | PARITY | - | Mouse look / pointer lock on Web; drag-to-look on iOS
Jump / coyote / ladder climb | YES | YES | PARITY | - | Touch jump holds climb like Space
Break / place | YES | YES | PARITY | - | Break ray now hits flowers; place ray still walks through them
Look-at English names | YES | YES | PARITY | - | Shared `src/game/look.ts`. “You see Grass” chip, no pause
Say-it from look-at | YES | YES | PARITY | - | SAY IT chip; F on Web
Nearby word discovery | YES | YES | PARITY | - | Toast + spoken word; does **not** pause play
Friend fetch jobs | YES | YES | PARITY | - | Shared `src/game/jobs.ts`. Flower → wood → ladder, then today’s words
Inventory hotbar | YES | YES | PARITY | - | Same 10 slots
Extra pockets | YES | YES | PARITY | - | Flowers, cobble, ores; tap to hold and place
Crafting | YES | YES | PARITY | - | Ladder recipe highlighted while that job is active
Word chests | YES | YES | PARITY | - | Known words skip the card and open with a cheer
Daily vocabulary set | YES | YES | PARITY | - | `src/game/words.ts`
Learn panel / picture match | YES | YES | PARITY | -
Speech recognition | YES | YES | WEB/IOS NATIVE | - | Web: `webkitSpeechRecognition`. iOS: `SFSpeechRecognizer` on-device
First-pickup TTS | YES | YES | PARITY | -
Awards / XP-style unlocks | YES | YES | PARITY | - | Kind Friend after 3 gifts
Save world + progress | YES | YES | PARITY | - | `localStorage`; iOS mirrors `wc_*` to UserDefaults
Job progress persist | YES | YES | PARITY | - | `wc_jobs_v1` (mirrored on iOS)
Onboarding hints | YES | YES | PARITY | - | Touch-first copy; Web still has Help
Parent PIN / dashboard | YES | YES | PARITY | -
Multiplayer | YES | YES | PARITY | - | iOS allows local-network ATS
Haptic feedback | N/A | NO | IOS NATIVE | P2 | Capacitor Haptics — needs a real device to tune
Keyboard controls | YES | N/A | WEB NATIVE | - | WASD, 1-9, E, F, P
Touch 44pt targets | PARTIAL | YES | PARITY | - | Hotbar + extra pockets are 44px on touch
iPhone layout | YES (responsive web) | NO | IOS NATIVE | P2 | Native build is landscape iPad-only
Pointer lock | YES | N/A | WEB NATIVE | -
Service worker offline | YES | N/A | WEB NATIVE | - | Disabled in the native bundle on purpose
Safe areas | YES | YES | PARITY | - | CSS `safe-t` / `safe-b`
Orientation lock | CSS portrait overlay | Native landscape | IOS NATIVE | - | iOS Info.plist landscape only
