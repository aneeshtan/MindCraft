// Shared bits for the gameplay suites: fresh installs, HUD probes, and the
// fiddly business of driving a word card to completion in a real browser.
import { sleep } from "./harness.mjs";

/** A whole saved profile, so a suite can start play in whatever state it needs. */
export function statsWith(settings = {}, extra = {}) {
  return JSON.stringify({
    learned: [], spoken: 0, sentences: 0, chests: 0, days: [], profile: {},
    unlocked: [], claimed: [], playSec: {}, minigames: 0, wool: 0, horseTamed: false,
    settings: {
      friendly: true, zombies: true, dayLen: 20, tolerance: 0,
      playLimit: 0, difficulty: 0, quality: 1, ...settings,
    },
    ...extra,
  });
}

export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Hearts are the only paths painted #e8342c (full) / rgba(0,0,0,0.45) (empty). */
export const HEARTS = `(() => {
  const full=[...document.querySelectorAll('path[fill="#e8342c"]')].length;
  const empty=[...document.querySelectorAll('path[fill="rgba(0,0,0,0.45)"]')].length;
  return (full+empty) >= 10 ? full : -1;
})()`;

export const CLOCK = `(document.body.innerText.match(/\\d\\d:\\d\\d/)||[""])[0]`;
export const COUNTER = `(document.body.innerText.match(/Word Adventure (\\d\\/\\d)/)||[,'?'])[1]`;

/** Today's word buttons, which are the ones that lead with an emoji. */
export const WORD_LIST = `JSON.stringify([...document.querySelectorAll('button')]
  .map(b=>(b.textContent||'').trim()).filter(s=>/^\\p{Extended_Pictographic}/u.test(s)))`;

/** Wipe the device and start over with the given profile. */
export async function freshTab(newTab, chrome, url, stats = null) {
  const tab = await newTab(chrome, url);
  await sleep(600);
  await tab.evaluate(
    `localStorage.clear();` +
    (stats ? ` localStorage.setItem('wc_words_v3', ${JSON.stringify(stats)});` : ``) +
    ` true`
  );
  await tab.reload(3500);
  return tab;
}

// Spell the open word card out with its letter buttons, in order.
const SPELL = `(async () => {
  const card=[...document.querySelectorAll('.wc-panel')]
    .filter(e=>/tap the letters/i.test(e.innerText||''))
    .sort((a,b)=>a.innerText.length-b.innerText.length)[0];
  if(!card) return 'no card';
  // the word is rendered lowercase and uppercased by CSS
  const word=[...card.querySelectorAll('span')].map(e=>(e.textContent||'').trim())
    .find(s=>/^[a-zA-Z]{2,12}$/.test(s));
  if(!word) return 'no word';
  for (const ch of word.toUpperCase().split('')) {
    const b=[...card.querySelectorAll('button')].find(e=>(e.textContent||'').trim()===ch && !e.disabled);
    if(!b) return 'missing '+ch;
    b.click();
    await new Promise(r=>setTimeout(r,240));
  }
  return word;
})()`;

/**
 * Take the nth word of the day all the way through: pick the right picture,
 * try the microphone, then spell it out. Headless Chrome exposes the speech
 * API but has no microphone, so this is also the real "mic unavailable" path.
 */
export async function completeWord(tab, nth = 0) {
  await tab.evaluate(
    "(() => { const bs=[...document.querySelectorAll('button')]" +
    ".filter(e=>/^\\p{Extended_Pictographic}/u.test((e.textContent||'').trim()));" +
    " const b=bs[" + nth + "]; if(b) b.click(); return !!b; })()"
  );
  await sleep(1500);
  for (let i = 0; i < 3; i++) {
    await tab.evaluate(`(() => { const bs=[...document.querySelectorAll('button')].filter(e=>e.getAttribute('aria-label')==='Picture option'); if(bs[${i}]) bs[${i}].click(); return true; })()`);
    await sleep(900);
    if (!(await tab.text()).includes("Which picture is it")) break;
  }
  await tab.clickLabel("Say the word");
  await sleep(8500); // let the mic attempt time out into the letter route
  const w = await tab.evaluate(SPELL);
  await sleep(2500);
  return w;
}

/** The PIN/answer pad, scoped so the hotbar's own 1-9 buttons are not hit. */
const padKey = (ch) => `(() => {
  const p=[...document.querySelectorAll('.wc-panel')]
    .filter(e=>/Grown-ups only|Set a Parent PIN|Confirm Parent PIN|Grown-ups Only/.test(e.innerText||''))
    .sort((a,b)=>a.innerText.length-b.innerText.length)[0];
  if(!p) return 'no panel';
  const b=[...p.querySelectorAll('button')].find(e=>(e.textContent||'').trim()===${JSON.stringify(ch)});
  if(!b) return 'no key'; b.click(); return 'ok';
})()`;

/**
 * Play with a Friend sits behind the parent PIN. Seed a known PIN, open the
 * gate, and enter it so the lobby can connect.
 */
export async function openFriends(tab) {
  await tab.evaluate(`localStorage.setItem('wc_parent_pin','1379'); true`);
  await tab.click("Play with a Friend");
  await tab.waitForText("Grown-ups Only", "the parent gate", 8000);
  await typePad(tab, "1379");
}

/** One digit at a time — four taps in one tick would batch into a single digit. */
export async function typePad(tab, digits) {
  const out = [];
  for (const ch of digits) {
    out.push(await tab.evaluate(padKey(ch)));
    await sleep(220);
  }
  await sleep(400);
  return out.join(",");
}
