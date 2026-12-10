import { launch, controls, text, st, shot, sleep } from './lib.mjs';
const { browser, page, errors } = await launch();
await page.goto('http://127.0.0.1:4100/?jump=tuning', { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.getByRole('tab', { name: 'Tuning' }).click();
await page.waitForTimeout(600);
const box = await page.locator('div.string[aria-label="Wine glass, tuning"]').boundingBox();
console.log('box', JSON.stringify(box));
// drag the dot from left to the right end
const y = box.y + box.height / 2;
await page.mouse.move(box.x + 0, y); await page.mouse.down();
for (let i = 1; i <= 20; i++) { await page.mouse.move(box.x + box.width * 0.5 * i / 20, y); await page.waitForTimeout(16); }
await shot(page, '05-tune-drag-mid');
for (let i = 1; i <= 20; i++) { await page.mouse.move(box.x + box.width * (0.5 + 0.55 * i / 20), y); await page.waitForTimeout(16); }
await page.mouse.up();
await page.waitForTimeout(400);
await shot(page, '05-tune-drag-done');
await page.waitForTimeout(2500);
await shot(page, '05-tune-drag-after3s');
console.log(await page.evaluate(() => { const { game, G } = window.__nodal; return JSON.stringify({ ratios: Object.fromEntries(Object.entries(game.s.voices).filter(([k,v])=>v.owned).map(([k,v])=>[k,v.ratio])), chords: game.s.chords, cv: G.chordView(game.s).label, mult: G.chordView(game.s).consonanceMult }); }));
console.log('---TEXT---\n' + (await text(page)).slice(0, 1500));
// keyboard: focus fork slider and press ArrowRight
await page.locator('div.string[aria-label="Tuning fork, tuning"]').focus();
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(500);
await shot(page, '05-tune-keyboard');
console.log(await page.evaluate(() => { const { game } = window.__nodal; return JSON.stringify(Object.fromEntries(Object.entries(game.s.voices).filter(([k,v])=>v.owned).map(([k,v])=>[k,v.ratio]))); }));
// Space while slider focused: does it bow or something else?
await page.keyboard.down('Space'); await page.waitForTimeout(1500);
console.log('amp while Space held on slider', await page.evaluate(() => window.__nodal.game.s.bow.amp));
await page.keyboard.up('Space');
console.log(errors);
await browser.close();
