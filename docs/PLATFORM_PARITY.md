# WordCraft platform parity

WordCraft is one web client (`src/`) wrapped for iOS by Capacitor (`ios/`). Gameplay rules live in shared TypeScript. Native-only pieces are speech, durable storage, and system chrome.

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
---|---|---|---|---|---
Movement | YES | YES | PARITY | - | Keyboard on web, joystick on iOS
Camera | YES | YES | PARITY | - | Mouse / pointer-lock on web, drag look on iOS
Jump / climb | YES | YES | PARITY | - | Hold-to-climb on both
Break / place blocks | YES | YES | PARITY | - | Flowers are now targetable on both
Inventory + extra held | YES | YES | PARITY | - | Last-mined off-hotbar item (flowers, coal) sits in an extra slot
Crafting | YES | YES | PARITY | - | Includes Camp Lamp (coal + planks)
Friend fetch quests | YES | YES | PARITY | - | Villager asks for flower → wood → ladder → lamp
First-pickup English names | YES | YES | PARITY | - | TTS once per new block word, no freeze
Vocabulary discovery | YES | YES | PARITY | - | Proximity still opens a say-it card (pauses play)
Word chests | YES | YES | PARITY | - | Say-the-word to loot
Daily word quest | YES | YES | PARITY | - | Listen / say / letter fallback
Save state | YES | YES | PARITY | - | localStorage; iOS mirrors to UserDefaults
Settings / parent PIN | YES | YES | PARITY | - |
Multiplayer | YES | YES | PARITY | - | Same WebSocket server
Speech recognition | YES | YES | PARITY | - | Web Speech API vs SFSpeechRecognizer
Haptic feedback | N/A | PARTIAL | IOS NATIVE | P3 | Speech plugin only; no quest haptics yet
Keyboard controls | YES | N/A | WEB NATIVE | -
Touch controls | PARTIAL | YES | IOS NATIVE | - | Also used on mobile web
Safe areas / status bar | PARTIAL | YES | IOS NATIVE | -
Offline play | YES | YES | PARITY | - | PWA on web, bundled assets on iOS
Simulator / device QA | YES | NO (this host) | GAP | P1 | Linux cloud host has no Xcode
