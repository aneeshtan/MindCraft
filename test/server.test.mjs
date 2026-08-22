// The multiplayer server's protocol: two players, one world.
import { suite, freePort, startServer, stopServer, player, sleep } from "./harness.mjs";

const t = suite("server");
const PORT = await freePort();
const proc = await startServer(PORT);

const A = player(PORT, "A");
const B = player(PORT, "B");
await A.open();
await B.open();
A.send({ t: "hello", name: "Sunny Otter", color: "#ffd83d" });
B.send({ t: "hello", name: "Brave Badger", color: "#6ee7ff" });
await A.wait("me");
await B.wait("me");

// --- opening a world ---------------------------------------------------------
A.send({ t: "host", seed: 42, day: 3, dayFrac: 0.25, edits: [[1, 2, 3, 5], [9, 9, 9, 7]], opened: ["4,5,6"] });
const aJoin = await A.wait("joined");
t.ok("a world gets a four-letter code", /^[A-Z]{4}$/.test(aJoin.code), aJoin.code);
t.ok("the code has no I or O to misread", !/[IO]/.test(aJoin.code), aJoin.code);
t.ok("the person who opened it is the host", aJoin.host === true);

// --- the lobby ---------------------------------------------------------------
B.send({ t: "rooms" });
const list = await B.wait("rooms");
const card = list.rooms.find((r) => r.code === aJoin.code);
t.ok("the world shows up in the lobby", !!card);
t.ok("the lobby names the world after its host", card?.name === "Sunny Otter", card?.name);

// --- joining -----------------------------------------------------------------
B.send({ t: "join", code: aJoin.code });
const bJoin = await B.wait("joined");
t.ok("a guest gets the same seed", bJoin.seed === 42);
t.ok("a guest gets every block already built", JSON.stringify(bJoin.edits.sort()) === JSON.stringify([[1, 2, 3, 5], [9, 9, 9, 7]].sort()));
t.ok("a guest gets the chests already opened", bJoin.opened.includes("4,5,6"));
t.ok("a guest arrives on the host's day", bJoin.day === 3 && bJoin.dayFrac === 0.25);
t.ok("a guest sees who is already there", bJoin.players.some((p) => p.name === "Sunny Otter"));
t.ok("a guest is not the host", bJoin.host === false);
const aAdd = await A.wait("add");
t.ok("the host is told who arrived", aAdd.p.name === "Brave Badger");

// --- playing together --------------------------------------------------------
B.send({ t: "block", x: 5, y: 6, z: 7, id: 12 });
const aBlock = await A.wait("block");
t.ok("a block a friend places arrives", aBlock.x === 5 && aBlock.y === 6 && aBlock.z === 7 && aBlock.id === 12);

B.send({ t: "pose", x: 11.5, y: 30, z: -4.25, yaw: 1.2, mv: 1 });
const poses = await A.wait((m) => m.t === "poses" && m.p.length > 0);
t.ok("positions arrive as one batch", poses.p[0][1] === 11.5 && poses.p[0][5] === 1, JSON.stringify(poses.p[0]));
t.ok("your own position is not sent back to you", poses.p.length === 1);

B.send({ t: "chest", x: 2, y: 3, z: 4 });
const aChest = await A.wait("chest");
t.ok("opening a chest tells everyone who did it", aChest.x === 2 && aChest.name === "Brave Badger");

B.send({ t: "cheer", w: "elephant", x: 1, y: 2, z: 3 });
const aCheer = await A.wait("cheer");
t.ok("a spoken word reaches friends", aCheer.w === "elephant" && aCheer.name === "Brave Badger");

// --- one clock, driven by the host ------------------------------------------
A.send({ t: "time", day: 4, dayFrac: 0.5 });
const bTime = await B.wait("time");
t.ok("the host's clock reaches the guest", bTime.day === 4 && bTime.dayFrac === 0.5);
B.send({ t: "time", day: 99, dayFrac: 0.9 });
let leaked = false;
try {
  await A.wait("time", 400);
  leaked = true;
} catch { /* expected */ }
t.ok("a guest cannot move everyone's clock", !leaked);

// --- nothing from the wire is trusted ---------------------------------------
const C = player(PORT, "C");
await C.open();
C.send({ t: "hello", name: "<script>alert(1)</script> Bobby", color: "not-a-color" });
const cMe = await C.wait("me");
t.ok("names are scrubbed of anything but letters", cMe.name === "scriptalert1script Bobby", cMe.name);
t.ok("a bogus colour falls back to a real one", cMe.color === "#6ee7ff", cMe.color);

C.send({ t: "join", code: "ZZZZ" });
const nope = await C.wait("nope");
t.ok("a code for no world says so kindly", /No world called ZZZZ/.test(nope.why), nope.why);

// --- coming and going --------------------------------------------------------
B.send({ t: "leave" });
const gone = await A.wait("gone");
t.ok("the host is told when a friend leaves", gone.name === "Brave Badger");

A.close();
await sleep(300);
C.send({ t: "rooms" });
const list2 = await C.wait((m) => m.t === "rooms");
const waiting = list2.rooms.find((r) => r.code === aJoin.code);
t.ok("an empty world waits rather than vanishing", !!waiting && waiting.waiting === true);

// --- the server also serves the game ----------------------------------------
const page = await fetch(`http://127.0.0.1:${PORT}/`).then((r) => r.text());
t.ok("the address serves the game itself", /wordcraft/i.test(page));
const escaped = await fetch(`http://127.0.0.1:${PORT}/../../package.json`).then((r) => r.text());
t.ok("a request cannot climb out of dist/", !escaped.includes('"devDependencies"'));

C.close();
await t.finish(() => stopServer(proc));
