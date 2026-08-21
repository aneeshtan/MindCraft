# Playing Wordcraft together

Wordcraft is still an offline game — everything in `PUBLISH.md` is unchanged, and the
iPad plays on a plane exactly as before. Multiplayer is an extra door: tap
**Play with a Friend** on the title screen and you and your kid end up in the same
world, walking around each other's houses.

There is **no sign-up and nothing to type but a four-letter world code**. Each device
invents a silly name for itself the first time it goes online — *Sunny Otter*,
*Brave Badger* — and that name floats above that player's head for everyone else.

---

## What is shared, and what is not

| Shared with everyone in the world | Stays on the device, always |
| --- | --- |
| The land (same seed) and every block anyone builds or breaks | Today's words, stars, awards and mastery |
| Chests, and the treasure they hand out | Play-time limits and Parent Dashboard settings |
| The clock — one sunset for everybody | The microphone (still only used for the "say it" button) |
| A made-up name, a colour, and where you are standing | Your own single-player world, untouched |

When your kid joins your world they are a **guest**: they build in your world, and
their own world is waiting exactly as they left it when they leave. Because you are
the host, everything they build lands in *your* save, so the treehouse you made
together is still there tomorrow.

There is no chat, no free-text field, and no way to type a message to another player —
the only things that travel are blocks, positions and made-up names.

---

## Path 1 — same Wi-Fi (nothing to deploy)

On the computer, in the project folder:

```
npm install      # once
npm run play     # builds the game, then starts the server
```

It prints something like:

```
  On this computer:  http://localhost:8787
  On the iPad:       http://192.168.1.20:8787
```

1. Open the **iPad** address in Safari on the iPad, and the same address on any other
   device joining (the computer can use `localhost`).
2. Whoever is hosting taps **Play with a Friend → Open My World**. Read the four
   letters out loud — that is the whole invitation.
3. Everyone else taps **Play with a Friend** and taps the world in the list
   ("Sunny Otter's World — 1 playing"). No code typing needed; the code box is there
   for when the list is being shy.

The server must stay running on the computer while you play. `Ctrl+C` stops it.

> Use `npm run server` instead if you have already built and just want the server back.

### Why open the game from the server's address?

Because then the game and the multiplayer server are the same address, and the iPad
connects with zero configuration. If you instead open the game from a public HTTPS
host (Netlify, GitHub Pages) the browser will refuse to talk to a plain `http://`
server on your home network — the game will tell you so in the lobby. Two ways round
it: open the game from the server address (easiest), or put the server on the internet
as below.

---

## Path 2 — over the internet

Deploy the included `Dockerfile` anywhere that runs containers. It builds the game and
serves it alongside the multiplayer server, so the deployed URL is both the game and
the meeting point.

```
fly launch --dockerfile Dockerfile     # Fly.io
```

Render / Railway: point a new Web Service at this repo, pick "Docker", done. The server
listens on `$PORT`, which those hosts set for you.

Then open `https://your-app.fly.dev` on both devices and play. Because the page and the
server share an address, the lobby connects on its own — nothing to configure.

**Using a deployed server with a differently-hosted game:** in the lobby tap
**Change server**, type the host name (`your-app.fly.dev`) and tap **Connect**. The
address is remembered.

---

## How worlds behave

- **Codes** are four letters, no I or O, so they cannot be misread as 1 or 0.
- **A world lives while somebody is in it**, plus ten minutes of grace — so a reload, a
  flat battery or the iPad wandering out of Wi-Fi range does not delete it. Reconnecting
  is automatic and puts you back where you were.
- **If the host leaves**, the world keeps going for whoever is still building.
- **If the server restarts**, a host's world is re-opened automatically from their own
  device with a fresh code (the server keeps nothing on disk).
- Up to **8 players** per world, 40 worlds per server.

## Finding each other

Names float above heads and are drawn through hills, so a friend across the valley is
still visible. Down the left edge of the screen each friend gets a chip with an arrow
pointing the way and how far away they are — **tap the chip to walk straight to them**
(a five-second cooldown stops it being a toy in itself). That is the bit a five-year-old
uses most.

## Words are still the point

Saying a word right sets off fireworks for *everyone* in the world, with a
"Brave Badger said *dinosaur*!" banner. Stars and awards are still counted per device,
so nobody can win or lose someone else's progress.

---

## If something goes wrong

| What you see | What it means |
| --- | --- |
| "Could not reach that server. Is it running?" | The computer's server is not started, or the address is wrong. Re-check the line `npm run play` printed. |
| "This page is on https…" | The game is on an HTTPS host and the server is a plain LAN address. Open the game from the server's own address, or deploy the server. |
| "Port 8787 is already busy" | A server is already running. Close it, or `PORT=8788 npm run server`. |
| The iPad cannot open the address | Both devices must be on the same Wi-Fi, and macOS may ask to allow incoming connections for `node` the first time — say yes. |
| "That world closed" | The world's grace period ran out. Open a new one; nothing else is lost. |
