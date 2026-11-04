// Phase 3: the take. Plays the storyboard against the running app and
// records it. Every beat lasts as long as its narration (measured by tts.mjs).
//   node record.mjs              the real take → _build/take/
//   node record.mjs --rehearsal  every action, fast, no capture, no data changes
import fs from 'node:fs';
import path from 'node:path';
import { launch, BASE, FIRM_DIR, sessionCookies } from './lib/session.mjs';
import { Director, sleep } from './lib/director.mjs';
const SHORT = process.env.STORY === 'short';
const { CHAPTERS } = await import(SHORT ? './storyboard-short.mjs' : './storyboard.mjs');

const REHEARSAL = process.argv.includes('--rehearsal');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const FROM = arg('--from'), TO = arg('--to');
const ROOT = new URL('../_build/', import.meta.url).pathname;
const OUT = path.join(ROOT, (REHEARSAL ? 'rehearsal' : 'take') + (SHORT ? '-short' : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, SHORT ? 'audio-short' : 'audio', 'manifest.json'), 'utf8'));

// ─── What to demonstrate, chosen from the demo data itself ────────────────
const env = Object.fromEntries(fs.readFileSync(path.join(FIRM_DIR, '.env.local'), 'utf8').split('\n')
    .filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const rest = async (q) => (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${q}`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
})).json();

const stages = await rest('pipeline_stages?select=id,name');
const thesis = stages.find(s => s.name === 'Thesis Check').id;
const candidates = await rest(`companies?select=id,company_name,priority_level&pipeline_stage_id=eq.${thesis}&terminal_status=is.null&board=eq.dealflow&order=created_at.desc`);
const followOns = await rest('portfolio_follow_ons?select=company_id');
const portfolio = await rest('companies?select=id,company_name,industry_id,portfolio_status&terminal_status=eq.Portfolio');
const industries = await rest('industries?select=id,name');
const withRounds = portfolio.filter(p => p.portfolio_status === 'Active' && followOns.some(f => f.company_id === p.id));
const pick = withRounds[0] || portfolio[0];
const bySector = {};
for (const p of portfolio) { const n = industries.find(i => i.id === p.industry_id)?.name; if (n) bySector[n] = (bySector[n] || 0) + 1; }
const sector = Object.entries(bySector).sort((a, b) => b[1] - a[1])[0]?.[0];

const pdfName = 'Q3 2026 Board Update';
const pdfPath = path.join(ROOT, 'assets', `${pdfName}.pdf`);
fs.mkdirSync(path.dirname(pdfPath), { recursive: true });
fs.writeFileSync(pdfPath, demoPdf(`${pick.company_name} — Q3 2026 Board Update`, 'Demonstration document for the platform walkthrough (XYZ Capital demo workspace).'));

const ctx = {
    rehearsal: REHEARSAL,
    move: { name: (candidates.find(c => c.priority_level === 'High') || candidates[0]).company_name },
    portfolio: { name: pick.company_name },
    searchTerm: pick.company_name.split(' ')[0],
    adminName: 'Rhea Kapoor',
    sector, pdf: pdfPath, pdfName,
};
console.log('targets:', JSON.stringify({ move: ctx.move.name, portfolio: ctx.portfolio.name, sector, search: ctx.searchTerm }));

// ─── Browser ──────────────────────────────────────────────────────────
const { browser, context } = await launch();
await context.addInitScript({ path: new URL('./lib/overlay.js', import.meta.url).pathname });
await context.addInitScript(() => {
    // The login page's "local demo sign-in" box exists only in this demo copy; production has Google only.
    const hide = () => document.querySelectorAll('form').forEach(f => { if (f.textContent.includes('Local demo sign-in')) f.style.display = 'none'; });
    new MutationObserver(hide).observe(document, { subtree: true, childList: true });
});
const page = await context.newPage();
const d = new Director(page, { outDir: OUT });
d.base = BASE;

// Warm every route so nothing is caught compiling.
for (const p of ['/', '/dealflow', '/fund-house', '/contacts', '/portfolio', '/analytics', '/pipeline-analytics', '/ai', '/emails', '/news', '/legal', '/fund', '/fund-investments', '/admin', '/audit-trail', '/settings']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
}

// The long film opens signed out on the login page; the short one on the dashboard.
if (!SHORT) await context.clearCookies();
await page.goto(BASE + (SHORT ? '/' : '/login'), { waitUntil: 'networkidle' });
await sleep(800);
await d.doc('card', { num: 'Product walkthrough', title: 'Venture capital platform', sub: 'Shown with the demo workspace of XYZ Capital, a firm using the platform', logo: false, center: true });
await sleep(1200);
if (!REHEARSAL) await d.startCapture();
await sleep(REHEARSAL ? 300 : (SHORT ? 2000 : 3800));

let started = !FROM;
for (const ch of CHAPTERS) {
    if (ch.id === FROM) started = true;
    if (!started) continue;
    if (FROM && ch.id === FROM && ch.id !== 'intro' && ch.id !== 'dashboard') {
        // Jumping in mid-film (rehearsal of one part): sign in and start from that chapter's page.
        await context.addCookies(await sessionCookies());
        await page.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {});
    }
    console.log(`▸ ${ch.num}: ${ch.title}`);
    d.mark('chapter', { id: ch.id, num: ch.num, title: ch.title });
    if (!ch.opening) {
        const card = { num: ch.num, title: ch.title, sub: ch.sub };
        await d.card(card);
        if (ch.id === 'dashboard') {
            // Sign in behind the card: the session cookie, then the dashboard.
            await context.addCookies(await sessionCookies());
            await d.gotoBehindCard(BASE + '/', card);
        }
        if (ch.id === 'ai') await d.gotoBehindCard(BASE + '/ai', card);
        await sleep(REHEARSAL ? 200 : 2300);
        await d.hideCard();
    }
    for (const b of ch.beats) {
        const clip = manifest.clips[b.id];
        const dur = REHEARSAL ? 0 : (clip?.duration ?? 0);
        const lead = REHEARSAL ? 0 : (b.lead ?? 0);
        d.beat = b.id;
        const t0 = Date.now();
        d.mark('beat', { id: b.id, chapter: ch.id, audio: clip ? { file: clip.file, start: t0 / 1000 + lead, duration: clip.duration } : null });
        const act = b.act ? b.act(d, ctx).catch(e => d.warn(`${b.id}: ${e.message.split('\n')[0]}`)) : Promise.resolve();
        await Promise.all([act, sleep(lead * 1000 + dur * 1000 + (REHEARSAL ? 0 : (b.pad ?? 550)))]);
        const over = (Date.now() - t0) / 1000 - lead - dur;
        if (!REHEARSAL && over > 2.5) console.log(`    · ${b.id}: actions ran ${over.toFixed(1)}s past the narration`);
    }
    if (ch.id === TO) break;
}

if (!REHEARSAL) await d.stopCapture();
else fs.writeFileSync(path.join(OUT, 'warnings.json'), JSON.stringify(d.warnings, null, 2));
console.log(`\n${d.warnings.length} warning(s)${REHEARSAL ? '' : ` · ${d.frames.length} frames captured`}`);
await browser.close();

/** A tiny, valid one-page PDF — the demo document uploaded on camera. */
function demoPdf(title, line) {
    const esc = (s) => s.replace(/[\\()]/g, m => '\\' + m).replace(/[^\x20-\x7e]/g, '-');
    const content = `BT /F1 24 Tf 72 720 Td (${esc(title)}) Tj ET\nBT /F1 12 Tf 72 690 Td (${esc(line)}) Tj ET\nBT /F1 12 Tf 72 660 Td (Revenue, runway and hiring update for the quarter.) Tj ET`;
    const objs = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    let out = '%PDF-1.4\n';
    const offsets = [];
    objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return out;
}
