import { launch, st, shot, text, controls } from './lib.mjs';
import { S } from './bot.mjs';
const { browser, page, errors } = await launch({ w: 390, h: 844, touch: true, mobile: true });
await page.goto(`http://127.0.0.1:4100/?fresh&nosave`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await shot(page, '16-phone-intro');
// touch-hold on the plate: use CDP touch events
const cdp = await page.context().newCDPSession(page);
async function touchHold(x, y, ms) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  const n = Math.round(ms / 100);
  for (let i = 0; i < n; i++) { await page.waitForTimeout(100); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (i % 2), y }] }); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const plate = await S(page, () => { const r = document.querySelector('.plate-hit').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
console.log('plate rect', JSON.stringify(plate));
await touchHold(plate.x + plate.w / 2, plate.y + plate.h / 2, 3500);
await page.waitForTimeout(300);
console.log('after touch bow', JSON.stringify(await st(page)));
await shot(page, '16-phone-after-bow');
// tap buy
const btn = page.locator('button.voice-btn').first();
console.log('buy btn', await btn.count(), JSON.stringify(await btn.boundingBox()));
await btn.tap(); await page.waitForTimeout(300);
console.log('after tap buy', JSON.stringify(await st(page)));
await shot(page, '16-phone-after-buy');
// jump to mid-game for layout checks
for (const [q, name] of [['jump=tuning', 'tuning'], ['jump=firstRingOut', 'fro'], ['jump=movement2', 'm2'], ['jump=movement3', 'm3'], ['jump=freePlay', 'free']]) {
  await page.goto(`http://127.0.0.1:4100/?${q}`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await shot(page, `16-phone-${name}`);
  // scroll down the page to see the panel and the tab bar
  await page.mouse.wheel(0, 600).catch(() => {});
  await S(page, () => window.scrollBy(0, 600));
  await page.waitForTimeout(800);
  await shot(page, `16-phone-${name}-scrolled`);
  const tabs = await S(page, () => [...document.querySelectorAll('[role=tab]')].filter(e => e.getBoundingClientRect().width > 0).map(e => { const r = e.getBoundingClientRect(); return `${e.textContent.trim()}@${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
  console.log(name, 'tabs', tabs.join(' | '));
  const overflow = await S(page, () => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight }));
  console.log(name, 'overflow', JSON.stringify(overflow));
  // small tap targets
  const small = await S(page, () => [...document.querySelectorAll('button, [role=tab], [role=switch], [role=slider]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32); }).map(e => { const r = e.getBoundingClientRect(); return `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
  console.log(name, 'small targets', small.join(' | '));
}
// stations drag with touch on m2
await page.goto(`http://127.0.0.1:4100/?jump=movement2&tab=stations`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await shot(page, '16-phone-m2-stations');
const mk = await S(page, () => { const e = document.querySelector('.mk'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
console.log('marker', JSON.stringify(mk));
console.log(errors);
await browser.close();
