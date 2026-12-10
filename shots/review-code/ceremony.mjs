// Ceremony edge cases at runtime.
//  a1: ring-out sheet, focus the confirm button, Enter twice 40 ms apart
//  a2: same, Enter held (keydown repeat)
//  a3: same, mouse dblclick on the confirm button
//  b1: during a ring-out ceremony, a real hidden tab (another page brought to front) for 3 s
//  b2: during a ring-out ceremony, simulated hidden→visible with Date.now shifted +120 s (offline path)
//  b3: during a ring-out ceremony, game.openSheet('offline', null)
//  c:  confirm ring-out, then __nodal.jump('start') at once
// usage: node shots/review-code/ceremony.mjs [case ...]
import { open, sleep } from './lib.mjs';

const want = process.argv.slice(2);
const cases = want.length ? want : ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c'];

async function fresh() {
  const o = await open('?jump=firstRingOut');
  await sleep(1200);
  // make sure a ring-out is available
  await o.page.evaluate(() => {
    const { game, G } = window.__nodal;
    if (!G.prestigeView(game.s).canRingOut) window.__nodal.grant(1e12);
  });
  const can = await o.page.evaluate(() => window.__nodal.G.prestigeView(window.__nodal.game.s));
  return { ...o, can: { canRingOut: can.canRingOut, gain: can.ringOutGain } };
}

async function openRingOut(page) {
  await page.evaluate(() => window.__nodal.game.openSheet('ringOut'));
  await page.waitForSelector('.sheet .btn-bronze-fill', { timeout: 5000 });
  await sleep(700); // let the sheet spring settle
}

async function state(page) {
  return page.evaluate(() => {
    const { game } = window.__nodal;
    return {
      cer: game.ui.ceremony?.kind ?? null,
      sheet: game.ui.sheet,
      ringOuts: game.s.stats.ringOuts,
      overtones: game.s.overtones,
      layer: !!document.querySelector('.cer'),
      look: document.documentElement.dataset.movement ?? null,
      roomDim: game.ui.roomDim,
      cap: game.ui.captionOverride ? game.ui.captionOverride.title : null,
      inert: document.querySelector('.score-body')?.hasAttribute('inert') ?? null,
      sheetEl: !!document.querySelector('.sheet'),
      focus: document.activeElement ? `${document.activeElement.tagName}.${document.activeElement.className}`.slice(0, 60) : null,
    };
  });
}

async function watch(page, label, ms = 12000, every = 1000) {
  const out = [];
  const t0 = Date.now();
  while (Date.now() - t0 <= ms) {
    const s = await state(page);
    out.push(`${((Date.now() - t0) / 1000).toFixed(1)}s cer=${s.cer} layer=${s.layer} sheet=${s.sheet} ringOuts=${s.ringOuts} ot=${s.overtones} look=${s.look} dim=${s.roomDim} inert=${s.inert}`);
    await sleep(every);
  }
  console.log(`--- ${label}\n` + out.join('\n'));
}

for (const c of cases) {
  const { browser, context, page, errors, can } = await fresh();
  console.log(`\n=== case ${c} (canRingOut=${can.canRingOut}, gain=${can.gain})`);
  const before = await state(page);
  console.log('before', JSON.stringify(before));
  if (c === 'a1' || c === 'a2' || c === 'a3') {
    await openRingOut(page);
    if (c === 'a3') {
      const box = await page.locator('.sheet .btn-bronze-fill').boundingBox();
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    } else {
      await page.focus('.sheet .btn-bronze-fill');
      if (c === 'a1') {
        await page.keyboard.press('Enter');
        await sleep(40);
        await page.keyboard.press('Enter');
      } else {
        await page.keyboard.down('Enter');
        for (let i = 0; i < 4; i++) {
          await sleep(35);
          await page.keyboard.down('Enter'); // repeat=true
        }
        await page.keyboard.up('Enter');
      }
    }
    await watch(page, c, 12000, 1000);
  } else if (c === 'b1') {
    await openRingOut(page);
    await page.click('.sheet .btn-bronze-fill');
    await sleep(1500);
    const other = await context.newPage();
    await other.goto('about:blank');
    await other.bringToFront();
    await sleep(300);
    console.log('visibility while other tab front:', await page.evaluate(() => document.visibilityState));
    await sleep(3000);
    await page.bringToFront();
    await sleep(200);
    console.log('visibility after:', await page.evaluate(() => document.visibilityState));
    await watch(page, c, 12000, 1000);
  } else if (c === 'b2') {
    await openRingOut(page);
    await page.click('.sheet .btn-bronze-fill');
    await sleep(1500);
    const r = await page.evaluate(async () => {
      const realNow = Date.now.bind(Date);
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 300));
      Date.now = () => realNow() + 120000;
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Date.now = realNow;
      return { cer: window.__nodal.game.ui.ceremony?.kind ?? null, sheet: window.__nodal.game.ui.sheet };
    });
    console.log('right after fake return:', JSON.stringify(r));
    await watch(page, c, 12000, 1000);
  } else if (c === 'b3') {
    await openRingOut(page);
    await page.click('.sheet .btn-bronze-fill');
    await sleep(1500);
    await page.evaluate(() => window.__nodal.game.openSheet('offline', null));
    await sleep(800);
    const z = await page.evaluate(() => {
      const sh = document.querySelector('.sheet');
      const cer = document.querySelector('.cer');
      const zs = (el) => (el ? getComputedStyle(el).zIndex : null);
      const r = sh?.getBoundingClientRect();
      const top = r ? document.elementFromPoint(r.left + r.width / 2, r.top + 20) : null;
      return { sheetZ: zs(sh), cerZ: zs(cer), topAtSheet: top ? `${top.tagName}.${top.getAttribute('class')}` : null };
    });
    console.log('sheet over ceremony?', JSON.stringify(z));
    await watch(page, c, 12000, 1000);
  } else if (c === 'c') {
    await openRingOut(page);
    await page.click('.sheet .btn-bronze-fill');
    await sleep(100);
    await page.evaluate(() => window.__nodal.jump('start'));
    await watch(page, c, 14000, 1000);
    const after = await page.evaluate(() => ({
      plate: window.__nodal.game.plate ? 'yes' : 'no',
      mv: window.__nodal.game.s.movement,
      voicesAudioReady: window.__nodal.game.ui.audioReady,
    }));
    console.log('after jump', JSON.stringify(after));
  }
  if (errors.length) console.log('errors:\n' + [...new Set(errors)].slice(0, 10).join('\n'));
  await browser.close();
}
