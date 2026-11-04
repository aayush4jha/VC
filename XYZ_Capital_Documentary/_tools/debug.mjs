import { launch, BASE } from './lib/session.mjs';
const { browser, context } = await launch();
await context.addInitScript({ path: new URL('./lib/overlay.js', import.meta.url).pathname });
const page = await context.newPage();
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.evaluate(() => { window.__doc.card({ title: 'x' }); });
await page.waitForTimeout(900);
await page.evaluate(() => { window.__doc.hideCard(); });
await page.waitForTimeout(900);
try { await page.locator('header button, .top-header button').last().click({ timeout: 4000 }); console.log('bell click OK'); }
catch (e) { console.log(e.message.split('\n').filter(l => /intercept|waiting|retrying/i.test(l)).slice(0, 6).join('\n')); }
console.log('root pointer-events:', await page.evaluate(() => getComputedStyle(document.getElementById('doc-root')).pointerEvents), '| card:', await page.evaluate(() => getComputedStyle(document.querySelector('.doc-card')).pointerEvents));
await browser.close();
