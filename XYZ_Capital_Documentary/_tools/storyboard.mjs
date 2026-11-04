// The documentary, as data: chapters → beats. Each beat is one narration
// line, an optional lower-third caption, and the real actions performed in
// the running app while that line is spoken. The recorder plays it; the TTS
// step voices it; the Markdown deliverables are generated from it.
//
// Rule for every line: it describes only what is on screen or what the
// running build demonstrably does. Where a capability needs credentials this
// demo does not have (Gemini, Gmail), the narration says so.

import { sleep } from './lib/director.mjs';

let capToken = 0;
/** Lower third that clears itself, unless a newer one has replaced it. */
function cap(d, k, b, ms = 7500) {
    const token = ++capToken;
    d.caption(k, b);
    setTimeout(() => { if (token === capToken) d.hideCaption(); }, ms);
}
const off = (d) => { capToken++; d.hideCaption(); d.unspot(); };

export const CHAPTERS = [
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'intro', num: 'Introduction', title: 'XYZ Capital', sub: 'One platform for the entire investment lifecycle',
        opening: true,
        beats: [
            { id: 'intro-1', say: 'Every venture firm runs on the same core work: finding promising companies, judging them quickly, investing with conviction, and then looking after a growing portfolio, its paperwork and its returns.' },
            { id: 'intro-2', say: 'In most firms, that work is scattered across inboxes, spreadsheets and shared drives. XYZ Capital brings it together in a single platform, built around the way an investment team actually works.' },
            {
                id: 'intro-3', say: 'Access is through Google sign-in, and only for people the firm has invited. Let us step inside.',
                act: async (d) => {
                    await d.hideCard();
                    cap(d, 'Secure, invite-only access', 'Team members sign in with Google. Only addresses the firm has invited can register.', 6500);
                    await sleep(1200);
                    await d.hover(d.page.getByRole('button', { name: /Sign in with Google/ }));
                    await d.spot(d.page.getByRole('button', { name: /Sign in with Google/ }), { pad: 10 });
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'dashboard', num: 'Chapter 1', title: 'Dashboard & Navigation', sub: 'The morning view of the whole firm',
        beats: [
            {
                id: 'dash-1', say: 'The dashboard is the morning view. Across the top: the size of the active pipeline, the deals assigned to you, anything still unassigned, and the companies that are at risk or overdue.',
                act: async (d) => {
                    cap(d, 'Dashboard', 'Pipeline size, your deals, unassigned work and overdue risk — at a glance.');
                    await sleep(800);
                    await d.spotAll(d.page.locator('.stat-card'), { pad: 10 });
                    for (const t of ['Active Pipeline', 'My Companies', 'Unassigned', 'At Risk / Overdue']) await d.hover(d.page.getByText(t, { exact: false }).first(), { ms: 650 }), await sleep(500);
                },
            },
            {
                id: 'dash-2', say: 'Pipeline distribution shows where every live deal sits, stage by stage.',
                act: async (d) => { await d.spotText('Pipeline Distribution', { minW: 600, minH: 200, exact: false }); await d.hover(d.page.getByText('Pipeline Distribution').first()); },
            },
            {
                id: 'dash-3', say: 'And the overdue list turns the firm\'s own response-time targets into a clear to-do list, with the analyst, the stage, the days waiting and the priority for every company.',
                act: async (d) => {
                    d.unspot();
                    await d.scrollTo('Overdue / At Risk (All)', { offset: 120, ms: 1600 });
                    await d.spotText('Overdue / At Risk (All)', { minW: 1400, minH: 300, exact: false });
                    await sleep(1800);
                    await d.scrollTo(0, { ms: 1200 });
                },
            },
            {
                id: 'dash-4', say: 'Everything else is one click away in the sidebar: deal flow, the portfolio, legal and fund operations, analytics, contacts, email, news, and administration.',
                act: async (d) => {
                    d.unspot();
                    for (const t of ['Deal Flow', 'Portfolio', 'Legal', 'Fund', 'Analytics', 'Contacts', 'Email Workspace', 'News', 'Admin']) {
                        await d.hover(d.page.locator('aside a').filter({ hasText: new RegExp(`^\\s*${t}\\s*$`) }), { ms: 420 });
                    }
                },
            },
            {
                id: 'dash-5', say: 'Notifications keep the team in the loop: new companies, stage changes, assignments and overdue deals.',
                act: async (d) => {
                    await d.click(d.page.locator('header button, .top-header button').last(), { after: 900 });
                    await d.spot(d.page.locator('.notification-panel'), { pad: 4 });
                },
            },
            {
                id: 'dash-6', say: 'And a global search finds any company or founder in an instant.',
                act: async (d, ctx) => {
                    d.unspot();
                    await d.clickOutside(760, 330); // the panel closes on an outside click
                    await d.type(d.page.getByPlaceholder(/Search companies/), ctx.searchTerm, { delay: 140 });
                    await sleep(2200);
                    // The header search also filters the boards, so clear it before moving on.
                    await d.page.getByPlaceholder(/Search companies/).fill('').catch(() => {});
                    await d.press('Escape', 300);
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'dealflow', num: 'Chapter 2', title: 'Deal Flow Management', sub: 'Every opportunity, from first look to due diligence',
        beats: [
            {
                id: 'deal-1', lead: 0.6, say: 'Deal Flow is the heart of the platform: a Kanban board with a column for every stage of the firm\'s investment process, from Thesis Check through to Due Diligence.',
                act: async (d) => {
                    await d.press('Escape');
                    await d.nav('Deal Flow');
                    cap(d, 'Deal flow management', 'The whole investment pipeline on one Kanban board, organised by the firm\'s own stages.');
                    await d.spotAll(d.page.locator('.kanban-column-header'), { pad: 6 });
                },
            },
            {
                id: 'deal-2', say: 'Every card is a live opportunity: the founder, the sector and round, how long it has been in the pipeline, the amount being raised, and a clear flag when a deal is overdue or high priority.',
                act: async (d) => {
                    const card = d.page.locator('.kanban-card').first();
                    const b = await d.box(card).catch(() => null);
                    d.unspot();
                    if (b) { await d.zoomOn(b, 1.45); await sleep(4200); await d.unzoom(); }
                },
            },
            {
                id: 'deal-3', say: 'Filters narrow the board by priority, industry, analyst, round, stage or source, and any combination can be saved as a view.',
                act: async (d) => {
                    await d.click(d.page.getByText('Industry', { exact: true }).first(), { after: 1800 });
                    // Close it by clicking the empty toolbar strip, never on an option.
                    await d.clickOutside(1150, 105, 400);
                    await d.hover(d.page.getByText('Saved Views', { exact: false }).first());
                },
            },
            {
                id: 'deal-4', say: 'The same pipeline is also available as a sortable table, with a CSV export for reporting.',
                act: async (d) => {
                    await d.click(d.page.getByText('Table', { exact: true }).first(), { after: 1800 });
                    await d.hover(d.page.getByText('Export CSV', { exact: false }).first());
                    await sleep(1200);
                    await d.click(d.page.getByText('Board', { exact: true }).first(), { after: 900 });
                },
            },
            {
                id: 'deal-5', say: 'Opening a company brings up its full profile.',
                act: async (d, ctx) => { await d.click(d.page.locator('.kanban-card-name', { hasText: ctx.move.name }), { after: 1200 }); },
            },
            {
                id: 'deal-6', say: 'The founder\'s details, the assigned analyst, the round, sector and deal source, the size of the raise and the valuation are all editable in place, so the record stays current without extra admin.',
                act: async (d) => {
                    await d.spotText('Founder Name', { minW: 600, minH: 320, exact: false });
                    await sleep(2600);
                    d.unspot();
                    await d.scrollTo('Total Fund Raise', { within: 'auto', offset: 200, ms: 1400 });
                },
            },
            {
                id: 'deal-7', say: 'Each profile also carries partner feedback, call notes and a complete activity history.',
                act: async (d) => {
                    await d.click(d.page.getByText('Calls', { exact: true }).first(), { after: 1100 });
                    await d.click(d.page.getByText('Activity', { exact: true }).first(), { after: 900 });
                },
            },
            {
                id: 'deal-8', say: 'Moving a deal forward takes one click. This company advances from Thesis Check to Initial Screening, and the move is recorded against the person who made it.',
                act: async (d, ctx) => {
                    const move = d.page.locator('button').filter({ hasText: /^\s*Initial Screening\s*$/ }).first();
                    await d.spot(move, { pad: 6 });
                    await sleep(900);
                    d.unspot();
                    if (ctx.rehearsal) await d.hover(move); else await d.click(move, { after: 1600 });
                    await d.click(d.page.getByText('Activity', { exact: true }).first(), { after: 800 });
                    await d.spotText(ctx.adminName, { minW: 500, minH: 36, exact: true }); // the new entry, by the person who moved it
                },
            },
            {
                id: 'deal-9', say: 'From the same panel, the team can schedule a call, send an email, open the company\'s notes, or record a rejection with structured reasons.',
                act: async (d) => {
                    d.unspot();
                    await d.spotAll(d.page.locator('button').filter({ hasText: /^\s*(Analyze Deck|Schedule Call|Send Email|Reject|Notes|Move Stage)\s*$/ }), { pad: 8 });
                    for (const t of ['Schedule Call', 'Send Email', 'Reject', 'Notes']) await d.hover(d.page.locator('button').filter({ hasText: new RegExp(`^\\s*${t}\\s*$`) }).last(), { ms: 500 }), await sleep(350);
                },
            },
            {
                id: 'deal-10', say: 'New opportunities can be added by hand in a few seconds,',
                act: async (d) => {
                    d.unspot();
                    await d.press('Escape', 700);
                    await d.click(d.page.getByRole('button', { name: /Add Company/ }).first(), { after: 1500 });
                },
            },
            {
                id: 'deal-11', say: 'or they can arrive automatically from email, as we will see shortly.',
                act: async (d) => { await sleep(1500); await d.press('Escape', 600); },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'relationships', num: 'Chapter 3', title: 'Funds & Relationships', sub: 'The funds you evaluate and the founders you know',
        beats: [
            {
                id: 'rel-1', lead: 0.5, say: 'Fund House tracks the funds the firm is evaluating as a limited partner: the house and its fund manager, the stage of the conversation, the size of the fund, and the proposed commitment.',
                act: async (d) => {
                    await d.nav('Fund House');
                    cap(d, 'Fund house', 'Funds under evaluation — manager, stage, size and commitment, each with its own notes.');
                    await d.spotText('Fund', { minW: 1500, minH: 200 });
                },
            },
            {
                id: 'rel-2', say: 'Each fund keeps its own notes, exactly like a company in the pipeline.',
                act: async (d) => {
                    d.unspot();
                    await d.click(d.page.getByText('Notes', { exact: true }).first(), { after: 2600 });
                    await d.clickOutside(130, 620, 700); // the notes dialog closes on its backdrop
                },
            },
            {
                id: 'rel-3', lead: 0.5, say: 'Contacts gathers every founder into one directory, grouped into portfolio founders, other founders, bankers and fellow investors, with one-click email and scheduling for each.',
                act: async (d) => {
                    await d.nav('Contacts');
                    cap(d, 'Contacts', 'Every founder and relationship in one searchable directory.');
                    await d.click(d.page.getByText('Portfolio Founders').first(), { after: 1500 });
                    await d.click(d.page.getByText('Normal Founders').first(), { after: 800 });
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'portfolio', num: 'Chapter 4', title: 'Portfolio Management', sub: 'A complete record of every investment',
        beats: [
            {
                id: 'port-1', lead: 0.5, say: 'Once the firm invests, a company joins the portfolio. The board groups holdings by their current stage, and live share prices can be followed for any holding that is listed.',
                act: async (d) => {
                    await d.nav('Portfolio');
                    cap(d, 'Portfolio management', 'Holdings grouped by stage, with live prices for listed companies.');
                    await d.spotText('Listed holdings', { minW: 1500, minH: 90, exact: false });
                    await sleep(2200);
                    d.unspot();
                },
            },
            {
                id: 'port-2', say: 'The table view lines the whole portfolio up: industry, location, stage, the capital invested, the latest valuation, the multiple and the status.',
                act: async (d) => {
                    await d.click(d.page.getByText('Table', { exact: true }).first(), { after: 1200 });
                    await d.spotText('Company', { minW: 1500, minH: 300 });
                },
            },
            {
                id: 'port-3', say: 'Every holding opens to a full investment record: the entry date and stage, the cheque, the share price, pre and post money valuations, ownership, the investing entity and the instrument used.',
                act: async (d, ctx) => {
                    d.unspot();
                    await d.click(d.page.locator('tr', { hasText: ctx.portfolio.name }).first(), { after: 1400 });
                    await d.spotText('Investment Details', { minW: 280, minH: 400, exact: false });
                    await sleep(1800);
                    d.unspot();
                    await d.scrollTo('Portfolio Health', { within: 'auto', offset: 160, ms: 2600 });
                },
            },
            {
                id: 'port-4', say: 'Follow-on rounds are recorded as they happen, so ownership, dilution and the current valuation stay up to date, and the platform calculates each company\'s IRR and multiple automatically.',
                act: async (d) => {
                    await d.scrollTo('Total Invested', { within: 'auto', offset: 40, ms: 1600 });
                    await d.spotText('IRR', { minW: 140, minH: 80, exact: true });
                    await sleep(2200);
                    d.unspot();
                    await d.scrollTo('Follow-on Rounds', { within: 'auto', offset: 120, ms: 1800 });
                },
            },
            {
                id: 'port-5', say: 'Documents can be uploaded straight to the company. Here, a quarterly board update is stored securely in the firm\'s own private storage, ready for anyone on the team.',
                act: async (d, ctx) => {
                    await d.scrollTo('Documents', { within: 'auto', offset: 60, ms: 1400 });
                    const upload = d.page.getByText('Upload files', { exact: false }).first();
                    await d.hover(upload);
                    await d.doc('ripple', d.cursor.x, d.cursor.y);
                    if (ctx.rehearsal) return;
                    await d.page.locator('input[type=file]').first().setInputFiles(ctx.pdf).catch(e => d.warn(`upload: ${e.message.split('\n')[0]}`));
                    await sleep(3200);
                    await d.spotText(ctx.pdfName, { minW: 300, minH: 30, exact: false });
                },
            },
            {
                id: 'port-6', say: 'Dated notes capture board meetings, updates and decisions, so the history of every investment lives in one place.',
                act: async (d) => {
                    d.unspot();
                    await d.scrollTo('Total Invested', { within: 'auto', offset: 200, ms: 1200 });
                    await d.spot(d.page.getByRole('button', { name: /Notes/ }).last(), { pad: 6 });
                    await d.hover(d.page.getByRole('button', { name: /Notes/ }).last());
                    await sleep(1200);
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'analytics', num: 'Chapter 5', title: 'Investment Analytics', sub: 'XIRR, MOIC, vintage analysis and team performance',
        beats: [
            {
                id: 'ana-1', lead: 0.5, say: 'Analytics turns the portfolio into decision-ready numbers.',
                act: async (d) => {
                    d.unspot();
                    await d.press('Escape', 500);
                    await d.nav('Analytics');
                    cap(d, 'Investment analytics', 'Portfolio performance through XIRR, MOIC, DPI, TVPI, vintage analysis and team performance.', 9000);
                },
            },
            {
                id: 'ana-2', say: 'Total invested, unrealised value and realised returns sit alongside the headline measures of performance.',
                act: async (d) => { await d.spotText('Total Invested', { minW: 1500, minH: 90, exact: false }); },
            },
            {
                id: 'ana-3', say: 'Portfolio XIRR is the annualised return. Unlike a simple average, it accounts for exactly when capital went in and when it came back.',
                act: async (d) => {
                    await d.scrollTo('Returns Dashboard', { offset: 40, ms: 1200 });
                    await d.spotText('Portfolio XIRR', { minW: 330, minH: 110, exact: true, nth: 1 });
                },
            },
            {
                id: 'ana-4', say: 'MOIC, the multiple on invested capital, shows how many times its original investment the portfolio is now worth. DPI measures the cash actually returned so far, and TVPI adds realised and unrealised value together.',
                act: async (d) => {
                    await sleep(2400);
                    await d.spotText('Blended MOIC', { minW: 330, minH: 110, exact: true, nth: 1 });
                    await sleep(3200);
                    await d.spotText('DPI', { minW: 330, minH: 110, exact: true });
                    await sleep(2600);
                    await d.spotText('TVPI', { minW: 330, minH: 110, exact: true });
                },
            },
            {
                id: 'ana-5', say: 'Vintage analysis groups investments by the year they were made, so each cohort can be judged on its own terms, by multiple and by value.',
                act: async (d) => {
                    d.unspot();
                    await d.scrollTo('MOIC by Vintage Year', { offset: 60, ms: 1400 });
                    await d.spotText('MOIC by Vintage Year', { minW: 700, minH: 300 });
                    await sleep(2500);
                    d.unspot();
                    await d.scrollTo('Vintage Year Analysis', { offset: 60, ms: 2200 });
                    await d.spotText('Vintage Year Analysis', { minW: 1500, minH: 300 });
                },
            },
            {
                id: 'ana-6', say: 'Follow-on statistics show how often the firm has backed its companies again, and how much capital that has taken.',
                act: async (d) => { d.unspot(); await d.scrollTo('Follow-on Statistics', { offset: 40, ms: 1800 }); await d.spotText('Follow-on Statistics', { minW: 1500, minH: 150 }); },
            },
            {
                id: 'ana-7', say: 'Portfolio health flags what needs attention: companies held for a long time without much progress, and investments currently valued below cost.',
                act: async (d) => {
                    d.unspot();
                    await d.scrollTo('Portfolio Health Indicators', { offset: 40, ms: 1200 });
                    await d.spotText('Portfolio Health Indicators', { minW: 1500, minH: 250 });
                    await sleep(3500);
                    d.unspot();
                    await d.scrollTo('Portfolio Value Over Time', { offset: 40, ms: 1600 });
                },
            },
            {
                id: 'ana-8', say: 'Further down, capital is broken out by industry, by stage, by investing entity, by instrument and by geography.',
                act: async (d) => {
                    for (const t of ['Investment by Industry', 'Capital by Investment Entity', 'Capital by Instrument', 'Geographic Distribution']) {
                        await d.scrollTo(t, { offset: 50, ms: 1500 });
                        await sleep(900);
                    }
                },
            },
            {
                id: 'ana-9', say: 'And Team Performance credits each source of deal flow with the deals it brought in, the capital invested and the average multiple, showing which relationships are really paying off.',
                act: async (d) => {
                    await d.scrollTo('Top Investments by Amount', { offset: 50, ms: 1800 });
                    await sleep(1600);
                    await d.scrollTo('Team Performance', { offset: 80, ms: 1400 });
                    await d.spotText('Team Performance', { minW: 1500, minH: 180 });
                },
            },
            {
                id: 'ana-10', say: 'Every figure responds to the filters at the top. Narrowing the view to a single sector recalculates the returns for just those companies.',
                act: async (d, ctx) => {
                    d.unspot();
                    await d.scrollTo(0, { ms: 1800 });
                    const sector = d.page.locator('select').nth(1);
                    await d.hover(sector);
                    await d.doc('ripple', d.cursor.x, d.cursor.y);
                    await sector.selectOption({ label: ctx.sector }).catch(e => d.warn(`sector: ${e.message.split('\n')[0]}`));
                    await sleep(900);
                    await d.spotText('Total Invested', { minW: 1500, minH: 90, exact: false });
                    await sleep(2600);
                    d.unspot();
                    await d.click(d.page.getByText('Reset', { exact: true }).first(), { after: 600 });
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'pipeline', num: 'Chapter 6', title: 'Pipeline Analytics', sub: 'Conversion, velocity and bottlenecks',
        beats: [
            {
                id: 'pipe-1', lead: 0.5, say: 'Pipeline Analytics looks at the top of the funnel: how many deals are active, how many became investments, and how many were declined.',
                act: async (d) => {
                    await d.nav('Pipeline Analytics');
                    cap(d, 'Pipeline analytics', 'Conversion at every stage, time spent per stage, and early warning of bottlenecks.');
                    await d.spotText('Active Pipeline', { minW: 1500, minH: 90, exact: false });
                },
            },
            {
                id: 'pipe-2', say: 'The conversion funnel shows how deals progress through each stage, and the average time spent at every step is measured, with an automatic warning wherever a stage is becoming a bottleneck.',
                act: async (d) => {
                    await d.spotText('Conversion Funnel', { minW: 700, minH: 250 });
                    await sleep(3200);
                    await d.spotText('Avg. Time Per Stage (days)', { minW: 700, minH: 250 });
                },
            },
            {
                id: 'pipe-3', say: 'The last seven days of additions, stage moves and rejections, together with a thirty-day activity chart, show the team\'s momentum at a glance.',
                act: async (d) => {
                    d.unspot();
                    await d.spotText('Stage Moves (7d)', { minW: 1500, minH: 80, exact: false });
                    await sleep(2400);
                    d.unspot();
                    await d.scrollTo('Pipeline Activity (Last 30 Days)', { offset: 60, ms: 1600 });
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'ai', num: 'Chapter 7', title: 'AI & Email Intelligence', sub: 'Analysis at every stage, and a pipeline that fills itself',
        beats: [
            {
                id: 'ai-1', lead: 0.5, say: 'XYZ Capital builds AI assistance into every stage of the process, powered by Google\'s Gemini models.',
                act: async (d) => {
                    cap(d, 'AI-powered analysis', 'A quick summary, deck analysis, KPI benchmarks, call analysis, a filter brief and an IC memo.');
                    await d.spotText('Powered by Gemini API', { minW: 1500, minH: 80, exact: false });
                },
            },
            {
                id: 'ai-2', say: 'A quick summary at Thesis Check. Full deck analysis and KPI benchmarking at screening. Call transcript analysis after the intro call. And an automatically drafted filter brief and investment committee memo for the partners.',
                act: async (d) => {
                    for (const [t, wait] of [['Quick Summary', 1500], ['Full Deck Analysis', 1300], ['KPI Benchmarking', 1500], ['Call Transcript Analysis', 1800], ['Filter Brief', 1500], ['IC Memo', 1500]]) {
                        await d.spotText(t, { minW: 280, minH: 120 });
                        await d.hover(d.page.getByText(t, { exact: true }).first(), { ms: 500 });
                        await sleep(wait);
                    }
                },
            },
            {
                id: 'ai-3', say: 'These run from the AI Analysis tab on each company. This demonstration environment has no Gemini key configured, so we show where the analysis lives rather than running it.',
                act: async (d, ctx) => {
                    d.unspot();
                    await d.nav('Deal Flow');
                    await d.click(d.page.locator('.kanban-card-name').first(), { after: 1000 });
                    await d.click(d.page.getByText('AI Analysis', { exact: true }).first(), { after: 700 });
                    await d.spot(d.page.getByRole('button', { name: /Analyze Deck \/ Summary/ }).first(), { pad: 8 });
                    d.note('Demo environment: <b>no Gemini API key configured</b> — AI analysis is shown, not run.');
                },
            },
            {
                id: 'ai-4', lead: 0.5, say: 'The Email Workspace connects each team member\'s own Gmail. Once connected, incoming pitches are recognised, their decks are extracted, and new companies are created in the pipeline automatically, with a personal pitch-deck report each morning.',
                act: async (d) => {
                    d.unspot(); d.hideNote();
                    await d.press('Escape', 500);
                    await d.nav('Email Workspace');
                    cap(d, 'AI-powered email intelligence', 'Pitches recognised in Gmail, decks extracted, and companies created in the pipeline automatically.', 9000);
                },
            },
            {
                id: 'ai-5', say: 'Gmail access is granted person by person, through Google. This demo has no connected mailbox, so the workspace waits at its connect step.',
                act: async (d) => {
                    await d.spot(d.page.getByRole('button', { name: /Connect Google Account/ }).first(), { pad: 10 });
                    await d.hover(d.page.getByRole('button', { name: /Connect Google Account/ }).first());
                    d.note('Demo environment: <b>no Gmail account connected</b>.');
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'news', num: 'Chapter 8', title: 'News & PR Monitoring', sub: 'Coverage of every company, tagged and scored',
        beats: [
            {
                id: 'news-1', lead: 0.5, say: 'News monitoring follows the firm\'s companies, collecting fresh coverage and tagging it as funding, product, leadership, partnerships and more, with a positive or negative signal for each story.',
                act: async (d) => {
                    d.unspot(); d.hideNote();
                    await d.nav('News', 2200);
                    await d.page.addStyleTag({ content: '.page-content > div:nth-child(3) { filter: blur(9px); }' }).catch(() => {});
                    cap(d, 'News & PR monitoring', 'Coverage for every company — categorised, and scored positive or negative.');
                    await d.spotAll(d.page.locator('.page-content > div:nth-child(1), .page-content > div:nth-child(2)'), { pad: 8 });
                },
            },
            {
                id: 'news-2', say: 'Because the companies in this demo are fictional, the headlines it finds belong to unrelated real businesses, so they are blurred here.',
                act: async (d) => {
                    d.unspot();
                    d.note('Headlines blurred: <b>demo company names match unrelated real-world companies</b>.');
                    await d.scrollTo(500, { ms: 2500 });
                    await d.scrollTo(0, { ms: 1500 });
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'legal', num: 'Chapter 9', title: 'Legal Management', sub: 'Documents, investor rights and deadlines',
        beats: [
            {
                id: 'legal-1', lead: 0.5, say: 'Legal keeps the paperwork behind every investment under control.',
                act: async (d) => {
                    d.hideNote();
                    await d.nav('Legal');
                    cap(d, 'Legal management', 'Every document, investor right and legal deadline across the portfolio.');
                },
            },
            {
                id: 'legal-2', say: 'At a glance: documents still pending, critical legal actions, deadlines in the next thirty days, missing key documents, and investor rights that need attention.',
                act: async (d) => { await d.spotText('Documents Pending', { minW: 1500, minH: 70, exact: false }); },
            },
            {
                id: 'legal-3', say: 'Opening a company shows its document checklist, from the term sheet and the subscription and shareholders\' agreements to share certificates and the cap table, each with its status, date and version.',
                act: async (d, ctx) => {
                    d.unspot();
                    await d.click(d.page.locator('table tbody tr', { hasText: ctx.portfolio.name }).first().locator('td').first(), { after: 1400 });
                    await d.spotText('Documents', { minW: 700, minH: 400, exact: true });
                },
            },
            {
                id: 'legal-4', say: 'Below it, investor rights such as board seats, information rights, anti-dilution and pre-emption are checked automatically against the firm\'s current shareholding.',
                act: async (d) => {
                    d.unspot();
                    await d.scrollTo('Investor rights', { within: 'auto', offset: 40, ms: 1800 });
                    await d.spotText('Investor rights', { minW: 700, minH: 300, exact: true });
                },
            },
            {
                id: 'legal-5', say: 'Legal actions carry an owner, a priority and a due date. And Closing Stages follows each investment from term sheet review, through negotiation, approval, signing and payment, to the share certificate.',
                act: async (d) => {
                    d.unspot();
                    await d.press('Escape', 500);
                    await d.click(d.page.locator('button[aria-label="Close"], button:has(svg.lucide-x)').first(), { after: 600 }).catch(() => {});
                    await d.spotText('Legal actions & deadlines', { minW: 1500, minH: 200, exact: false });
                    await sleep(2600);
                    d.unspot();
                    await d.click(d.page.getByText('Closing Stages', { exact: true }).first(), { after: 1300 });
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'fund', num: 'Chapter 10', title: 'Fund Operations', sub: 'The firm\'s own books, and the funds it backs',
        beats: [
            {
                id: 'fund-1', lead: 0.5, say: 'The Fund module covers the firm\'s own finances, built directly from its bank ledger.',
                act: async (d) => {
                    await d.nav('Fund');
                    cap(d, 'Fund operations', 'Balances, inflows and outflows — every figure traceable to its bank transactions.');
                },
            },
            {
                id: 'fund-2', say: 'Cash balances, invested capital, realisations and the net fund position, with every figure traceable to the transactions behind it.',
                act: async (d) => { await d.spotText('Total Cash Balance', { minW: 1500, minH: 70, exact: false }); },
            },
            {
                id: 'fund-3', say: 'Inflows and outflows are categorised automatically, and the year-on-year table shows how the fund\'s position has moved.',
                act: async (d) => {
                    await d.spotText('Inflow & outflow composition', { minW: 1500, minH: 250, exact: false });
                    await sleep(2600);
                    await d.spotText('Year on year', { minW: 1500, minH: 120, exact: false });
                },
            },
            {
                id: 'fund-4', say: 'A single master workbook can be uploaded: bank statements, investments, exits and adjustments are each recognised from their own headings. Mapping rules let the team correct how any transaction is classified.',
                act: async (d) => {
                    d.unspot();
                    await d.click(d.page.getByText('Data upload', { exact: true }).first(), { after: 2600 });
                    await d.click(d.page.getByText('Settings & mapping', { exact: true }).first(), { after: 2200 });
                    await d.click(d.page.getByText('Overview & balances', { exact: true }).first(), { after: 500 });
                },
            },
            {
                id: 'fund-5', lead: 0.5, say: 'Syndicate Investments tracks the firm\'s commitments to other funds: the capital committed, what has been drawn down, what is still to be called, and the latest NAV, with the gain and multiple for each fund.',
                act: async (d) => {
                    await d.nav('Syndicate Investments');
                    cap(d, 'Syndicate investments', 'Commitments, drawdowns, uncalled capital and NAV for every fund the firm backs.');
                    await d.spotText('Committed', { minW: 1500, minH: 80, exact: false });
                    await sleep(2400);
                    d.unspot();
                    await d.click(d.page.locator('button:has(svg.lucide-chevron-down)').first(), { after: 1200 });
                },
            },
            {
                id: 'fund-6', say: 'Each commitment expands into its drawdown schedule and NAV history.',
                act: async (d) => { await sleep(2600); },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'admin', num: 'Chapter 11', title: 'Team, Access & Audit', sub: 'Who can see what, and a record of every change',
        beats: [
            {
                id: 'admin-1', lead: 0.5, say: 'Administration gives partners a firm-wide view: total companies, pipeline value, the average time in the pipeline, and the workload of every team member.',
                act: async (d) => {
                    await d.nav('Admin');
                    cap(d, 'Team & access management', 'Invite members and decide, page by page, what each person can see.');
                    await d.spotText('Team Overview', { minW: 700, minH: 250, exact: false });
                },
            },
            {
                id: 'admin-2', say: 'Team members are invited by email, and access is controlled page by page. An analyst might see the dashboard, deal flow, contacts and email, while partners and admins see the full platform.',
                act: async (d) => {
                    d.unspot();
                    await d.click(d.page.getByText('Team', { exact: true }).first(), { after: 900 });
                    await d.click(d.page.getByRole('button', { name: /Invite Member/ }).first(), { after: 900 });
                    await d.spotText('Page Permissions', { minW: 1400, minH: 60, exact: false });
                },
            },
            {
                id: 'admin-3', say: 'Invitations are recorded on the server, so only invited addresses can ever register.',
                act: async (d) => {
                    await sleep(1200);
                    d.unspot();
                    await d.click(d.page.getByRole('button', { name: /^Cancel$/ }).first(), { after: 600 });
                },
            },
            {
                id: 'admin-4', lead: 0.5, say: 'Every change is recorded in the audit trail: who made it, when, and exactly what changed, including the stage move we made a few minutes ago.',
                act: async (d) => {
                    await d.nav('Audit Trail');
                    cap(d, 'Audit trail', 'Every change — who, when and what — searchable and exportable.');
                    await d.spotText('Stage Move', { minW: 1500, minH: 40, exact: true, pad: 4 }); // the newest move — the one made on camera
                },
            },
            {
                id: 'admin-5', say: 'It can be searched, filtered by action or by person, and exported for compliance.',
                act: async (d) => {
                    d.unspot();
                    const who = d.page.locator('select').nth(1);
                    await d.hover(who);
                    await d.doc('ripple', d.cursor.x, d.cursor.y);
                    await who.selectOption({ index: 1 }).catch(() => {});
                    await sleep(1800);
                    await who.selectOption({ index: 0 }).catch(() => {});
                    await d.hover(d.page.getByText('Export CSV', { exact: false }).first());
                },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'settings', num: 'Chapter 12', title: 'Platform Configuration', sub: 'The platform adapts to the firm',
        beats: [
            {
                id: 'set-1', lead: 0.5, say: 'Finally, the platform adapts to the firm, not the other way round. Pipeline stages can be renamed, described and reordered to mirror the firm\'s own process.',
                act: async (d) => {
                    await d.nav('Settings');
                    cap(d, 'Platform configuration', 'Stages, industries, rejection reasons, deal sources and team — all the firm\'s own.');
                    await d.spotText('Pipeline Stages', { minW: 1200, minH: 300, exact: true, nth: 1 });
                },
            },
            {
                id: 'set-2', say: 'Industries, rejection reasons and deal sources are all the firm\'s own lists, so every report speaks its language.',
                act: async (d) => {
                    d.unspot();
                    for (const t of ['Industries', 'Rejection Reasons', 'Deal Sources']) await d.click(d.page.getByText(t, { exact: true }).first(), { after: 1300 });
                },
            },
            {
                id: 'set-3', say: 'And team members, with their roles, are managed in the same place.',
                act: async (d) => { await d.click(d.page.getByText('Team Members', { exact: true }).first(), { after: 1200 }); },
            },
        ],
    },
    // ─────────────────────────────────────────────────────────────────
    {
        id: 'outro', num: 'Conclusion', title: 'One platform. Every stage.', sub: 'From first pitch to final exit',
        beats: [
            {
                id: 'out-1', lead: 0.5, say: 'From the first pitch to the final exit, XYZ Capital keeps the whole investment lifecycle in one secure place.',
                act: async (d) => { await d.nav('Dashboard'); },
            },
            { id: 'out-2', say: 'A live pipeline the whole team works from. A portfolio record with returns calculated for you. Legal and fund operations under control. And analytics that show what is really working.' },
            { id: 'out-3', say: 'Each firm runs in its own private, isolated environment, with its own data, its own users and its own branding.' },
            {
                id: 'out-4', say: 'XYZ Capital. Capital for category creators.',
                act: async (d) => { await d.card({ title: 'XYZ Capital', sub: 'Capital for category creators', center: true }); },
                pad: 3500,
            },
        ],
    },
];

export const ALL_BEATS = CHAPTERS.flatMap(c => c.beats.map(b => ({ ...b, chapter: c.id })));
