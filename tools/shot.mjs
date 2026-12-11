// Screenshot + scripted-interaction helper. Drives the installed Microsoft Edge
// through playwright-core (no browser download). Every run gets a fresh,
// throwaway profile, so parallel runs never collide.
//
// Simple mode:
//   node tools/shot.mjs --url http://127.0.0.1:4100/ --out shots/x.png
//        [--w 1440] [--h 900] [--dpr 1] [--wait 1500] [--full]
//        [--save path/to/save.json --key nodal.save]   (preloads localStorage)
//        [--eval "js run in page after load"]
//
// Script mode (multi-step):
//   node tools/shot.mjs --script steps.json
//   steps.json = { "w":1440, "h":900, "dpr":1, "url":"http://127.0.0.1:4100/",
//     "localStorage": { "key": "value" },
//     "steps": [
//       { "wait": 800 },
//       { "click": "button.buy" },            // CSS selector
//       { "clickAt": [x, y] },
//       { "hold": [x, y, ms] },               // press, keep down ms, release
//       { "drag": [x1, y1, x2, y2, ms] },
//       { "key": "Space" },
//       { "eval": "window.__nodal?.debug?.grant(1e6)" },
//       { "shot": "shots/after.png", "full": false }
//     ] }
//
// Console errors and page errors are printed to stdout as [console.error] lines.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[k] = true;
    else { out[k] = next; i++; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
let cfg;
if (args.script) {
  cfg = JSON.parse(fs.readFileSync(args.script, 'utf8'));
} else {
  cfg = {
    url: args.url ?? 'http://127.0.0.1:4100/',
    w: Number(args.w ?? 1440), h: Number(args.h ?? 900), dpr: Number(args.dpr ?? 1),
    localStorage: {},
    steps: [],
  };
  if (args.save) cfg.localStorage[args.key ?? 'nodal.save'] = fs.readFileSync(args.save, 'utf8');
  cfg.steps.push({ wait: Number(args.wait ?? 1500) });
  if (args.eval) cfg.steps.push({ eval: args.eval }, { wait: 400 });
  cfg.steps.push({ shot: args.out ?? 'shots/shot.png', full: !!args.full });
}

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({
  viewport: { width: cfg.w ?? 1440, height: cfg.h ?? 900 },
  deviceScaleFactor: cfg.dpr ?? 1,
  hasTouch: !!cfg.touch,
  isMobile: !!cfg.mobile,
});
if (cfg.localStorage && Object.keys(cfg.localStorage).length) {
  await context.addInitScript((entries) => {
    if (sessionStorage.getItem('__shot_seeded')) return;
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    sessionStorage.setItem('__shot_seeded', '1');
  }, cfg.localStorage);
}
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));

await page.goto(cfg.url, { waitUntil: 'load' });
for (const s of cfg.steps ?? []) {
  if (s.wait) await page.waitForTimeout(s.wait);
  else if (s.click) await page.click(s.click);
  else if (s.clickAt) await page.mouse.click(s.clickAt[0], s.clickAt[1]);
  else if (s.hold) {
    await page.mouse.move(s.hold[0], s.hold[1]);
    await page.mouse.down();
    await page.waitForTimeout(s.hold[2] ?? 1000);
    await page.mouse.up();
  } else if (s.drag) {
    const [x1, y1, x2, y2, ms = 600] = s.drag;
    await page.mouse.move(x1, y1); await page.mouse.down();
    const n = Math.max(2, Math.round(ms / 16));
    for (let i = 1; i <= n; i++) { await page.mouse.move(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n); await page.waitForTimeout(16); }
    await page.mouse.up();
  } else if (s.down) {
    // Press and keep holding (for shots taken mid-hold); release with { "up": true }.
    await page.mouse.move(s.down[0], s.down[1]);
    await page.mouse.down();
  } else if (s.downFromEval) {
    // Press at the point an earlier eval step stored in window.__p ([x, y]).
    const p = await page.evaluate('window.__p');
    await page.mouse.move(p[0], p[1]);
    await page.mouse.down();
  } else if (s.up) await page.mouse.up();
  else if (s.key) await page.keyboard.press(s.key);
  else if (s.eval) {
    const r = await page.evaluate(s.eval);
    if (r !== undefined) console.log('[eval]', typeof r === 'string' ? r : JSON.stringify(r));
  } else if (s.shot) {
    fs.mkdirSync(path.dirname(path.resolve(s.shot)), { recursive: true });
    await page.screenshot({ path: s.shot, fullPage: !!s.full });
    console.log('[shot]', path.resolve(s.shot));
  }
}
await browser.close();
