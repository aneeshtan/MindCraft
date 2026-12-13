# App Store Connect — paste-ready copy

Wordcraft, iPad only, English. Bundle ID `com.aneeshtan.wordcraft`.
The binary is already iPad-only and landscape-only (`TARGETED_DEVICE_FAMILY` = iPad,
landscape left/right). Current Xcode version is **1.1 (2)** — raise the build
number before each upload.

Character counts below were checked against the strings in this file.
Do not paste the "Before you submit" section into the description.

---

## Paste into the listing

**Name** (9 / 30)

```
Wordcraft
```

**Subtitle** (24 / 30)

```
Say words. Build worlds.
```

**Promotional text** (164 / 170) — can be changed later without a new binary

```
Say a word, then build with it. Wordcraft is an offline block world for young children: 150 words, short sentences, and no ads or account. Speech stays on the iPad.
```

**Description**

```
Wordcraft is a block-building world where young children learn words by saying them.

Explore a soft, colorful land of candy trees, flowers, caves, and animals. Point at anything and its English name pops up. Five new words are waiting each day. Say a word out loud — or tap the letters — and the world answers with treasure, fireworks, and a new block to build with. Practice grows from single words into short sentences.

What children do
• Walk, build, and explore a voxel world made for small hands
• Learn 150 words, from "tree" and "bunny" onward, plus 40 short sentences
• Pick flowers, chop wood, and craft a ladder for a friend who asks for help
• Open word chests, meet a trader, shear a sheep, and tame a horse with wheat
• Choose a look: pastel Candy World, or Dark Blocks with goofy green zombies
• Play Counting Meadow, Addition Adventure, and Color Sort
• Earn awards such as First Word, Word Explorer, and Horse Friend

Made for families
• Speech is recognized on the iPad. Audio is not recorded and is not uploaded
• No ads, no account, and no in-app purchases
• A parent PIN guards the dashboard, the daily play limit (30 minutes to start), and which server the iPad uses
• Friendly Mode starts on, so creatures cannot hurt the player. Night visitors are silly, and a parent can turn them off
• The adventure works with no network. Play with a Friend is optional: a made-up name such as "Sunny Otter", shared blocks, and no chat

Wordcraft plays in landscape on iPad. Turn the device sideways and start the adventure.
```

**Keywords** (98 / 100) — comma-separated, no spaces, and not the app name

```
learn,reading,phonics,vocabulary,spelling,preschool,kindergarten,blocks,speak,letters,kids,animals
```

**Promotional text, subtitle, and keywords do not repeat "Wordcraft".**

**URLs**

| Field | Value |
| --- | --- |
| Privacy Policy URL | The public URL of `docs/privacy.html` after you host it. With GitHub Pages set to the `/docs` folder on this repo, that is `https://aneeshtan.github.io/MindCraft/privacy.html`. Open the URL in a browser and confirm it loads before you paste it. |
| Support URL | The same page is enough. It includes the contact address. |
| Marketing URL | Leave blank. |
| Copyright | `© 2026` plus the name on the Apple Developer account. |

The contact address in `docs/privacy.html` is `info@hafatalghad.com`. It appears on one line in the Contact section (the mailto target and the visible text). Change that line if the address changes.

---

## Category, Kids, age rating

| Field | Answer |
| --- | --- |
| Primary category | Education |
| Secondary category | Games |
| Kids Category | On. Age band **Ages 5 & Under**. |
| Price | Free. There are no purchases in the app. |

The Xcode target's category key is `public.app-category.education`. Shoppers see the App Store Connect categories above, not that key.

**Age rating questionnaire (result should be 4+)**

| Question | Answer | Why |
| --- | --- | --- |
| Cartoon or fantasy violence | Infrequent / Mild | Night zombies exist. Friendly Mode is on by default, so they cannot hurt the player. A parent can turn that off; a bump then does light damage. No blood. |
| Realistic violence | None | |
| Horror / fear | None | The game calls them "silly" visitors, not horror. |
| Profanity, mature, sexual content, alcohol, tobacco, drugs, gambling | None | |
| Unrestricted web access | No | No in-app browser and no link that opens Safari. |
| Messaging and chat | No | No free-text chat. The only typed field a child sees in multiplayer is a 4-letter world code. |
| Advertising | No | |
| Parental controls | Yes | Parent PIN, daily play limit, Friendly Mode, night visitors. |
| User-generated content | See the note below | |

User-generated content: other players in a shared world can place and remove blocks. They cannot send a message, a photo, or a custom name (the name is picked from a fixed list of adjectives and animals). If a question means "can strangers post unrestricted content", answer **No**. If it means "can another player's blocks appear", answer **Yes** and point the reviewer at the notes below. Either way this stays inside 4+ and the Kids Category only if the lobby decision in "Before you submit" is acceptable to you.

---

## App Privacy

**Data Not Collected.**

That matches the binary:

- No analytics SDK, no advertising SDK, no tracking domain. `NSPrivacyTracking` is false and `NSPrivacyCollectedDataTypes` is empty.
- Progress, words, awards, settings, and the parent PIN stay in local storage, mirrored to UserDefaults (`CA92.1`) so iOS can evict website storage without deleting the world.
- Speech runs only with `requiresOnDeviceRecognition`. If the iPad cannot do that, the app does not upload audio; the child taps letters instead.
- Play with a Friend, only after a child opens it, relays a made-up name, a color, position, and block edits to the family's server for the live session. The server does not write that to disk and it is not linked to an account. Apple's definition of "collect" is data you keep longer than needed to service the live request. This relay is not stored as a profile.

If the privacy form forces a data type anyway, declare only **Gameplay Content**, not linked to identity, not used for tracking, purpose **App Functionality**. Do not declare Name, Email, User ID, Precise Location, or Audio Data.

**Privacy Nutrition Label short answers**

| Question | Answer |
| --- | --- |
| Do you or your third-party partners collect data from this app? | No |
| Do you use data for tracking? | No |
| Do you use data to show ads? | No |

---

## Guideline 4.2 review notes

Paste into App Review Information → Notes. Sign in is not required. There is no demo account.

```
Wordcraft is a complete offline game, not a website wrapped in a web view.

- The 3D voxel world, vocabulary (150 words, 40 sentences), crafting, animals, and minigames are bundled inside the app. capacitor.config.ts sets no server URL. The app launches and is playable with networking disabled.
- Speech recognition is a native plugin (WordcraftSpeechPlugin.swift) using SFSpeechRecognizer with requiresOnDeviceRecognition. WKWebView does not provide the Web Speech API, so this is platform capability the website cannot offer. Please test "say it" on a real iPad; the Simulator has no on-device speech models. If recognition is unavailable the child taps the letters instead.
- There is no account, no ads, no analytics SDK, and no in-app purchase. A parent PIN (math question, then 4 digits) guards Parent Dashboard, the daily play limit, and Server settings.
- Play with a Friend is optional. It does not run until that button is tapped. There is no chat. Names are chosen from a fixed list (for example "Sunny Otter"). Server settings, the only place a custom address can be typed, is behind the parent PIN.
- Microphone and speech prompts: audio is used only during a "say it" turn, stays on device, and is not recorded.

Kids Category, ages 5 and under. Privacy policy URL is the hosted copy of docs/privacy.html.
```

**Export compliance:** the target sets `ITSAppUsesNonExemptEncryption` to false. When asked, answer that the app does not use non-exempt encryption. Live multiplayer uses ordinary HTTPS/WSS only.

**Review contact:** `info@hafatalghad.com`, or whichever address you put in the privacy page.

---

## Screenshot checklist

The app does not support iPhone or portrait. Upload **landscape** iPad screenshots only.

**Required size:** iPad Pro 13-inch, **2752 × 2064** pixels (landscape).
If App Store Connect still asks for the previous 12.9-inch slot, use **2732 × 2048** landscape for that slot. Do not upload 2064 × 2752 portrait shots; the app shows a "turn sideways" screen in portrait.

Capture on the iPad Pro 13-inch simulator after `npx cap sync ios`, with the simulator rotated to landscape (Device → Rotate Right, or Cmd-Right), then:

```
xcrun simctl io booted screenshot wordcraft-01-title.png
```

Confirm the PNG is 2752 × 2064 before uploading. Up to 10 screenshots; the first three are what shoppers see, in this order:

1. **Title screen** — WORDCRAFT wordmark, "Start Adventure" or "Continue World", today's word stars. This is the first screenshot.
2. **In the world, daytime** — grass, a tree or animal, on-screen controls visible. Shows it is a real game.
3. **A word card** — a picture word such as flower, tree, or bunny, with the say-it / letter buttons. Shows the learning.
4. **Building** — a few placed blocks or a small house, so "build" is visible.
5. **Awards** — stars and an award such as First Word or Word Explorer.
6. **A minigame** — Counting Meadow, Addition Adventure, or Color Sort, mid-round.

Do not upload: the parent PIN pad, Server settings, an error banner, or the Safari install instructions (those are not in the native app).

App preview video is optional. Skip it for the first submission.

---

## Before you submit (do not paste)

### Already true in this branch

- App Store icon is the cotton-candy icon: a native 1024×1024 sRGB PNG with no alpha channel. Regenerate the icon, web icons and splash with `node tools/app-art.mjs <outDir>`.
- Launch screen is pink (`#f7c9ec`, `LaunchScreen.storyboard` + `Splash.imageset`). Capacitor's splash background is the same color, and the splash hides on the first frame.
- `PrivacyInfo.xcprivacy` is already in the app target's Copy Bundle Resources. It declares UserDefaults reason `CA92.1`, which covers `@capacitor/preferences` (that plugin does not ship its own manifest). File-timestamp, disk-space, system-boot-time, and active-keyboard APIs are not used.
- `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription` explain, in parent language, that audio stays on the device and is not recorded or sent. Speech recognition now refuses to start unless on-device recognition is available, so those sentences stay true.
- `.env` is tracked because the web build bakes in `VITE_WC_SERVER`. The file contains that one public hostname and no password, token, or API key. Do not add credentials to it.

### Owner decision — public multiplayer lobby

Play with a Friend is still on the title screen, with no parent PIN in front of the button itself. A child who taps it connects to the server this build was made for and can join any world that server currently lists. There is no chat and names are made up, but it is still contact with whoever else has a world open, and it is a network connection.

Server settings (typing a different address) is behind the parent PIN. The connected hostname is shown as plain text, not as a link.

Pick one before review, if you want the strictest Ages 5 & Under reading:

1. Leave it, and keep the 4.2 note above (family play, no chat). This is the current build.
2. Put the whole Play with a Friend button behind the parent PIN.
3. Hide Play with a Friend in the iOS build and ship the iPad app as single-player only.

This branch does not choose 2 or 3, because that removes a feature families use.

### Xcode

1. `npm run build`, then `npx cap sync ios`, then `npx cap open ios`.
2. Target **App** → Signing & Capabilities. Team is already `WC955H63L3`. Automatic signing. Bundle ID `com.aneeshtan.wordcraft`.
3. Confirm the App Icon asset and the launch screen on an iPad simulator (landscape). The icon in the asset catalog should be the pink cotton-candy icon.
4. On a **physical iPad**, accept the microphone and speech prompts and complete one "say it" word. The Simulator cannot prove recognition.
5. Bump **Build** (`CURRENT_PROJECT_VERSION`) so it is higher than any build already uploaded. Version can stay 1.1.
6. Destination **Any iOS Device (arm64)** → Product → Archive → Distribute App → App Store Connect.
7. Host `docs/privacy.html` and paste the live URL into Privacy Policy URL and Support URL.

### App Store Connect, in order

1. New app, iOS, bundle ID `com.aneeshtan.wordcraft`, primary language English (U.S.).
2. Paste the fields in this file. Categories Education / Games. Turn on Kids Category, Ages 5 & Under.
3. Age rating from the table above. App Privacy: Data Not Collected.
4. Upload the six landscape screenshots. Pricing: Free. Availability: the countries you want.
5. Paste the 4.2 notes. Export compliance: No. Attach the build from the archive.
6. Submit for review once the privacy URL loads in a browser and you have decided what to do about the multiplayer lobby.
