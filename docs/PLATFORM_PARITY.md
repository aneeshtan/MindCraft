# Platform parity

WordCraft is one TypeScript/React/Three.js client (`src/`). The **web** app is that client in a browser. The **iOS** app is the same client wrapped by Capacitor, plus a small native layer (speech, durable storage, splash). Gameplay rules belong in `src/game/` so both platforms stay aligned.

Last reviewed: 2026-09-19

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
--- | --- | --- | --- | --- | ---
Movement | YES | YES | PARITY | - | WASD / joystick
Camera | YES | YES | PARITY | - | Mouse look / drag-to-look
Jump | YES | YES | PARITY | - | Touch jump also holds climb
Climbing / ladders | YES | YES | PARITY | - | Craftable ladder block
Break / place blocks | YES | YES | PARITY | - | Flowers are pickable (break ray hits them; place ray still goes through)
Look-at English names | YES | YES | PARITY | - | Blocks **and** animals under the crosshair; SAY IT when it is today's word
Inventory / hotbar | YES | YES | PARITY | - | 10 slots; ladder is slot 10 / key 0
Extra pockets | YES | YES | PARITY | - | Off-hotbar loot (flowers, cobble, ores) can be held and placed
Crafting | YES | YES | PARITY | - | Planks, glass, bricks, lamp, ladder
Friend fetch jobs | YES | YES | PARITY | - | Flower → wood → ladder, then leftover jobs matching today's unfinished words
Vocabulary discovery | YES | YES | PARITY | - | Nearby hint does not pause play; look-at / tap to say
Word chests | YES | YES | PARITY | - | Say-the-word to open (still pauses)
Daily word adventure | YES | YES | PARITY | - | 5 new + review
Speech practice | YES | YES | PARITY | - | Web Speech API vs SFSpeechRecognizer (on-device)
Onboarding hints | YES | YES | PARITY | - | Touch-first; includes look-at names and help-a-friend
Save / load world | YES | YES | PARITY | - | localStorage; iOS mirrored to UserDefaults (`wc_*` includes jobs)
Settings / parent PIN | YES | YES | PARITY | - | Parent reset also clears friend jobs
Multiplayer | YES | YES | PARITY | - | Same WebSocket server; iOS ATS allows LAN
Achievements / XP-like rewards | YES | YES | PARITY | - | Kind Friend award for 3 fetch jobs
Keyboard controls | YES | N/A | WEB NATIVE | - | F says the looked-at word
Hover / pointer lock | YES | N/A | WEB NATIVE | - |
Touch controls | PARTIAL | YES | IOS NATIVE | - | Also used on mobile web
Haptic feedback | N/A | NO | GAP | P2 | Pickup / word-success haptics need a Capacitor plugin + device
Safe areas | YES | YES | PARITY | - | CSS `safe-t` / `safe-b`
Speech retry / silence handling | YES | YES | PARITY | - | Silence is never scored as wrong
Offline play | YES | YES | PARITY | - | PWA + bundled `dist/`

## Notes

- Do not force identical chrome: iOS stays landscape, uses native speech, and persists through Preferences.
- A web-only fix is not an iOS fix until `dist/` is rebuilt and `npx cap sync` is run on a Mac. The game code itself is shared.
- This host cannot run Xcode or the Simulator. iOS claims in this table are from code review of `ios/` plus the shared client, not a device pass.
