import { launch, BASE } from './lib/session.mjs';
const { browser, context } = await launch();
const page = await context.newPage();
const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); };

await go('/news');
console.log('news:', JSON.stringify(await page.evaluate(() => {
    const pc = document.querySelector('.page-content');
    return [...(pc?.children || [])].map((c, i) => `${i}:${c.tagName}.${(c.className || '').toString().slice(0, 40)} kids=${c.children.length} text=${c.textContent.trim().slice(0, 50)}`);
})));

await go('/');
await page.getByPlaceholder(/Search companies/).click();
await page.keyboard.type('Grove', { delay: 60 });
await page.waitForTimeout(1200);
console.log('search:', JSON.stringify(await page.evaluate(() => {
    const input = document.querySelector('input[placeholder^="Search companies"]');
    const box = input.closest('div').parentElement;
    return [...document.querySelectorAll('[class*=search] *')].filter(e => /Grove/.test(e.textContent) && e.children.length === 0).map(e => `${e.tagName}.${e.className}`).slice(0, 6);
})));

await go('/portfolio');
console.log('portfolio file inputs:', await page.locator('input[type=file]').count());

const anon = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const lp = await anon.newPage();
await lp.goto(BASE + '/login', { waitUntil: 'networkidle' });
console.log('login demo form:', await lp.evaluate(() => [...document.querySelectorAll('form')].map(f => f.textContent.trim().slice(0, 40))));
await browser.close();
