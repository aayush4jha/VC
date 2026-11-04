// Phase 1: visit every page and capture what is on it.
import fs from 'node:fs';
import { launch, BASE } from './lib/session.mjs';

const OUT = new URL('../_explore/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const PAGES = ['/', '/dealflow', '/fund-house', '/portfolio', '/legal', '/fund', '/fund-investments', '/analytics',
    '/pipeline-analytics', '/audit-trail', '/contacts', '/emails', '/news', '/admin', '/settings', '/ai'];

const { browser, context } = await launch();
const page = await context.newPage();
const inventory = [];
for (const p of PAGES) {
    const t0 = Date.now();
    await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const name = p === '/' ? 'dashboard' : p.slice(1).replace(/\//g, '_');
    await page.screenshot({ path: `${OUT}${name}.png` });
    const info = await page.evaluate(() => {
        const text = (sel) => [...document.querySelectorAll(sel)].map(e => e.textContent.trim()).filter(Boolean);
        const scrollers = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY));
        return {
            url: location.pathname,
            title: document.title,
            headings: text('h1,h2,h3,.portfolio-section-title').slice(0, 25),
            buttons: text('button').slice(0, 40),
            tabs: text('[role=tab]').slice(0, 20),
            scrollable: scrollers.map(e => ({ cls: e.className?.toString().slice(0, 60), h: e.scrollHeight, view: e.clientHeight })).slice(0, 4),
        };
    });
    inventory.push({ path: p, loadMs: Date.now() - t0, ...info });
    console.log(`${p.padEnd(20)} ${String(Date.now() - t0).padStart(6)}ms  ${info.url}`);
}
fs.writeFileSync(`${OUT}inventory.json`, JSON.stringify(inventory, null, 2));

// The login page as a signed-out visitor sees it.
const anon = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const lp = await anon.newPage();
await lp.goto(BASE + '/login', { waitUntil: 'networkidle' });
await lp.screenshot({ path: `${OUT}login.png` });
await browser.close();
