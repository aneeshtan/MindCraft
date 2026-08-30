// A real night in a real tab: the clock turns, zombies come, they bite, you
// poof, and you come back able to run away.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";
import { statsWith, freshTab, HEARTS, CLOCK } from "./gamelib.mjs";

if (!findChrome()) {
  console.log("play: skipped (no Chrome found — set CHROME=/path/to/chrome)\n");
  process.exit(0);
}

const t = suite("play");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const cleanup = () => { stopServer(server); chrome.close(); };

// Danger mode on and 3-minute days, so a night arrives in ~85s of real play.
// Friendly Mode is on by default, and in that mode nothing can hurt you at all.
const DANGER = statsWith({ friendly: false, dayLen: 3 });

try {
  const tab = await freshTab(newTab, chrome, `http://127.0.0.1:${PORT}/`, DANGER);
  await tab.click("Start Adventure");
  await sleep(3000);
  t.ok("solo play starts", (await tab.text()).includes("Day 1"));
  t.ok("the HUD shows a full row of 10 hearts", (await tab.evaluate(HEARTS)) === 10);

  const c0 = await tab.evaluate(CLOCK);
  await sleep(12000);
  const c1 = await tab.evaluate(CLOCK);
  t.ok("the day/night clock advances", c0 !== c1, `${c0} -> ${c1}`);

  // Ride the first night out and see what the dark brings.
  let lowest = 10, died = false, sawNight = false, sawSunset = false;
  for (let i = 0; i < 150; i++) {
    await sleep(1000);
    const txt = await tab.text();
    if (txt.includes("sun is setting")) sawSunset = true;
    const hr = +((txt.match(/(\d\d):\d\d/) || [, "12"])[1]);
    if (hr >= 20 || hr <= 4) sawNight = true;
    if (txt.includes("Oh no, you poofed")) { died = true; break; }
    const h = await tab.evaluate(HEARTS);
    if (h >= 0 && h < lowest) lowest = h;
  }
  t.ok("night falls", sawNight);
  t.ok("the sunset warning reaches the player", sawSunset);
  t.ok("zombies find and damage the player at night", died || lowest < 10,
       `hearts 10 -> ${lowest}${died ? " (died)" : ""}`);

  // Death, then respawn — twice, because the bug this guards against only
  // showed up as being eaten again seconds after landing.
  for (let round = 1; round <= 2; round++) {
    if (!died) {
      for (let i = 0; i < 200 && !died; i++) {
        await sleep(1000);
        died = (await tab.text()).includes("Oh no, you poofed");
      }
    }
    if (!died) { t.ok(`death #${round} arrives`, false, "timed out waiting to die"); break; }

    t.ok(`death #${round} shows the gentle poof screen`, (await tab.text()).includes("every explorer respawns"));
    await tab.click("Respawn");

    const trace = [];
    let prev = 0;
    for (const ms of [150, 400, 800, 1500, 2500, 4000]) {
      await sleep(ms - prev);
      prev = ms;
      trace.push([ms, await tab.evaluate(HEARTS)]);
    }
    const shown = trace.map(([m, h]) => `${m}ms:${h}`).join(" ");
    t.ok(`death #${round}: respawn refills the hearts at once`, trace[0][1] === 10, shown);
    t.ok(`death #${round}: the grace period holds them through 4s`,
         trace.every(([, h]) => h === 10), shown);
    t.ok(`death #${round}: play resumes`, !(await tab.text()).includes("Oh no, you poofed"));
    died = false;
  }

  t.ok("no runtime errors through a full night of play", tab.errors.length === 0, tab.errors.slice(0, 3).join(" | "));
  await tab.close();
} catch (e) {
  t.ok("play run completed", false, e.message);
}
await t.finish(cleanup);
