import { launch, st, shot, text } from './lib.mjs';
import { S, tab, bow } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/`, { waitUntil: 'load' });
await page.waitForTimeout(1200);
// Build a save code with the engine (a state where a ring-out is available), then import it through Settings.
const code = await S(page, () => { const { G } = window.__nodal; const s = G.debugJumpTo('firstRingOut'); G.debugGrant(s, { resonance: 2e11 }); return G.exportSave(s, Date.now()); });
await bow(page, 1200); // leave the intro so Settings shows
await page.locator('button.settings-btn').click(); await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Paste a save code' }).click();
await page.locator('.paste textarea').fill(code);
await page.getByRole('button', { name: 'Load this save' }).click(); await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(300);
console.log('imported', JSON.stringify(await st(page)), 'gain', await S(page, () => window.__nodal.G.prestigeView(window.__nodal.game.s).ringOutGain));
await tab(page, 'Voices');
await page.locator('.ring-out button.btn-bronze').click(); await page.waitForTimeout(400);
await page.locator('[role=dialog] button.btn-bronze-fill').click();
await page.waitForTimeout(3000);
console.log('mid-ceremony', JSON.stringify(await st(page)));
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log('after reload', JSON.stringify(await st(page)), 'sheet', await S(page, () => window.__nodal.game.ui.sheet));
await shot(page, '20-reload-mid-ceremony');
// reload mid-ceremony after a long ceremony hold: does held time become an offline sheet?
console.log(errors);
await browser.close();
