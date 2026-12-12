// Renders the app icon, web icons and iOS splash from one SVG scene.
// Needs Playwright + Chromium:  node tools/app-art.mjs <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';
const font = fs.readFileSync(new URL('../public/fonts/titan-one-400-latin.woff2', import.meta.url)).toString('base64');

const defs = `
<defs>
  <style>@font-face{font-family:"Titan";src:url(data:font/woff2;base64,${font}) format("woff2");}</style>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8fd6ff"/><stop offset=".55" stop-color="#d9c6ff"/><stop offset="1" stop-color="#ffb8dc"/>
  </linearGradient>
  <radialGradient id="glow" cx=".5" cy=".42" r=".6">
    <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffc4e1"/><stop offset="1" stop-color="#ff8fc4"/>
  </linearGradient>
  <linearGradient id="frost" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#c9fbe2"/><stop offset="1" stop-color="#7fe6b8"/>
  </linearGradient>
  <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#fff1b8"/>
  </linearGradient>
  <linearGradient id="cloudP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffd3ea"/></linearGradient>
  <linearGradient id="cloudB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfe9ff"/></linearGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#8a4fb8" flood-opacity=".33"/></filter>
  <filter id="softS" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#8a4fb8" flood-opacity=".3"/></filter>
</defs>`;

const cloud = (x, y, s, fill, o = 1) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}" fill="url(#${fill})">
  <circle cx="0" cy="0" r="70"/><circle cx="80" cy="-34" r="90"/><circle cx="175" cy="-6" r="74"/><circle cx="250" cy="14" r="52"/><circle cx="-62" cy="22" r="48"/>
  <rect x="-70" y="6" width="330" height="62" rx="31"/></g>`;
const star = (x, y, r, c = '#fff') => `<path transform="translate(${x} ${y}) scale(${r})" fill="${c}" d="M0-1C.12-.3.3-.12 1 0 .3.12.12.3 0 1-.12.3-.3.12-1 0-.3-.12-.12-.3 0-1Z"/>`;

// the mascot: a marshmallow block with mint frosting, in a 1024 box
const mascot = `
<g filter="url(#soft)">
  <rect x="232" y="420" width="560" height="470" rx="120" fill="url(#body)"/>
  <rect x="232" y="420" width="560" height="470" rx="120" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="10"/>
  <path d="M226 520c0-78 54-128 132-128h308c78 0 132 50 132 128v36c0 30-22 52-50 52s-48-20-50-46c-4-20-18-30-36-30s-34 14-36 36v38c0 32-24 56-54 56s-54-24-54-56v-34c-2-24-18-40-40-40s-38 16-40 40v10c0 28-20 50-48 50s-50-22-50-50v-22c-2-18-14-28-30-28-18 0-30 12-32 30-4 24-22 40-46 40-28 0-46-22-46-50Z" fill="url(#frost)"/>
  <path d="M300 452c30-26 80-34 130-34" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="18" stroke-linecap="round"/>
</g>
<!-- face -->
<ellipse cx="408" cy="742" rx="34" ry="40" fill="#5a3e7a"/><ellipse cx="616" cy="742" rx="34" ry="40" fill="#5a3e7a"/>
<circle cx="420" cy="726" r="13" fill="#fff"/><circle cx="628" cy="726" r="13" fill="#fff"/>
<circle cx="398" cy="756" r="6" fill="#fff" opacity=".8"/><circle cx="606" cy="756" r="6" fill="#fff" opacity=".8"/>
<ellipse cx="330" cy="800" rx="44" ry="26" fill="#ff5fa2" opacity=".55"/><ellipse cx="694" cy="800" rx="44" ry="26" fill="#ff5fa2" opacity=".55"/>
<path d="M468 792c14 34 74 34 88 0" fill="none" stroke="#5a3e7a" stroke-width="15" stroke-linecap="round"/>
<!-- W -->
<g filter="url(#softS)" transform="rotate(-6 512 300)">
  <text x="512" y="430" text-anchor="middle" font-family="Titan" font-size="430" fill="#ff6fae" stroke="#ff6fae" stroke-width="54" stroke-linejoin="round">W</text>
  <text x="512" y="430" text-anchor="middle" font-family="Titan" font-size="430" fill="#9b7bf0" stroke="#9b7bf0" stroke-width="54" stroke-linejoin="round" transform="translate(0 16)" opacity=".0">W</text>
  <text x="512" y="430" text-anchor="middle" font-family="Titan" font-size="430" fill="url(#wfill)" stroke="#fff" stroke-width="14" stroke-linejoin="round">W</text>
</g>
${star(170, 300, 46)}${star(862, 230, 60, '#fff7c2')}${star(880, 640, 34)}${star(132, 640, 28, '#fff7c2')}${star(770, 96, 26)}`;

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${defs}
<rect width="1024" height="1024" fill="url(#sky)"/><rect width="1024" height="1024" fill="url(#glow)"/>
${cloud(-40, 250, 1.0, 'cloudP', .95)}${cloud(700, 420, 1.0, 'cloudB', .95)}${cloud(120, 960, 1.5, 'cloudP', 1)}${cloud(620, 1000, 1.3, 'cloudB', 1)}
${mascot}</svg>`;

const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732" width="2732" height="2732">${defs}
<rect width="2732" height="2732" fill="url(#sky)"/><rect width="2732" height="2732" fill="url(#glow)"/>
${cloud(380, 900, 1.5, 'cloudP', .9)}${cloud(1900, 1040, 1.4, 'cloudB', .9)}${cloud(760, 1880, 1.2, 'cloudB', .85)}${cloud(1700, 1820, 1.5, 'cloudP', .9)}
<g transform="translate(1016 880) scale(.68)">${mascot}</g>
<g filter="url(#softS)">
<text x="1366" y="1700" text-anchor="middle" font-family="Titan" font-size="170" fill="#ff6fae" stroke="#ff6fae" stroke-width="30" stroke-linejoin="round" letter-spacing="6">WORDCRAFT</text>
<text x="1366" y="1700" text-anchor="middle" font-family="Titan" font-size="170" fill="#fff" letter-spacing="6">WORDCRAFT</text></g>
</svg>`;

const b = await chromium.launch();
const out = process.argv[2] || 'out';
fs.mkdirSync(out, { recursive: true });
async function render(svg, size, file, px = size) {
  const p = await b.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
  await p.setContent(`<body style="margin:0;background:#ffc9e6">${svg.replace(/width="\d+" height="\d+"/, `width="${px}" height="${px}"`)}</body>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${file}`, omitBackground: false, type: 'png' });
  await p.close();
}
await render(icon, 1024, 'icon-1024.png');
await render(icon, 1024, 'icon-512.png', 512);
await render(icon, 1024, 'icon-192.png', 192);
await render(icon, 1024, 'icon-180.png', 180);
await render(splash, 2732, 'splash-2732.png');       // @3x
await render(splash, 2732, 'splash-1822.png', 1822); // @2x
await render(splash, 2732, 'splash-911.png', 911);   // @1x
await b.close();
