// Shared helpers for the review-code profiling scripts (read-only against the app).
import { chromium } from 'playwright-core';

export const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const BASE = 'http://127.0.0.1:4100/';

export async function open(query, { w = 1440, h = 900, mobile = false } = {}) {
  const browser = await chromium.launch({
    executablePath: EDGE,
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'],
  });
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`[console.${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + query, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__nodal, null, { timeout: 30000 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  return { browser, context, page, cdp, errors };
}

export async function metrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const o = {};
  for (const m of metrics) o[m.name] = m.value;
  return o;
}

export async function gc(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
}

export async function domCounters(cdp) {
  return cdp.send('Memory.getDOMCounters');
}

/** Find the exact URL of Vite's prebundled svelte module so we share the app's runtime instance. */
export async function installFlush(page) {
  return page.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const cand = urls.filter((u) => /\/deps\/svelte\.js(\?|$)/.test(u));
    for (const u of cand) {
      try {
        const m = await import(u);
        if (typeof m.flushSync === 'function') {
          window.__flushSync = m.flushSync;
          return u;
        }
      } catch {}
    }
    return 'none: ' + urls.filter((u) => u.includes('svelte')).slice(0, 8).join(' | ');
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
