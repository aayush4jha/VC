// Phase 1b: the interactions — what opens when you click, and where.
// Nothing is submitted: modals are opened and dismissed with Escape.
import fs from 'node:fs';
import { launch, BASE } from './lib/session.mjs';

const OUT = new URL('../_explore/i/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const { browser, context } = await launch();
const page = await context.newPage();
const shot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}${name}.png` }); console.log('  ✓', name); };
const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {}); await page.waitForTimeout(1500); };
const step = async (name, fn) => { try { await fn(); await shot(name); } catch (e) { console.log('  ✗', name, e.message.split('\n')[0]); } };
const text = (t, opts = {}) => page.getByText(t, { exact: true, ...opts }).first();
const scrollMain = (y) => page.evaluate((y) => { const el = document.querySelector('.page-content'); if (el) el.scrollTo(0, y); }, y);

await go('/dealflow');
await step('dealflow-detail-overview', () => page.locator('.kanban-card-name').first().click());
const detailTabs = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /^(Overview|AI Analysis|Calls|Activity|Rejection Reasons|Notes|Documents|Emails|Feedback|Scores)/.test(t)));
console.log('  detail tabs:', JSON.stringify(detailTabs));
for (const t of ['AI Analysis', 'Calls', 'Activity']) await step(`dealflow-detail-${t.replace(/ /g, '')}`, () => text(t).click());
await page.keyboard.press('Escape');
await step('dealflow-table', () => text('Table').click());
await step('dealflow-filter-industry', async () => { await text('Board').click(); await page.waitForTimeout(600); await text('Industry').click(); });
await page.keyboard.press('Escape');
await step('dealflow-add-company', () => page.getByRole('button', { name: /Add Company/ }).first().click());
await page.keyboard.press('Escape');

await go('/portfolio');
await step('portfolio-table', () => text('Table').click());
await step('portfolio-detail', () => page.locator('.table-company-name, td').filter({ hasText: /\w/ }).first().click());
await page.keyboard.press('Escape');

await go('/legal');
await step('legal-closing', () => text('Closing Stages').click());
await go('/legal');
await step('legal-company', () => page.locator('table tbody tr').first().locator('td').first().click());

await go('/analytics');
for (const y of [1000, 2000, 3000, 4300]) await step(`analytics-${y}`, () => scrollMain(y));
await go('/pipeline-analytics');
await step('pipeline-analytics-900', () => scrollMain(900));

await go('/fund');
for (const t of ['Statements', 'Data upload', 'Settings & mapping', 'Manual Tracker', 'Entities & expenses', 'Upload history']) await step(`fund-${t.replace(/[ &]+/g, '-')}`, () => text(t).click());

await go('/fund-investments');
await step('fund-investments-expand', () => page.locator('button:has(svg.lucide-chevron-down)').first().click());

await go('/fund-house');
await step('fund-house-notes', () => text('Notes').click());
await page.keyboard.press('Escape');

await go('/admin');
for (const t of ['All Companies', 'Team', 'Configuration']) await step(`admin-${t.replace(/ /g, '')}`, () => text(t).click());
await go('/admin');
await step('admin-invite', async () => { await text('Team').click(); await page.waitForTimeout(600); await page.getByRole('button', { name: /Invite/ }).first().click(); });
await page.keyboard.press('Escape');

await go('/settings');
for (const t of ['Industries', 'Rejection Reasons', 'Deal Sources', 'Team Members']) await step(`settings-${t.replace(/ /g, '')}`, () => text(t).click());

await go('/');
await step('notifications', () => page.locator('header button, .top-header button').last().click());
await page.keyboard.press('Escape');
await go('/');
await step('search', async () => { await page.getByPlaceholder(/Search companies/).click(); await page.keyboard.type('Fin', { delay: 120 }); });

await go('/contacts');
await step('contacts-portfolio', () => page.getByText('Portfolio Founders').first().click());
await go('/audit-trail');
await step('audit-filter', () => page.locator('select').first().selectOption({ index: 1 }));
await browser.close();
