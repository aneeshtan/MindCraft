# WordCraft platform parity

WordCraft is one game: the Web client in `src/` (React + Three.js) and a native iOS app that wraps the same `dist/` bundle with Capacitor. Game rules live in shared TypeScript. Native-only code is thin (speech, haptics, durable storage).

FEATURE | WEB | IOS | STATUS | PRIORITY | NOTES
--- | --- | --- | --- | --- | ---
Movement | YES | YES | PARITY | - | WASD / joystick
Camera | YES | YES | PARITY | - | Mouse look / drag
Jump | YES | YES | PARITY | - | Space / blue button
Mine / place | YES | YES | PARITY | - | Flowers are now hittable on both
Look-at names | YES | YES | PARITY | - | Crosshair / aim shows the English word
First-pickup TTS | YES | YES | PARITY | - | Speaks the word once; no quiz
Proximity discovery | YES | YES | PARITY | - | Toast + speech; optional Say it chip
Inventory / hotbar | YES | YES | PARITY | - | Extra held slot for flowers / ores
Crafting | YES | YES | PARITY | - | Includes Camp Lamp (coal + planks)
Vocabulary quest | YES | YES | PARITY | - | Daily 5 + review words
Word chests | YES | YES | PARITY | - | Still a say-to-open treasure beat
Quests / awards | YES | YES | PARITY | - |
Save state | YES | YES | PARITY | - | localStorage; iOS mirrors to UserDefaults
Settings / parent PIN | YES | YES | PARITY | - |
Onboarding | YES | YES | PARITY | - | Touch hints on iPhone / iPad
Keyboard controls | YES | N/A | WEB NATIVE | - | 1–9 / 0, E, P
Pointer lock | YES | N/A | WEB NATIVE | - |
Touch controls | YES | YES | PARITY | - | Also used by mobile web
Speech recognition | YES | YES | PARITY | - | Web Speech API vs SFSpeechRecognizer
Haptic feedback | N/A | YES | IOS NATIVE | - | Success on spoken word; impact on pickup
Durable save mirror | N/A | YES | IOS NATIVE | - | `src/native/persist.ts`
Multiplayer | YES | YES | PARITY | - | Same WebSocket server
Offline play | YES | YES | PARITY | - | iOS ships `dist/` in the bundle

## Architecture

- Web: Vite + React, `npm run dev` / `npm run build`
- iOS: `ios/App/App.xcodeproj`, Capacitor `webDir: dist`
- Shared play rules: `src/game/words.ts`, `src/game/blocks.ts`, `src/game/look.ts`, `src/game/engine.ts`
- Native-only: `ios/App/App/WordcraftSpeechPlugin.swift`, `src/native/speech.ts`, `src/native/persist.ts`

Do not assume a Web fix is automatically verified on a device. The Linux cloud host cannot run Xcode or Simulator.
