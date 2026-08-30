// Saying the words: the card itself, the no-microphone fallback, and whether a
// day's quest can actually be finished.
import { suite, sleep, freePort, startServer, stopServer } from "./harness.mjs";
import { launchChrome, newTab, findChrome } from "./cdp.mjs";
import { freshTab, completeWord, COUNTER, WORD_LIST, todayKey } from "./gamelib.mjs";

if (!findChrome()) {
  console.log("words: skipped (no Chrome found — set CHROME=/path/to/chrome)\n");
  process.exit(0);
}

const t = suite("words");
const PORT = await freePort();
const server = await startServer(PORT);
const chrome = await launchChrome();
const cleanup = () => { stopServer(server); chrome.close(); };
const CARD = `(() => {
  const p=[...document.querySelectorAll('div')].filter(e=>/Which picture is it|tap the letters|Your turn|Great job|Listening/.test(e.innerText||''));
  return p.length ? p.sort((a,b)=>a.innerText.length-b.innerText.length)[0].innerText : '';
})()`;

try {
  const tab = await freshTab(newTab, chrome, `http://127.0.0.1:${PORT}/`);
  await tab.click("Start Adventure");
  await sleep(2500);
  await tab.clickLabel("Daily words");
  await sleep(1400);

  const start = JSON.parse(await tab.evaluate(WORD_LIST));
  t.ok("the day offers 5 words, each with a picture", start.length === 5, start.join(" "));
  t.ok("none are done yet", (await tab.evaluate(COUNTER)) === "0/5");
  t.ok("the bonus sentence starts locked", /unlock the bonus sentence/i.test(await tab.text()));

  // ---------------------------------------------- one card, step by step ----
  await tab.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>/^\\p{Extended_Pictographic}/u.test((e.textContent||'').trim())); if(b) b.click(); return !!b; })()`);
  await sleep(1600);
  t.ok("a word card opens with the picture warm-up", (await tab.evaluate(CARD)).includes("Which picture is it"));
  t.ok("the warm-up offers three pictures",
       (await tab.evaluate(`[...document.querySelectorAll('button')].filter(e=>e.getAttribute('aria-label')==='Picture option').length`)) === 3);

  let card = "";
  for (let i = 0; i < 3; i++) {
    await tab.evaluate(`(() => { const bs=[...document.querySelectorAll('button')].filter(e=>e.getAttribute('aria-label')==='Picture option'); if(bs[${i}]) bs[${i}].click(); return true; })()`);
    await sleep(1000);
    card = await tab.evaluate(CARD);
    if (!card.includes("Which picture is it")) break;
  }
  t.ok("the right picture advances to the word", !card.includes("Which picture is it"));
  t.ok("the word screen offers Listen and Sound it out", /Listen/.test(card) && /Sound it out/.test(card));
  t.ok("a mic button is offered where speech is supported",
       (await tab.evaluate(`!!document.querySelector('button[aria-label="Say the word"]')`)) === true);

  // Headless Chrome has the speech API but no microphone: the real failure path.
  await tab.clickLabel("Say the word");
  await sleep(9000);
  card = await tab.evaluate(CARD);
  t.ok("a failed mic attempt never leaves the card stuck on 'Listening…'", !/Listening…/.test(card),
       card.replace(/\n/g, " / ").slice(0, 100));
  t.ok("a failed mic attempt always leaves a way through",
       /tap the letters/i.test(card) || /Grown-up here/i.test(card));
  await tab.clickLabel("Close");
  await sleep(800);

  // ------------------------------------------------- the whole day's set ----
  // "door" shows two identical O tiles; completeWord always taps the first
  // matching one, which is exactly what a child does and what used to reset it.
  t.ok("the day's set includes a word with a repeated letter",
       start.some((s) => { const l = s.replace(/[^a-z]/g, ""); return new Set(l).size !== l.length; }),
       start.join(" "));

  const done = [];
  for (let n = 0; n < 5; n++) {
    done.push(await completeWord(tab, n));
    const c = await tab.evaluate(COUNTER);
    t.ok(`word ${n + 1} of 5 counts`, c === `${n + 1}/5`, `"${done[n]}" -> ${c}`);
    if (n === 0) {
      const list = JSON.parse(await tab.evaluate(WORD_LIST));
      t.ok("a finished word stays on today's list", list.some((s) => s.includes(done[0])), list.join(" "));
      t.ok("today's list is not silently reshuffled", JSON.stringify(list) === JSON.stringify(start),
           `${start.join(" ")}  =>  ${list.join(" ")}`);
    }
  }

  await sleep(2000);
  t.ok("finishing all 5 unlocks the bonus sentence", !/unlock the bonus sentence/i.test(await tab.text()));

  const rec = JSON.parse(await tab.evaluate(`localStorage.getItem('wc_day_' + ${JSON.stringify(todayKey())})`));
  t.ok("the day's roster is pinned to disk", Array.isArray(rec.roster) && rec.roster.length === 5,
       (rec.roster || []).map((r) => r.w).join(" "));
  t.ok("every word is flagged done", Object.values(rec.flags).filter(Boolean).length === 5, JSON.stringify(rec.flags));
  const learned = await tab.evaluate(`(JSON.parse(localStorage.getItem('wc_words_v3')||'{}').learned||[]).join(',')`);
  t.ok("all 5 are recorded as learned", learned.split(",").filter(Boolean).length === 5, learned);

  t.ok("no runtime errors through the whole quest", tab.errors.length === 0, tab.errors.slice(0, 3).join(" | "));
  await tab.close();
} catch (e) {
  t.ok("words run completed", false, e.message);
}
await t.finish(cleanup);
