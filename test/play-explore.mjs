// Play the built game like a first-time explorer: title, start, HUD, craft, words.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";

if (!findChrome()) {
  console.log("play-explore: skipped (no Chrome)\n");
  process.exit(0);
}

const t = suite("play-explore");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const APP = `http://127.0.0.1:${PORT}/`;
const cleanup = () => {
  stopServer(server);
  chrome.close();
};

try {
  const tab = await newTab(chrome, APP);
  await sleep(400);
  await tab.evaluate("localStorage.clear(); true");
  await tab.reload(2800);

  const title = await tab.text();
  t.ok("title names the game", title.includes("WORDCRAFT") || title.includes("Wordcraft") || title.includes("Start Adventure"));
  t.ok("start adventure is offered", title.includes("Start Adventure"));
  t.ok("no console exceptions on the title", tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));

  await tab.click("Start Adventure");
  await sleep(2800);
  const play = await tab.text();
  t.ok("the world starts on day 1", play.includes("Day 1"));
  t.ok("the word adventure banner is up", play.includes("Word Adventure"));
  t.ok("hotbar blocks have names", /Grass|Dirt|Stone|Wood/.test(play));
  t.ok("gameplay did not throw", tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));

  await tab.clickLabel("Crafting");
  await sleep(600);
  const craft = await tab.text();
  t.ok("camp lamp is in the craft book", craft.includes("Camp Lamp"));
  t.ok("ladder is still craftable", craft.includes("Ladder"));
  await tab.clickLabel("Close");
  await sleep(400);

  await tab.clickLabel("Daily words");
  await sleep(700);
  const words = await tab.text();
  t.ok("the daily quest panel opens", words.includes("Daily Word Quest") || words.includes("New word") || words.includes("Listen"));
  // Close if the X is there
  await tab.clickLabel("Back to game");
  await sleep(400);

  await tab.clickLabel("Pause");
  await sleep(500);
  await tab.click("How to Play");
  await sleep(500);
  const help = await tab.text();
  t.ok("help teaches look-at words", help.includes("English name") || help.includes("Look at a tree"));

  await tab.close();
  await t.finish(cleanup);
} catch (err) {
  t.ok("the run finished without blowing up", false, String(err?.message ?? err));
  await t.finish(cleanup);
}
