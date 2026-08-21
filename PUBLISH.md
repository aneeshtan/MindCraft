# Publishing Wordcraft on your kid's iPad

Wordcraft is a complete, self-contained app. There is **no account and no data
collection** — the world, learning progress, awards and settings all live in the iPad's
local storage, and single-player needs no server at all. You have two ways to get it
onto the iPad.

> Want to play in the same world as your kid? That is **`MULTIPLAYER.md`** — a small
> server you run on your laptop (or deploy) that the game connects to on demand.
> Everything below still applies exactly as written; multiplayer is opt-in.

---

## Path 1 — Home Screen app (free, ~5 minutes, works today)

This makes Wordcraft look and feel like a normal iPad app: fullscreen, its own icon,
no browser bars, works offline.

1. **Host the build.** After `npm run build`, the `dist/` folder is the entire app —
   fonts, icons and bundles are all self-hosted, so it makes **zero external requests**
   and works with no network after the first load. Put it on any free static host:
   - **Netlify Drop** — https://app.netlify.com/drop → drag the `dist` folder in. Done.
   - **GitHub Pages / Vercel / Cloudflare Pages** — upload `dist/`, enable HTTPS.

   HTTPS is required: the service worker and "Add to Home Screen" only work in a
   secure context. Assets use relative paths, so a subpath URL like
   `https://you.github.io/wordcraft/` works as well as a domain root.
2. **Open it once in Safari** on the iPad (Chrome/Firefox on iPad are also Safari inside,
   so use Safari — it gives the best install experience).
3. Tap the **Share** button (square with the arrow pointing up).
4. Scroll → **Add to Home Screen** → **Add**.
5. Tap the new Wordcraft icon. It launches fullscreen in landscape, just like a game.

The game also includes an in-app **"Install on iPad"** button with these same steps.

### Shipping an update later
Re-run `npm run build` and re-upload `dist/`. The next time the iPad opens Wordcraft
with a network connection it picks up the new version automatically — the page shell is
fetched fresh, while unchanged pieces (the Three.js chunk, fonts, icons) are reused from
the on-device cache, so a typical update is a ~275 KB download rather than the whole app.
Nothing is lost: the world, words and awards live in local storage, untouched by updates.

### One note about speech recognition on Safari
Safari on iPad **does** support the browser Speech Recognition API, so the microphone
"say it out loud" path works on the Home Screen app. It needs a network connection —
Safari sends audio to Apple for recognition — and it asks for microphone permission
the first time a child taps the mic button.

Where recognition is unavailable — a browser without the API, a denied microphone, or
no network — Wordcraft detects it and switches that step to a built-in fallback that
still works great with a 5-year-old:

- **Tap the letters** of the word in order (big, colorful buttons) — reinforces spelling too, or
- **"Grown-up: tap if said"** — you listen and tap one button to award the star.

The same fallback appears after a few honest attempts at any word, so a child is never
stuck on one they cannot say.

Listening and pronunciation always work everywhere, because those use the built-in
speech synthesizer (no network needed).

For recognition that works fully **offline**, see the native app in
[PUBLISH-IOS.md](PUBLISH-IOS.md) — it uses on-device speech recognition instead.

---

## Path 2 — Real App Store app (paid, ~1–2 weekends)

Apple requires apps to be native wrappers. The game code itself doesn't change — you wrap it.

1. **Apple Developer account** — https://developer.apple.com ($99/year).
2. **Wrap with Capacitor** (or WKWebView + Swift):
   ```
   npm i @capacitor/core @capacitor/cli @capacitor/ios
   npx cap init Wordcraft com.yourname.wordcraft --web-dir dist
   npm run build && npx cap add ios && npx cap sync
   ```
   Then build in Xcode, sign with your developer certificate, and submit via App Store Connect.
3. **Upgrade speech recognition to the native level (recommended).** In the iOS wrapper,
   call Apple's **Speech framework** (`SFSpeechRecognizer`) — it runs fully on-device,
   offline, and is exactly the generous, kid-friendly recognition the game expects.
   Bridge it to the page with a small plugin that the app already listens for; the
   fallback modes above stay as a safety net.
4. **App Review notes that help approval:**
   - Kids Category: the app has no ads, no chat, no links, no purchases, and collects
     zero data — you can answer "No" to every data-collection question in App Privacy.
   - Microphone usage description: *"Wordcraft uses the microphone only while your
     child is practicing saying words, and audio is never recorded or stored."*

### For just your family (no App Store)
With the same developer account you can **sideload** the wrapped app straight onto
your kid's iPad from Xcode (free tier: 3 devices, 7-day re-sign) or via **TestFlight**
(up to 100 testers, 90 days) — no public App Store listing required.

---

## Either way, the game is already "iPad-ready"

- Touch-first controls: joystick, drag-to-look, three big action buttons
- Landscape lock, safe-area aware, no pinch-zoom accidents
- Offline-first: world, words, awards and saves persist on the device
- Parent Dashboard is gated behind a 3-second hold (kids can't wander in)
- Friendly Mode is on by default; zombies are silly, never scary
