# Platform parity — Web vs iOS

WordCraft is one game in two shells: the React + Three.js client in `src/` is the playable product. The native iOS app is a Capacitor wrapper around `dist/`, plus a small Swift plugin for on-device speech.

Last compared: 2026-09-21

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
--- | --- | --- | --- | --- | ---
Movement | YES | YES | PARITY | - | WASD / joystick
Camera | YES | YES | PARITY | - | Mouse look / drag-to-look
Jump | YES | YES | PARITY | - | Space / blue button, coyote + buffer
Break / place | YES | YES | PARITY | - | Flowers are now pickable on both
Look-at English names | YES | YES | PARITY | - | Same HUD chip; tap (iOS) or F (web)
Nearby word discovery | YES | YES | PARITY | - | Toast + hint, does not pause play
Word chest say-it | YES | YES | PARITY | - | Overlay challenge (still pauses)
Inventory hotbar | YES | YES | PARITY | - | 10 slots, ladder in slot 10
Extra pockets | YES | YES | PARITY | - | Off-hotbar loot (flowers, cobble, ores)
Crafting | YES | YES | PARITY | - | Same recipes
Vocabulary / daily words | YES | YES | PARITY | - | `src/game/words.ts`
Ladder climb | YES | YES | PARITY | - | Space / jump held
Quests / friend jobs | NO | NO | GAP | P2 | Villager is chatter only; fetch jobs still unmerged
Save state | YES | YES | PARITY | - | localStorage; iOS mirrors to UserDefaults
Settings / parent PIN | YES | YES | PARITY | - |
Onboarding hints | YES | YES | PARITY | - | Touch-first copy
Keyboard controls | YES | N/A | WEB NATIVE | - | WASD, 1-0, E, F, P
Pointer lock | YES | N/A | WEB NATIVE | - |
Touch joystick / look | YES (mobile web) | YES | PARITY | - |
Haptic feedback | N/A | NO | GAP | P2 | Capacitor Haptics not wired; needs a real device
Speech recognition | YES (Web Speech) | YES (SFSpeechRecognizer) | PARITY | - | Native plugin, on-device
Safe areas | CSS `safe-t` / `safe-b` | YES | PARITY | - |
Multiplayer | YES | YES | PARITY | - | ATS local-network string on iOS
App Store signing | N/A | YES | IOS NATIVE | - | Do not change identities
Simulator / Xcode CI | N/A | NO (this host) | GAP | P1 | Linux cloud host has no Xcode
