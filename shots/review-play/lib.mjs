// Shared helpers for review-play scripts.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
export const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const BASE = 'http://127.0.0.1:4100/';
export async function launch({ w = 1440, h = 900, touch = false, mobile = false } = {}) {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: mobile });
  // Freeze the code under test: swallow Vite's HMR socket so other agents' live edits do not reload the page mid-session.
  if (!process.env.HMR) await ctx.routeWebSocket(/.*/, () => {});
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const s = `[console.${m.type()}] ${m.text()}`; errors.push(s); console.log(s); } });
  page.on('pageerror', (e) => { const s = `[pageerror] ${e.message}`; errors.push(s); console.log(s); });
  return { browser, ctx, page, errors };
}
export async function controls(page) {
  return page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight; };
    return [...document.querySelectorAll('button, [role=button], [role=tab], [role=slider], [role=switch], a, input, textarea, select, [tabindex]')].filter(vis).map((el) => {
      const r = el.getBoundingClientRect();
      return `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ').filter(c=>!c.startsWith('svelte-')).slice(0,4).join('.') : ''}${el.disabled ? '[disabled]' : ''}${el.getAttribute('aria-disabled')==='true' ? '[aria-disabled]' : ''} [${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}] "${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90)}"`;
    });
  });
}
export async function text(page) { return page.evaluate(() => document.body.innerText); }
export async function st(page) {
  return page.evaluate(() => {
    const { game, G } = window.__nodal; const s = game.s;
    const owned = Object.fromEntries(Object.entries(s.voices).filter(([k, v]) => v.owned > 0 || v.revealed).map(([k, v]) => [k, v.owned]));
    return { t: Math.round(s.time ?? s.t ?? 0), res: G.format(s.resonance), run: G.format(s.runEarned), rate: G.format(G.production(s).total), mov: s.movement, mode: s.mode, ot: s.overtones, owned, feats: s.features, depth: s.depth, rec: s.recordings, amp: +s.bow.amp.toFixed(2), tab: game.ui.tab, sheet: game.ui.sheet, cer: game.ui.ceremony?.kind ?? null };
  });
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function shot(page, name) { const p = `shots/review-play/${name}.png`; await page.screenshot({ path: p }); console.log('[shot]', p); return p; }
export async function hold(page, x, y, ms) { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); }
