# Platform parity

WordCraft is one TypeScript/React/Three.js client (`src/`). The **web** app is that client in a browser. The **iOS** app is the same client wrapped by Capacitor, plus a small native layer (speech, durable storage, splash). Gameplay rules belong in `src/game/` so both platforms stay aligned.

Last reviewed: 2026-09-18

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
--- | --- | --- | --- | --- | ---
Movement | YES | YES | PARITY | - | WASD / joystick
Camera | YES | YES | PARITY | - | Mouse look / drag-to-look
Jump | YES | YES | PARITY | - | Touch jump also holds climb
Climbing / ladders | YES | YES | PARITY | - | Craftable ladder block
Break / place blocks | YES | YES | PARITY | - | Flowers are now pickable (break ray hits them; place ray still goes through)
Look-at English names | YES | YES | PARITY | - | Crosshair label for the block in view (shared HUD)
Inventory / hotbar | YES | YES | PARITY | - | 10 slots; ladder is slot 10 / key 0
Crafting | YES | YES | PARITY | - | Planks, glass, bricks, lamp, ladder
Friend fetch jobs | YES | YES | PARITY | - | Village friend asks for flower → wood → ladder, then unmastered collectibles
Vocabulary discovery | YES | YES | PARITY | - | Walk-near anchors + first-pickup speech
Word chests | YES | YES | PARITY | - | Say-the-word to open (still pauses)
Daily word adventure | YES | YES | PARITY | - | 5 new + review
Speech practice | YES | YES | PARITY | - | Web Speech API vs SFSpeechRecognizer (on-device)
Onboarding hints | YES | YES | PARITY | - | Touch-first; includes help-a-friend step
Save / load world | YES | YES | PARITY | - | localStorage; iOS mirrored to UserDefaults
Settings / parent PIN | YES | YES | PARITY | - |
Multiplayer | YES | YES | PARITY | - | Same WebSocket server; iOS ATS allows LAN
Achievements / XP-like rewards | YES | YES | PARITY | - | Kind Friend award for 3 fetch jobs
Keyboard controls | YES | N/A | WEB NATIVE | - |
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
