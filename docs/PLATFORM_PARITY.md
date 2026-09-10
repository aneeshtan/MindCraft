# Platform parity

WordCraft ships one game (React + Three.js in `src/`). Web is the browser client. iOS is the same bundle inside Capacitor (`ios/`), plus a few native bridges.

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
---|---|---|---|---|---
Movement | YES | YES | PARITY | - | Keyboard / joystick
Camera | YES | YES | PARITY | - | Mouse look / drag look
Jump / climb | YES | YES | PARITY | - | Touch climb-hold on iOS
Break / place | YES | YES | PARITY | - | Flowers are now targetable on both
Look-at block names | YES | YES | PARITY | - | HUD label, no quiz popup
Collect-to-learn (first pickup TTS) | YES | YES | PARITY | - | Speaks the English word once per block type
Pickup hotbar slot | YES | YES | PARITY | - | Extra slot for flowers / ores; `-` key on web
Friend fetch quest | YES | YES | PARITY | - | Daily bring-me hunt + gift
Vocabulary discovery (proximity cards) | YES | YES | PARITY | - | Today's anchored words
Word chests | YES | YES | PARITY | - |
Daily word quest / review | YES | YES | PARITY | - | Review words now mark done
Crafting | YES | YES | PARITY | - | Includes Camp Lamp from coal
Inventory / hotbar | YES | YES | PARITY | - |
Save / continue | YES | YES | PARITY | - | iOS mirrors `wc_*` into Preferences
Settings / parent PIN | YES | YES | PARITY | - |
Onboarding hints | YES | YES | PARITY | - | Touch-first
Multiplayer | YES | YES | PARITY | - | iOS ATS allows local network
Speech recognition | YES (Web Speech) | YES (SFSpeechRecognizer) | PARITY | - | On-device on iOS
Haptic feedback | N/A | YES | IOS NATIVE | - | Pickup + friend-quest success
Keyboard controls | YES | N/A | WEB NATIVE | - |
Pointer lock | YES | N/A | WEB NATIVE | - |
Safe areas / landscape lock | PARTIAL | YES | IOS NATIVE | - |
Status bar / splash | N/A | YES | IOS NATIVE | - |
PWA install | YES | N/A | WEB NATIVE | - | Native build is the iOS install path
Xcode Simulator verification | N/A | NO (this host) | GAP | P2 | Linux cloud host has no Xcode
