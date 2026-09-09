// Play the built game like a first-time child: boot, start, mine, read names.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";

if (!findChrome()) {
  console.log("play: skipped (no Chrome)\n");
  process.exit(0);
}

const t = suite("play");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const APP = `http://127.0.0.1:${PORT}/`;

try {
  const tab = await newTab(chrome, APP);
  await sleep(600);
  await tab.evaluate(`localStorage.clear(); true`);
  await tab.reload(3000);

  const title = await tab.text();
  t.ok("title names the game", title.includes("WORDCRAFT") || title.includes("Wordcraft") || title.includes("Start Adventure"));
  t.ok("how-to-play is on the title", title.includes("How to Play"));

  await tab.click("How to Play");
  await sleep(400);
  const help = await tab.text();
  t.ok("help teaches collecting words from blocks", help.includes("Collect words") && help.toLowerCase().includes("flower"));
  await tab.clickLabel("Close");
  await sleep(300);

  await tab.click("Start Adventure");
  await sleep(2800);
  const play = await tab.text();
  t.ok("the world starts on day 1", play.includes("Day 1"));
  t.ok("the daily quest banner is up", play.includes("Word Adventure"));
  t.ok("a block is already in hand", /Grass|Dirt|Stone|Wood/.test(play));
  t.ok("no console errors after starting", tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));

  // Desktop path needs pointer lock to mine. Touch path does not — tap Break.
  // If this Chrome session is mouse-only, the pickaxe button is hidden; try both.
  const broke = await tab.clickLabel("Break");
  if (broke) {
    await sleep(400);
    const after = await tab.text();
    t.ok(
      "a mine tap either collects a word or says get closer",
      /nothing there|grass|dirt|stone|wood|sand|leaf|flower|rock/i.test(after)
    );
  } else {
    // Keyboard/mouse: click the canvas so pointer-lock is requested, then send a click.
    await tab.evaluate(`document.querySelector('canvas')?.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true,clientX:640,clientY:400}))`);
    await sleep(400);
    t.ok("canvas accepted a mine click without throwing", tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));
  }

  await tab.clickLabel("Pause");
  await sleep(500);
  const paused = await tab.text();
  t.ok("pause still works", paused.includes("Keep Playing") || paused.includes("Game Paused"));

  await tab.close();
} catch (err) {
  t.ok(`play finished without blowing up: ${err.message}`, false);
}

await t.finish(() => {
  stopServer(server);
  chrome.close();
});
