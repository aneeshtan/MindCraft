// The parental gates. A child must not get past the daily limit; a grown-up
// who can do the sum must.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";
import { statsWith, freshTab, typePad, todayKey } from "./gamelib.mjs";

if (!findChrome()) {
  console.log("parents: skipped (no Chrome found — set CHROME=/path/to/chrome)\n");
  process.exit(0);
}

const t = suite("parents");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const cleanup = () => { stopServer(server); chrome.close(); };

// A fresh install that has already used up today's 30 minutes and has no PIN —
// the state of any parent who never opened the dashboard.
const USED_UP = statsWith({ playLimit: 30 }, { playSec: { [todayKey()]: 4000 } });

const PANEL = `(() => {
  const p=[...document.querySelectorAll('.wc-panel')]
    .filter(e=>/grown-ups only|Set a Parent PIN|Confirm Parent PIN|All played out/i.test(e.innerText||''));
  return p.length ? p.sort((a,b)=>a.innerText.length-b.innerText.length)[0].innerText : '';
})()`;
const OK = `(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.textContent||'').trim()==='OK'); if(!b) return 'no OK'; b.click(); return 'ok'; })()`;
const PIN = `localStorage.getItem('wc_parent_pin')`;

try {
  const tab = await freshTab(newTab, chrome, `http://127.0.0.1:${PORT}/`, USED_UP);
  t.ok("no Parent PIN exists on a fresh install", (await tab.evaluate(PIN)) === null);

  await tab.click("Start Adventure");
  await tab.waitForText("All played out for today", "the daily limit to fire", 30000);
  t.ok("the daily play limit fires", true);

  const gate = await tab.evaluate(PANEL);
  t.ok("the gate asks a grown-up question rather than for a brand-new PIN",
       /Grown-ups only/.test(gate) && !/Choose 4 digits/.test(gate),
       (gate.split("\n").find((l) => /what is/i.test(l)) || "").slice(0, 60));

  // A child mashes some digits and taps OK.
  await typePad(tab, "12");
  await tab.evaluate(OK);
  await sleep(900);
  t.ok("a wrong answer does not let play continue", (await tab.text()).includes("All played out"));
  t.ok("a wrong answer sets no PIN", (await tab.evaluate(PIN)) === null);
  t.ok("the child is pointed at a grown-up", /ask a grown-up/i.test(await tab.evaluate(PANEL)));

  // A grown-up reads the sum and answers it.
  const sum = (await tab.evaluate(PANEL)).match(/what is (\d+)\s*×\s*(\d+)/i);
  t.ok("the challenge is a readable multiplication", !!sum, sum ? `${sum[1]} × ${sum[2]}` : "not found");
  await typePad(tab, String(Number(sum[1]) * Number(sum[2])));
  await tab.evaluate(OK);
  await sleep(900);
  t.ok("the right answer opens PIN setup", /Set a Parent PIN/.test(await tab.evaluate(PANEL)));

  await typePad(tab, "1379");
  await typePad(tab, "1379");
  await sleep(1200);
  t.ok("the grown-up's PIN is stored", (await tab.evaluate(PIN)) === "1379");
  t.ok("and play continues", !(await tab.text()).includes("All played out"));

  // With a PIN set, the dashboard asks for it rather than offering to make one.
  await tab.clickLabel("Pause");
  await sleep(700);
  await tab.click("Save & Menu");
  await sleep(1200);
  await tab.click("Parents");
  await sleep(900);
  const dash = await tab.evaluate(PANEL);
  t.ok("the dashboard now asks for the existing PIN",
       /Grown-ups Only/i.test(dash) && !/Set a Parent PIN/.test(dash), dash.split("\n")[0] || "");

  await typePad(tab, "1379");
  await sleep(1200);
  t.ok("the right PIN opens the dashboard", /Parent Dashboard/i.test(await tab.text()));

  t.ok("no runtime errors", tab.errors.length === 0, tab.errors.slice(0, 2).join(" | "));
  await tab.close();
} catch (e) {
  t.ok("parents run completed", false, e.message);
}
await t.finish(cleanup);
