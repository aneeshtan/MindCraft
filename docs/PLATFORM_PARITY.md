# Platform parity

WordCraft is one game in two shells.

- **Web** is the React + Three.js client in `src/`.
- **iOS** is the same client wrapped by Capacitor (`ios/`), plus on-device speech (`WordcraftSpeechPlugin.swift`) and a UserDefaults mirror of `localStorage` (`src/native/persist.ts`).

Gameplay rules, vocabulary, quests, inventory and crafting therefore live once. Native-only behaviour is called out below.

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
--- | --- | --- | --- | --- | ---
Movement | YES | YES | PARITY | - | Keyboard (web) / joystick (iOS)
Camera | YES | YES | PARITY | - | Mouse look vs drag-to-look
Jump / climb | YES | YES | PARITY | - | Space vs hold jump; ladders on both
Break / place blocks | YES | YES | PARITY | - | Click vs pickaxe / hand
Mine flowers | YES | YES | PARITY | - | Look-ray hits flowers on both
Off-hotbar extras | YES | YES | PARITY | - | Flowers, ores; tap to hold
Inventory / hotbar | YES | YES | PARITY | - |
Crafting | YES | YES | PARITY | - |
Friend fetch jobs | YES | YES | PARITY | - | Flower → wood → ladder; shared `src/game/quests.ts`
Vocabulary discovery | YES | YES | PARITY | - | Hear the word in-world; optional “Say it?”
Word chests | YES | YES | PARITY | - |
Daily Word Adventure | YES | YES | PARITY | - |
Awards / XP-like unlocks | YES | YES | PARITY | - |
Onboarding hints | YES | YES | PARITY | - | Touch-first copy; friend job is step 3
Save state | YES | YES | PARITY | - | iOS additionally mirrors into Preferences
Settings / parent PIN | YES | YES | PARITY | - |
Multiplayer | YES | YES | PARITY | - | iOS ATS allows LAN
Speech recognition | YES (Web Speech) | YES (SFSpeechRecognizer) | PLATFORM NATIVE | - | Same “say it” contract
Keyboard controls | YES | N/A | WEB NATIVE | - |
Hover states | YES | N/A | WEB NATIVE | - |
Touch joystick | YES (when touch) | YES | PARITY | - |
Haptic feedback | N/A | NO | GAP | P3 | Not wired; Capacitor Haptics not a dependency
Safe areas | PARTIAL | YES | IOS NATIVE | P2 | `safe-t` / `safe-b` CSS
Pointer lock | YES | N/A | WEB NATIVE | - |
Background / restore | browser tab | Preferences flush | IOS NATIVE | - |
iPad layout pass | responsive web | Capacitor | GAP | P2 | Needs Simulator / device

Last reviewed: 2026-09-16
