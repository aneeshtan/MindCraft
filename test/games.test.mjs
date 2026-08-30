// The side activities: crafting, the three minigames, pause/resume, save & menu.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";
import { freshTab } from "./gamelib.mjs";

if (!findChrome()) {
  console.log("games: skipped (no Chrome found — set CHROME=/path/to/chrome)\n");
  process.exit(0);
}

const t = suite("games");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const cleanup = () => { stopServer(server); chrome.close(); };

try {
  const tab = await freshTab(newTab, chrome, `http://127.0.0.1:${PORT}/`);
  await tab.click("Start Adventure");
  await sleep(2500);

  // crafting
  await tab.clickLabel("Crafting");
  await sleep(1000);
  const craft = await tab.text();
  t.ok("the crafting panel opens", /craft/i.test(craft), craft.split("\n").find((l) => /craft/i.test(l)) || "");
  await tab.clickLabel("Close");
  await sleep(700);

  // minigames
  await tab.clickLabel("Pause");
  await sleep(800);
  const paused = await tab.text();
  t.ok("the pause menu opens", /Paused|Resume/i.test(paused), paused.split("\n").slice(0, 2).join(" / "));

  const opened = await tab.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>/Games|Play & Learn|Play &amp; Learn/i.test(e.textContent||'')); if(b){b.click(); return (b.textContent||'').trim();} return null; })()`);
  await sleep(900);
  t.ok("the minigame picker opens from the pause menu", /Pick a game/i.test(await tab.text()), `via "${opened}"`);

  for (const [label, name] of [["Counting Meadow", "Counting Meadow"], ["Color Sort", "Color Sort"], ["Addition Adventure", "Addition Adventure"]]) {
    await tab.click(label);
    await sleep(1600);
    const g = await tab.text();
    t.ok(`${name} opens and draws a round`, g.length > 40 && !/Pick a game/i.test(g), g.split("\n").filter(Boolean).slice(0, 3).join(" / "));

    // tap through a few answers, right or wrong, and make sure it keeps moving
    for (let i = 0; i < 6; i++) {
      await tab.evaluate(`(() => {
        const bs=[...document.querySelectorAll('button')].filter(e=>!e.disabled && !e.getAttribute('aria-label'));
        if(bs.length) bs[Math.floor(Math.random()*bs.length)].click(); return true; })()`);
      await sleep(700);
    }
    t.ok(`${name} survives a burst of tapping`, tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));

    // back out
    await tab.clickLabel("Close");
    await sleep(900);
    if (!/Pick a game/i.test(await tab.text())) {
      await tab.clickLabel("Pause");
      await sleep(600);
      await tab.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>/Games|Play & Learn/i.test(e.textContent||'')); if(b) b.click(); return true; })()`);
      await sleep(800);
    }
  }

  await tab.clickLabel("Close");
  await sleep(800);
  await tab.clickLabel("Pause");
  await sleep(700);
  await tab.click("Save & Menu");
  await sleep(1200);
  const menu = await tab.text();
  t.ok("Save & Menu returns to the title with a save", /Continue World/.test(menu), menu.split("\n").slice(0, 2).join(" / "));
  t.ok("the world was written to storage",
       ((await tab.evaluate(`localStorage.getItem('wc_world_v2')`)) || "").length > 20);

  t.ok("no runtime errors across the whole sweep", tab.errors.length === 0, tab.errors.slice(0, 3).join(" | "));
  await tab.close();
} catch (e) {
  t.ok("games run completed", false, e.message);
}
await t.finish(cleanup);
