# Platform parity

WordCraft is one TypeScript game (`src/`) wrapped for iOS by Capacitor (`ios/`, `webDir: dist/`). Shared play rules live in `src/game/`. Native-only extras are speech (`WordcraftSpeechPlugin.swift`) and durable save mirroring (`src/native/persist.ts`).

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
--- | --- | --- | --- | --- | ---
Movement | YES | YES | PARITY | - | Keyboard (WASD) on web; on-screen stick on iOS / touch
Camera | YES | YES | PARITY | - | Mouse look + pointer lock on web; drag-to-look on iOS
Jump | YES | YES | PARITY | - | Space vs holdable jump button (ladders need held climb)
Break / place blocks | YES | YES | PARITY | - | Flowers are ray targets on both (2026-09-15)
Off-hotbar held slot | YES | YES | PARITY | - | First non-hotbar pickup (flower, ore, cobble) becomes a held chip
Inventory | YES | YES | PARITY | - | Same hotbar + counts
Crafting | YES | YES | PARITY | - | Hammer panel; ladder recipe shared
Friend fetch jobs | YES | YES | PARITY | - | Flower → wood → ladder → Star Lamp; shared `src/game/quests.ts`
Vocabulary discovery | YES | YES | PARITY | - | Non-blocking toast + optional “Say it?” chip (2026-09-15)
Word chests | YES | YES | PARITY | - | Say-the-word gate still pauses — chests are treasure, not a pop quiz while walking
Daily Word Adventure | YES | YES | PARITY | - |
Awards / XP-style unlocks | YES | YES | PARITY | - | Kind Friend award for finishing the four jobs
Quests (NPC fetch) | YES | YES | PARITY | - | World friend, not a separate homework screen
Onboarding | YES | YES | PARITY | - | Touch gets move / look / help-a-friend hints
Save state | YES | YES | PARITY | - | localStorage; iOS also mirrors to native Preferences
Settings / parent PIN | YES | YES | PARITY | - |
Multiplayer | YES | YES | PARITY | - | Same WebSocket client; iOS ATS allows local LAN
Speech “say the word” | YES | YES | PARITY | P2 | Web Speech API vs on-device SFSpeechRecognizer
Haptic feedback | N/A | NO | IOS NATIVE | P3 | No haptic plugin yet
Keyboard controls | YES | N/A | WEB NATIVE | -
Safe areas / status bar | PARTIAL | YES | IOS NATIVE | - | Native hides status bar; CSS `safe-t` / `safe-b`
Pointer lock | YES | N/A | WEB NATIVE | -
Offline | YES (PWA SW) | YES (bundled dist) | PARITY | -
Simulator / device QA | YES (Chrome) | NOT IN CLOUD | GAP | P2 | Linux host has no Xcode; do not claim Simulator passes
