// The real game in real tabs: solo play, then a parent and a kid together.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";
import { openFriends } from "./gamelib.mjs";

if (!findChrome()) {
  console.log("browser: skipped (no Chrome found — set CHROME=/path/to/chrome)\n");
  process.exit(0);
}

const t = suite("browser");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const APP = `http://127.0.0.1:${PORT}/`;
const cleanup = () => {
  stopServer(server);
  chrome.close();
};

const FORGET = `localStorage.clear(); true`;
const NAME = (n, c) => `localStorage.setItem('wc_net_name',${JSON.stringify(n)}); localStorage.setItem('wc_net_color',${JSON.stringify(c)}); true`;

try {
  // ---------------------------------------------------------- solo play ----
  const solo = await newTab(chrome, APP);
  await sleep(500);
  await solo.evaluate(FORGET);
  await solo.reload(3000);

  t.ok("the game boots with no errors", solo.errors.length === 0, solo.errors.slice(0, 2).join(" | "));
  t.ok("a first-time player reaches the title screen", (await solo.text()).includes("Start Adventure"));
  t.ok("nothing touches the network before you ask for friends", solo.sockets.length === 0, solo.sockets.join(","));

  await solo.click("Start Adventure");
  await sleep(2500);
  const soloPlay = await solo.text();
  t.ok("solo play starts", soloPlay.includes("Day 1"));
  t.ok("a new friend already wants a flower", /Your friend wants:\s*flower/.test(soloPlay), soloPlay.split("\n").slice(0, 10).join(" / "));
  t.ok("walking near a word does not freeze the world on a card", !soloPlay.includes("New Word Discovered"));
  t.ok("no friends panel in a world of your own", !(await solo.text()).includes("waiting for a friend"));
  t.ok("still no network while playing alone", solo.sockets.length === 0, solo.sockets.join(","));

  await solo.clickLabel("Pause");
  await sleep(900);
  const savedSolo = await solo.evaluate(`localStorage.getItem('wc_world_v2')`);
  t.ok("the solo world is saved on the device", !!savedSolo && savedSolo.length > 20);

  await solo.click("Save & Menu");
  await sleep(1000);
  await solo.click("Play with a Friend");
  await sleep(500);
  t.ok("Play with a Friend asks for a grown-up first", /Grown-ups only/i.test(await solo.text()));
  t.ok("the lobby does not connect before the PIN", solo.sockets.length === 0, solo.sockets.join(","));
  await solo.click("Back");
  await sleep(400);
  await openFriends(solo);
  await solo.waitForText("Connected!", "the lobby to connect", 15000);
  t.ok("the lobby connects on its own, with nothing typed", true);
  t.ok("it opens exactly one connection", solo.sockets.length === 1, solo.sockets.join(","));
  await solo.clickLabel("Close");
  await sleep(600);
  t.ok("closing the lobby goes back to the title", (await solo.text()).includes("Continue World"));
  t.ok("the solo save is untouched by all that", (await solo.evaluate(`localStorage.getItem('wc_world_v2')`)) === savedSolo);
  await solo.close();

  // --------------------------------------------------- a parent's world ----
  const dad = await newTab(chrome, APP);
  await sleep(400);
  await dad.evaluate(FORGET);
  await dad.evaluate(NAME("Sunny Otter", "#ffd83d"));
  await dad.reload(3000);
  await openFriends(dad);
  await dad.waitForText("YOU ARE", "the lobby");
  t.ok("the lobby shows the name this device made up", (await dad.text()).includes("Sunny Otter"));
  await dad.waitForText("Connected!", "a connection", 15000);
  await dad.click("Open My World");
  await dad.waitForText("waiting for a friend", "the world to open");
  const code = (await dad.text()).match(/World ([A-Z]{4})/)?.[1] ?? "";
  t.ok("opening a world gives a four-letter code", /^[A-Z]{4}$/.test(code), code);
  t.ok("hosting drops you straight into the game", (await dad.text()).includes("Day "));

  // ------------------------------------------------------- the kid joins ----
  const kid = await newTab(chrome, APP);
  await sleep(400);
  await kid.evaluate(FORGET);
  await kid.evaluate(NAME("Brave Badger", "#6ee7ff"));
  await kid.reload(3000);

  // the kid has a world of their own before visiting
  await kid.click("Start Adventure");
  await sleep(2500);
  await kid.clickLabel("Pause");
  await sleep(900);
  const kidSave = await kid.evaluate(`localStorage.getItem('wc_world_v2')`);
  t.ok("the kid has a world of their own first", !!kidSave && kidSave.length > 20);
  await kid.click("Save & Menu");
  await sleep(1000);

  await openFriends(kid);
  await kid.waitForText("Connected!", "the kid to connect", 15000);
  await kid.waitForText(code, "the parent's world in the list");
  t.ok("the parent's world is listed for the kid to tap", true, code);
  t.ok("the world card carries the parent's name", (await kid.text()).includes("Sunny Otter"));

  await kid.click(code);
  await kid.waitForText("Day ", "the kid to land in the world");
  await sleep(2500);
  t.ok("one tap and the kid is in the parent's world", (await kid.text()).includes("Sunny Otter"), (await kid.text()).split("\n").slice(0, 2).join(" / "));
  t.ok("the parent is told a friend arrived", (await dad.text()).includes("Brave Badger"));

  // ------------------------------------- what a third player does is seen ----
  const ghost = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  await new Promise((res, rej) => { ghost.onopen = res; ghost.onerror = rej; });
  ghost.send(JSON.stringify({ t: "hello", name: "Cheerful Yak", color: "#7dff8a" }));
  ghost.send(JSON.stringify({ t: "join", code }));
  await sleep(700);
  ghost.send(JSON.stringify({ t: "cheer", w: "dinosaur", x: 8, y: 30, z: 8 }));
  ghost.send(JSON.stringify({ t: "chest", x: 8, y: 30, z: 9 }));
  await sleep(1400);
  const dadText = await dad.text();
  t.ok("a friend saying a word sets off a celebration", dadText.includes("Cheerful Yak") && dadText.includes("dinosaur"));
  t.ok("a friend opening a chest is announced", dadText.includes("word chest"));
  ghost.close();

  // ------------------------------------------- the kid's own world is safe ---
  t.ok("a guest's own save is never written while visiting", (await kid.evaluate(`localStorage.getItem('wc_world_v2')`)) === kidSave);
  await kid.clickLabel("Pause");
  await sleep(800);
  t.ok("the pause menu shows the shared world", (await kid.text()).includes(`World ${code}`));
  await kid.click("Leave");
  await sleep(2000);
  const afterSave = await kid.evaluate(`localStorage.getItem('wc_world_v2')`);
  t.ok("the guest's own world comes back byte for byte", afterSave === kidSave, `${(afterSave ?? "").length} vs ${kidSave.length}`);
  await sleep(1500);
  t.ok("the parent is told the friend left", (await dad.text()).includes("left"));
  t.ok("no errors on either device throughout", dad.errors.length === 0 && kid.errors.length === 0, [...dad.errors, ...kid.errors].slice(0, 2).join(" | "));

  await dad.close();
  await kid.close();
} catch (err) {
  t.ok(`the run finished without blowing up: ${err.message}`, false);
}

await t.finish(cleanup);
