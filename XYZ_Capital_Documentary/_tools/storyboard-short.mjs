// The short cut: a ~45-second product film. Same rules as the long
// storyboard — real interactions, and nothing claimed that is not on screen.
import { sleep } from './lib/director.mjs';

let capToken = 0;
function cap(d, k, b, ms = 5200) {
    const token = ++capToken;
    d.caption(k, b);
    setTimeout(() => { if (token === capToken) d.hideCaption(); }, ms);
}

export const CHAPTERS = [{
    id: 'short', num: '', title: 'XYZ Capital', sub: 'Product walkthrough', opening: true,
    beats: [
        {
            id: 's1', say: 'XYZ Capital, a venture firm, runs its entire investment lifecycle on this one platform.',
            act: async (d) => {
                await d.hideCard();
                cap(d, 'Dashboard', 'The firm\'s whole pipeline, at a glance.');
                await d.spotAll(d.page.locator('.stat-card'), { pad: 10 });
            },
        },
        {
            id: 's2', say: 'Every opportunity moves through a live pipeline, from thesis check to due diligence.',
            act: async (d) => {
                d.unspot();
                await d.nav('Deal Flow', 900);
                cap(d, 'Deal flow', 'Every opportunity on one Kanban board.', 4200);
                const b = await d.box(d.page.locator('.kanban-card').first()).catch(() => null);
                if (b) { await d.zoomOn(b, 1.35); await sleep(1300); await d.unzoom(); }
            },
        },
        {
            id: 's3', say: 'Each company opens to a full profile, and moving a deal forward takes a single click.',
            act: async (d, ctx) => {
                await d.click(d.page.locator('.kanban-card-name', { hasText: ctx.move.name }), { after: 900 });
                const move = d.page.locator('button').filter({ hasText: /^\s*Initial Screening\s*$/ }).first();
                await d.spot(move, { pad: 6 });
                await sleep(700);
                d.unspot();
                if (ctx.rehearsal) await d.hover(move); else await d.click(move, { after: 900 });
            },
        },
        {
            id: 's4', say: 'The portfolio keeps a complete record of every investment, with returns calculated automatically.',
            act: async (d) => {
                await d.press('Escape', 400);
                await d.nav('Portfolio', 800);
                cap(d, 'Portfolio', 'Every holding — invested, valuation, multiple and status.', 4500);
                await d.click(d.page.getByText('Table', { exact: true }).first(), { after: 700 });
                await d.spotText('Company', { minW: 1500, minH: 300 });
            },
        },
        {
            id: 's5', say: 'Analytics tracks XIRR, MOIC, DPI and TVPI, alongside vintage analysis and team performance.',
            act: async (d) => {
                d.unspot();
                await d.nav('Analytics', 800);
                cap(d, 'Investment analytics', 'XIRR, MOIC, DPI, TVPI, vintage analysis and team performance.', 5500);
                await d.scrollTo('Returns Dashboard', { offset: 40, ms: 1100 });
                await d.spotText('Returns Dashboard', { minW: 1500, minH: 150 });
            },
        },
        {
            id: 's6', say: 'And legal tracking, fund operations and a full audit trail keep the firm in control.',
            act: async (d) => {
                d.unspot();
                await d.nav('Legal', 800);
                cap(d, 'Legal & operations', 'Documents, investor rights, deadlines — and a record of every change.', 4500);
                await d.spotText('Documents Pending', { minW: 1500, minH: 70, exact: false });
            },
        },
        {
            id: 's7', say: 'From first look to final exit, one platform.',
            act: async (d) => {
                d.unspot();
                await d.card({ title: 'From first look to final exit.', sub: 'One platform for venture capital firms — shown here with XYZ Capital.', logo: false, center: true });
            },
            pad: 2200,
        },
    ],
}];

export const ALL_BEATS = CHAPTERS.flatMap(c => c.beats.map(b => ({ ...b, chapter: c.id })));
