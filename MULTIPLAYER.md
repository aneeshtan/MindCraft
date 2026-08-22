# Playing Wordcraft together

Wordcraft is still an offline game — everything in `PUBLISH.md` is unchanged, and the
iPad plays on a plane exactly as before. Multiplayer is an extra door: tap
**Play with a Friend** and you and your kid end up in the same world, walking around
each other's houses.

There is **no sign-up and nothing to type but a four-letter world code**. Each device
invents a silly name for itself the first time it goes online — *Sunny Otter*,
*Brave Badger* — and that name floats above that player's head for everyone else.

---

## The website knows its own server

The build carries the address of the server it belongs to, so **nobody types an
address on the iPad**. It lives in `.env`:

```
VITE_WC_SERVER=wordcraft.ctrlaltl.com
```

That value is baked into the bundle by `npm run build`. To move the server, change
that line and rebuild.

When the lobby opens, the game tries addresses in this order and keeps the first one
that answers — remembering the winner for next time:

1. an address a grown-up typed into **Change server** on this device, if any;
2. whatever worked last time;
3. **the address the page itself came from** — so a laptop running `npm run play`
   works on your home Wi-Fi with no configuration at all;
4. `VITE_WC_SERVER` — the server above.

So the game connects whether you serve it from your own server, from Netlify or
GitHub Pages, or off a laptop on the sofa. Nothing opens a network connection until
somebody actually taps **Play with a Friend**.

---

## Deploying wordcraft.ctrlaltl.com

The included `Dockerfile` builds the game and serves it next to the multiplayer
server, so one deployment is both the website and the meeting point.

```
fly launch --dockerfile Dockerfile     # Fly.io
```

Render / Railway: point a new Web Service at this repo, choose "Docker". The server
listens on `$PORT`, which those hosts set for you.

Behind your own nginx / Caddy / Cloudflare, the only requirement is that the
**`/ws` path passes WebSocket upgrades through**:

```nginx
location /ws {
    proxy_pass         http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header   Upgrade $http_upgrade;
    proxy_set_header   Connection "upgrade";
    proxy_read_timeout 3600s;          # players idle in menus
}
```

Cloudflare passes WebSockets on by default. Nothing else about the deployment is
special — it is a normal Node process with no database and no disk state.

**Is it up?** `https://wordcraft.ctrlaltl.com/status` answers with the open worlds and
how many people are in them — handy for an uptime check, or for a grown-up wondering
whether the kid is already playing.

---

## Playing on your own Wi-Fi instead

Nothing to deploy — the same server runs on the laptop:

```
npm install      # once
npm run play     # builds the game, then serves it and multiplayer together
```

It prints the address to open on the iPad (`http://192.168.1.20:8787`). Because the
page and the server are then the same address, the lobby connects to the laptop
rather than to the internet server. Use `npm run server` if you have already built.

> One catch: if you open the game over **https** (from wordcraft.ctrlaltl.com) the
> browser will refuse to talk to a plain `http://` server on your home network — the
> lobby says so in words. Open the game from the laptop's address instead, or just use
> the internet server for everything.

---

## How to actually start a game

1. Both devices open the site (or the laptop's address).
2. Whoever hosts taps **Play with a Friend → Open My World** and reads out the four
   letters. That is the whole invitation.
3. Everyone else taps **Play with a Friend** and taps the world in the list —
   *"Sunny Otter's World — 1 playing"*. The code box is only there for when the list
   is being shy.

## What is shared, and what is not

| Shared with everyone in the world | Stays on the device, always |
| --- | --- |
| The land (same seed) and every block anyone builds or breaks | Today's words, stars, awards and mastery |
| Chests, and the treasure they hand out | Play-time limits and Parent Dashboard settings |
| The clock — one sunset for everybody | The microphone (still only used for the "say it" button) |
| A made-up name, a colour, and where you are standing | Your own single-player world, untouched |

A guest builds in your world and their own world is waiting exactly as they left it
when they leave — the game never writes to a guest's save while they are visiting.
Because you are the host, everything built lands in *your* save, so the treehouse you
made together is still there tomorrow.

There is no chat, no free-text field and no way to send a message to another player.
The only things that travel are blocks, positions and made-up names.

## How worlds behave

- **Codes** are four letters with no I or O, so they cannot be misread as 1 or 0.
- **A world lives while somebody is in it**, plus ten minutes of grace — a reload, a
  flat battery or the iPad wandering out of range does not delete it. Reconnecting is
  automatic and puts you back where you were.
- **If the host leaves**, the world keeps going for whoever is still building.
- **If the server restarts**, a host's world re-opens automatically from their own
  device with a fresh code. The server keeps nothing on disk.
- Up to **8 players** per world, 40 worlds per server.

## Finding each other

Names float above heads and are drawn through hills, so a friend across the valley is
still visible. Down the left edge each friend gets a chip with an arrow pointing the
way and how far off they are — **tap the chip to walk straight to them** (five-second
cooldown so it does not become a toy in itself). That is the bit a five-year-old uses
most.

Saying a word right sets off fireworks for *everyone*, with a "Brave Badger said
*dinosaur*!" banner. Stars and awards are still counted per device, so nobody can win
or lose someone else's progress.

---

## Checking it still works

```
npm test
```

Runs the protocol suite, the world-sharing round trip, the address rules, and two
suites that drive real headless Chrome tabs — a parent and a kid opening a world,
joining, building and leaving, plus Wi-Fi drops and a server restart. The browser
suites skip themselves if Chrome is not installed.

## If something goes wrong

| What you see | What it means |
| --- | --- |
| "Could not reach the Wordcraft server. Is it running?" | Every address failed. Check `wordcraft.ctrlaltl.com/status` answers, and that `/ws` upgrades pass through your proxy. |
| "This page is on https…" | The game is on https and the server is a plain LAN address. Open the game from the laptop's address, or use the internet server. |
| "Port 8787 is already busy" | A server is already running. Close it, or `PORT=8788 npm run server`. |
| The iPad cannot open the laptop address | Same Wi-Fi on both, and macOS may ask to allow incoming connections for `node` the first time — say yes. |
| "That world closed" | The world's grace period ran out. Open a new one; nothing is lost. |
| A grown-up typed the wrong address once | Lobby → **Change server** → **Use the usual server**. |
