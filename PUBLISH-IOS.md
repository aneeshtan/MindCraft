# Shipping Wordcraft on the App Store

The native app is the same game as the web build — one codebase, wrapped by
[Capacitor](https://capacitorjs.com) and rendered by WKWebView. Only three
things differ, and all three are handled automatically at runtime:

| | Web build | Native build |
|---|---|---|
| Speech recognition | `webkitSpeechRecognition` | `SFSpeechRecognizer`, on-device |
| Saved world & progress | `localStorage` | `localStorage`, mirrored to UserDefaults |
| Offline delivery | service worker | assets bundled in the `.app` |

`src/native/platform.ts` decides which path is live, so `npm run dev` still
behaves exactly as before.

---

## Why there is a native speech plugin

WKWebView does **not** expose the Web Speech API's recognition half — only
Safari proper does. Wrapping the app without addressing that would have retired
the microphone for every native user and dropped each "say it" step to the
letter-tap fallback.

`ios/App/App/WordcraftSpeechPlugin.swift` bridges `SFSpeechRecognizer` instead,
which suits this app better than the browser API did:

- **`requiresOnDeviceRecognition`** — audio never leaves the iPad. That keeps the
  app genuinely offline and makes the App Privacy answers below honest ones.
- **`contextualStrings`** — the recogniser is biased toward the word actually on
  screen, which is what rescues a five-year-old's "flower" or "chicken".

It is a first-party plugin rather than a community one on purpose: the popular
community plugin has no `Package.swift`, so Capacitor 8's SPM build drops it
silently and speech fails at runtime with no build error.

> **Test speech on real hardware before submitting.** The Simulator has no
> microphone and does not ship the on-device recognition models, so it can only
> prove the app builds, launches and renders — not that recognition works.

---

## Prerequisites

- **Apple Developer Program** — $99/yr. Required for App Store distribution;
  free personal signing expires every 7 days and cannot reach the Store.
- **Xcode** with command line tools.
- An iPad to test on. The iPhone layout is deliberately not supported: the game
  is landscape-iPad-only (`UIRequiresFullScreen`, landscape orientations only).

## Everyday workflow

```bash
npm run build          # web assets -> dist/
npx cap sync ios       # copy dist/ into the app + refresh native deps
npx cap open ios       # open Xcode
```

`npx cap sync ios` after **every** web change — the native app serves the copy
inside `ios/App/App/public`, not `dist/`.

## First-time Xcode setup

1. Select the **App** target → **Signing & Capabilities**.
2. Set your Team. Bundle identifier is `com.aneeshtan.wordcraft` (change it in
   both Xcode and `capacitor.config.ts` if you want a different one).
3. Leave **Automatically manage signing** on.

## Releasing

1. Bump **Version** (`MARKETING_VERSION`) and **Build** (`CURRENT_PROJECT_VERSION`).
   Build must increase on every upload, even for the same version.
2. Set the run destination to **Any iOS Device (arm64)**.
3. **Product → Archive**, then **Distribute App → App Store Connect**.

---

## App Store Connect

**Category:** Education. **Age rating:** 4+.

### Kids Category

Wordcraft qualifies, and is unusually well placed for it because it genuinely
collects nothing:

- ✅ No third-party analytics or advertising SDKs — there are none in the bundle.
- ✅ No external links reachable by a child. Nothing in the native UI opens
  Safari or another app. The only free-text network address is **Server
  settings** inside Play with a Friend, and that box sits behind the parent
  PIN. Keep new outbound links behind that same gate.
- ✅ A privacy policy URL is **required** even though no personal data is
  collected. Host `docs/privacy.html` and paste that URL into App Store
  Connect. The contact address in that file is `info@hafatalghad.com`.

### App Privacy questionnaire

Answer **"Data Not Collected"**. The world, learned words, awards and settings
live in local storage and UserDefaults on the device, and speech recognition
refuses to run unless it can stay on-device (`requiresOnDeviceRecognition`).
Play with a Friend, if a child opens it, relays a made-up name and live block
updates to the family's own server and does not write them to disk. Ready-to-paste
answers, including that distinction, are in `APP-STORE-CONNECT.md`.

### Guideline 4.2 (minimum functionality)

Webview-wrapped apps do get rejected under 4.2. Wordcraft has a strong case, and
the reviewer notes should say so plainly:

- It is a full 3D voxel game with its own engine, not a wrapped website.
- It works with **no network at all** — everything is bundled.
- It uses native platform capability: on-device speech recognition.
- There is no corresponding website to visit instead.

### Screenshots

Required for iPad 13" (2064 × 2752 or 2048 × 2732). Capture from the Simulator:

```bash
xcrun simctl boot "iPad Pro 13-inch (M4)"
xcrun simctl io booted screenshot shot.png
```

Good candidates: the title screen, a word-discovery card mid-lesson, the world
at sunset, and the awards screen.

---

## Known gaps

- **App icon** is a native 1024×1024 sRGB PNG with no alpha, drawn by
  `tools-icon-generator.py` (128×128 pixel grid, integer 8× scale). It is not
  an upscale of `public/icons/icon-512.png`.
- **Launch screen** is the Wordcraft wordmark on `#10131a`, in
  `LaunchScreen.storyboard` and `Splash.imageset`. Regenerate both images with
  `python3 tools-icon-generator.py`.
- The **service worker is disabled** in the native build on purpose — a stale
  cache inside an app bundle would be a liability, and the assets are local
  already.
- **Play with a Friend** is still on the title screen. There is no chat and
  names are made up, but a child can join any world that server currently has
  open. Whether that lobby should stay in the Kids Category build is an owner
  decision; see `APP-STORE-CONNECT.md`.
