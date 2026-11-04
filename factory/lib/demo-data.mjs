// Demo data for a firm: a believable, entirely fictional book of business so
// every page of the platform has something on it — pipeline, rejections,
// portfolio and follow-ons, Fund House, notes, scores, activity, legal, debt,
// LP fund investments, the bank ledger and the fund dashboard.
//
// Everything is invented: startups, founders, team, sources, funds, figures.
// It is generated per firm from a seed derived from the firm's slug, so two
// firms get different companies and numbers, and re-running is idempotent.
//
// It is written through the firm's OWN Supabase REST API with its own
// service key, and every row's id starts with DEMO_PREFIX, so `--remove`
// deletes exactly the demo data and nothing a person entered.

import { createHash, randomBytes } from 'node:crypto';

export const DEMO_PREFIX = 'de11de00';
const RANGE = { gte: `${DEMO_PREFIX}-0000-0000-0000-000000000000`, lte: `${DEMO_PREFIX}-ffff-ffff-ffff-ffffffffffff` };

// ─── Deterministic randomness ───────────────────────────────────────────

export function demoId(slug, key) {
    const h = createHash('sha256').update(`${slug}:${key}`).digest('hex');
    return `${DEMO_PREFIX}-${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}-${h.slice(12, 24)}`;
}

function rng(seedText) {
    let a = parseInt(createHash('sha256').update(seedText).digest('hex').slice(0, 8), 16);
    const next = () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
        next,
        int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
        pick: (arr) => arr[Math.floor(next() * arr.length)],
        shuffle: (arr) => { const a2 = [...arr]; for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; },
        chance: (p) => next() < p,
    };
}

const CR = 10_000_000; // ₹1 crore
const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const fy = (dateStr) => { const d = new Date(`${dateStr}T00:00:00Z`); const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const slugOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

// ─── The fictional world ────────────────────────────────────────────────

const STARTUPS = [
    ['Kestrel Robotics', 'Hardware', 'warehouse picking robots', 'mid-size 3PLs'],
    ['Tidewater AI', 'AI', 'an AI copilot for insurance claims', 'general insurers'],
    ['Quantile Labs', 'Data & Analytics', 'a metrics layer for D2C brands', 'online retailers'],
    ['Saffron Health', 'Healthcare', 'tele-consults for tier-2 cities', 'families outside metros'],
    ['Ledgerline', 'FinTech', 'automated GST reconciliation', 'SMEs'],
    ['Verdant Grid', 'Climate', 'rooftop solar financing', 'housing societies'],
    ['Monsoon Mobility', 'Operations', 'EV fleet management software', 'last-mile operators'],
    ['Brightloom', 'Consumer', 'a kids-learning subscription box', 'urban parents'],
    ['Cobalt Shield', 'Security', 'cloud posture monitoring', 'mid-market SaaS'],
    ['Fernhill Foods', 'Consumer', 'clean-label packaged snacks', 'modern trade'],
    ['Orbitwise', 'Infrastructure', 'satellite ground-station as a service', 'NewSpace startups'],
    ['Pinecrest Analytics', 'Data & Analytics', 'demand forecasting for pharmacies', 'pharmacy chains'],
    ['Rivulet Water', 'Climate', 'smart water metering', 'municipal utilities'],
    ['Stackforge', 'Developer Tools', 'preview environments for every pull request', 'engineering teams'],
    ['Tessera Pay', 'FinTech', 'UPI-first B2B payments', 'distributors'],
    ['Vellum Legal', 'Legal', 'contract review automation', 'in-house legal teams'],
    ['Wayfarer Logistics', 'Marketplace', 'a freight marketplace for part-truck loads', 'shippers'],
    ['Arclight Diagnostics', 'Healthcare', 'AI-assisted retinal screening', 'eye hospitals'],
    ['Bluefin Payments', 'FinTech', 'cross-border payouts', 'export SMEs'],
    ['Dawnline Agritech', 'Marketplace', 'farm-gate procurement', 'FPOs and processors'],
    ['Granite Infra', 'Infrastructure', 'construction project controls', 'EPC contractors'],
    ['Harbor HR', 'Productivity', 'frontline workforce scheduling', 'retail chains'],
    ['Indigo Learn', 'Consumer', 'vernacular upskilling courses', 'first-job seekers'],
    ['Juniper Care', 'Healthcare', 'elder-care at home', 'NRI families'],
    ['Lattice Ops', 'Operations', 'procurement automation', 'manufacturers'],
    ['Nimbus Devtools', 'Developer Tools', 'API testing in CI', 'platform teams'],
    ['Opal Insure', 'FinTech', 'embedded gadget insurance', 'e-commerce sellers'],
    ['Quill Docs', 'Productivity', 'AI meeting notes for Indian languages', 'sales teams'],
    ['Solace Minds', 'Healthcare', 'workplace mental-health programs', 'HR teams'],
    ['Upland Drones', 'Defense', 'drone-based perimeter surveillance', 'industrial sites'],
    ['Vantage Retail', 'GTM', 'retail execution software', 'FMCG field teams'],
    ['Willow Wealth', 'FinTech', 'goal-based investing', 'salaried millennials'],
    ['Aster Space', 'Hardware', 'small-satellite propulsion', 'satellite makers'],
    ['Clover Commerce', 'GTM', 'WhatsApp storefronts', 'kirana stores'],
    ['Driftwood Travel', 'Consumer', 'curated domestic trips', 'young professionals'],
    ['Finch Freight', 'Operations', 'cold-chain visibility', 'dairy and pharma'],
    ['Halcyon Bio', 'Healthcare', 'rapid TB diagnostics', 'public health programs'],
    ['Keystone Credit', 'FinTech', 'invoice discounting', 'MSME suppliers'],
    ['Mosaic Studio', 'AI', 'generative design for packaging', 'consumer brands'],
    ['Northwind Robotics', 'Hardware', 'solar-panel cleaning robots', 'utility-scale solar'],
];

// Names are invented per firm from these stems, so two firms' demo books do
// not show the same companies (which would read as shared data).
const STEMS = [
    'Kestrel', 'Tidewater', 'Quantile', 'Saffron', 'Ledgerline', 'Verdant', 'Monsoon', 'Brightloom', 'Cobalt', 'Fernhill',
    'Orbitwise', 'Pinecrest', 'Rivulet', 'Stackforge', 'Tessera', 'Vellum', 'Wayfarer', 'Arclight', 'Bluefin', 'Dawnline',
    'Granite', 'Harbor', 'Indigo', 'Juniper', 'Lattice', 'Nimbus', 'Opal', 'Quill', 'Solace', 'Upland', 'Vantage', 'Willow',
    'Aster', 'Clover', 'Driftwood', 'Finch', 'Halcyon', 'Keystone', 'Mosaic', 'Northwind', 'Amberly', 'Banyan', 'Cardamom',
    'Deodar', 'Ember', 'Falcon', 'Garnet', 'Hibiscus', 'Ivory', 'Jacaranda', 'Kaveri', 'Lotus', 'Mango', 'Neem', 'Onyx',
    'Peacock', 'Quartz', 'Rosewood', 'Sandal', 'Teak', 'Umber', 'Vetiver', 'Wisteria', 'Yarrow', 'Zircon', 'Alder', 'Birch',
    'Cypress', 'Dune', 'Estuary', 'Fjord', 'Glacier', 'Heron', 'Ibis', 'Jasper', 'Kite', 'Lagoon', 'Meadow', 'Nectar',
    'Oriole', 'Prism', 'Quasar', 'Raven', 'Sierra', 'Tundra', 'Unity', 'Vesper', 'Wren', 'Xenon', 'Zenith', 'Atlas',
    'Beacon', 'Cascade', 'Delta', 'Echo', 'Flint', 'Grove', 'Helix', 'Inlet', 'Jade', 'Kinetic', 'Lumen', 'Mirth',
    'Nova', 'Orchid', 'Pebble', 'Ridge', 'Summit', 'Tangent', 'Uplift', 'Vertex', 'Waypoint', 'Yonder', 'Zest',
];
const ENDINGS = {
    AI: ['AI', 'Labs', 'Intelligence'], FinTech: ['Pay', 'Finance', 'Credit', 'Money'], Healthcare: ['Health', 'Care', 'Diagnostics', 'Bio'],
    Climate: ['Energy', 'Grid', 'Climate'], Hardware: ['Robotics', 'Systems', 'Devices'], Consumer: ['Foods', 'Living', 'Kids', 'Studio'],
    Security: ['Shield', 'Secure', 'Guard'], Infrastructure: ['Infra', 'Works', 'Space'], 'Data & Analytics': ['Analytics', 'Data', 'Insights'],
    'Developer Tools': ['Dev', 'Stack', 'CI'], Legal: ['Legal', 'Law', 'Docs'], Marketplace: ['Market', 'Exchange', 'Bazaar'],
    Operations: ['Ops', 'Fleet', 'Logistics'], Productivity: ['Work', 'Notes', 'HQ'], Defense: ['Drones', 'Defence', 'Aero'], GTM: ['Commerce', 'Retail', 'Reach'],
};

const FIRST = ['Aarav', 'Ananya', 'Rohan', 'Ishita', 'Kabir', 'Meera', 'Arjun', 'Kavya', 'Aditya', 'Tara', 'Rahul', 'Sanya', 'Dev', 'Nisha', 'Karan', 'Pooja', 'Siddharth', 'Riya', 'Vivek', 'Aisha', 'Nikhil', 'Diya', 'Varun', 'Leela'];
const LAST = ['Mehta', 'Iyer', 'Rao', 'Kapoor', 'Sharma', 'Nair', 'Bose', 'Reddy', 'Menon', 'Joshi', 'Das', 'Kulkarni', 'Banerjee', 'Pillai', 'Chawla', 'Sethi', 'Varma', 'Ghosh'];
const CITIES = [['Karnataka', 'Bengaluru'], ['Maharashtra', 'Mumbai'], ['Maharashtra', 'Pune'], ['Delhi', 'New Delhi'], ['Haryana', 'Gurugram'], ['Telangana', 'Hyderabad'], ['Tamil Nadu', 'Chennai'], ['Gujarat', 'Ahmedabad']];
const SOURCES = [
    ['Lakeview Angel Collective', 'Friends & Family'], ['Second Street Ventures', 'VC & PE'], ['Coastal Founders Club', 'Founder Network'],
    ['Peak Lane Partners', 'Investment Banker'], ['Granary Capital', 'VC & PE'], ['Anika Rao (scout)', 'Founder Network'],
];
const LP_FUNDS = ['Horizon Bharat Fund III', 'Monsoon Growth Fund I', 'Lakeshore Climate Fund', 'Banyan Seed Fund II', 'Tamarind Opportunities Fund'];
const FUND_HOUSES = [
    ['Riverbend Capital', 'Riverbend Fund IV', 'Evaluating', '₹750 Cr', '₹10 Cr'],
    ['Cedar Lane Partners', 'Cedar Lane Growth II', 'Diligence', '$120M', '$1M'],
    ['Saltmarsh Ventures', 'Saltmarsh Seed III', 'Committed', '₹300 Cr', '₹5 Cr'],
    ['Highgate Climate', 'Highgate Transition Fund', 'First meeting', '$200M', '—'],
];

const ROUNDS = {
    'Pre-Seed': { raise: [1, 3], pre: [8, 20] },
    'Seed': { raise: [3, 10], pre: [20, 60] },
    'Pre-Series A': { raise: [8, 18], pre: [50, 110] },
    'Series A': { raise: [20, 60], pre: [100, 300] },
};

// ─── Building the rows ──────────────────────────────────────────────────

/**
 * Builds every row, keyed by table, from the firm's config and the lookups
 * already in its database (stages, industries, rejection reasons, and the
 * profiles of the demo team and admins).
 */
export function buildDemoRows(config, lookups, now = Date.now()) {
    const slug = config.firmSlug;
    const org = config.organizationId;
    const r = rng(`demo:${slug}`);
    const id = (key) => demoId(slug, key);
    const rows = {};
    // A fresh stem for every name this firm needs; none is used twice within a firm.
    const stems = r.shuffle(STEMS);
    let nextStem = 0;
    const stem = () => stems[nextStem++ % stems.length];
    const companyName = (industry) => `${stem()} ${r.pick(ENDINGS[industry] || ['Labs'])}`;
    const add = (table, row) => { (rows[table] ||= []).push(row); return row; };

    const stageByName = Object.fromEntries(lookups.stages.map(s => [s.name, s.id]));
    const stageOrder = lookups.stages.map(s => s.name);
    const industryId = (name) => lookups.industries.find(i => i.name === name)?.id ?? lookups.industries[0]?.id ?? null;
    const team = lookups.team;
    const analysts = team.filter(t => t.role === 'analyst');
    const partners = team.filter(t => t.role !== 'analyst');
    const entity = config.investmentEntities[0]?.name || config.firmName;

    // Deal sources: angel groups, funds, a banker and scouts, named for this firm.
    const sourceSpecs = SOURCES.map(([, type], i) => [
        type === 'Founder Network' && i % 2 ? `${r.pick(FIRST)} ${r.pick(LAST)} (scout)`
            : `${stem()} ${({ 'Friends & Family': 'Angel Collective', 'VC & PE': r.pick(['Ventures', 'Capital']), 'Investment Banker': 'Advisors', 'Founder Network': 'Founders Club' })[type]}`,
        type,
    ]);
    const sources = sourceSpecs.map(([name, type], i) => ({ ...add('deal_source_names', { id: id(`source:${i}`), organization_id: org, name, created_at: iso(now - 200 * DAY) }), type }));

    const founder = (startup) => {
        const first = r.pick(FIRST), last = r.pick(LAST);
        return { name: `${first} ${last}`, email: `${first.toLowerCase()}@${slugOf(startup)}.example` };
    };
    const money = (lo, hi) => r.int(lo * 10, hi * 10) * CR / 10;

    const startups = r.shuffle(STARTUPS);
    const plan = [
        ...Array(6).fill(['active', 'Thesis Check']), ...Array(5).fill(['active', 'Initial Screening']),
        ...Array(4).fill(['active', 'Intro Call']), ...Array(3).fill(['active', 'Filter Discussion']),
        ...Array(2).fill(['active', 'Filter IC']), ...Array(2).fill(['active', 'Due Diligence']),
        ...Array(5).fill(['rejected', null]), ...Array(2).fill(['awaiting', null]),
        ...Array(7).fill(['portfolio', null]),
    ];

    // Nothing in a demo book may be dated in the future.
    const latest = now - 2 * 3600_000;
    const past = (ms) => Math.min(ms, latest);

    const companies = [];
    let assignedToAdmin = 0;
    plan.forEach(([kind, stageName], i) => {
        const [, industry, what, whom] = startups[i % startups.length];
        const name = companyName(industry);
        const round = kind === 'portfolio' ? r.pick(['Seed', 'Pre-Series A', 'Series A']) : r.pick(['Pre-Seed', 'Seed', 'Seed', 'Pre-Series A', 'Series A']);
        const band = ROUNDS[round];
        const raise = money(...band.raise);
        const pre = money(...band.pre);
        const f = founder(name);
        const cofounder = r.chance(0.5) ? founder(name) : null;
        const [state, city] = r.pick(CITIES);
        const src = r.pick(sources);
        // A few live deals belong to the firm's admin, so their own dashboard has work on it.
        const admin = lookups.admins?.[0];
        const analyst = admin && kind === 'active' && assignedToAdmin < 4 && i % 3 === 0
            ? (assignedToAdmin++, { id: admin.id, name: admin.email })
            : r.pick(analysts.length ? analysts : team);
        const ageDays = kind === 'portfolio' ? r.int(300, 1400) : r.int(2, 110);
        const created = now - ageDays * DAY;
        const traction = r.pick(['₹40L ARR growing 18% month on month', '12 paying pilots, 3 converting to annual', '1.2L monthly active users', '₹3 Cr GMV last quarter', 'LOIs from 2 top-10 customers', 'break-even on unit economics']);

        const row = {
            id: id(`company:${i}`), organization_id: org, board: 'dealflow',
            company_name: name, founder_name: f.name, founder_email: f.email,
            founders: cofounder ? [f, cofounder] : [f],
            analyst_id: analyst?.id ?? null, company_round: round,
            pipeline_stage_id: stageByName[stageName || r.pick(stageOrder.slice(0, 3))] ?? null,
            priority_level: r.pick(['Low', 'Medium', 'Medium', 'High']),
            deal_source_type: src.type, deal_source_name_id: src.id,
            industry_id: industryId(industry), sub_industry: what,
            share_type: 'Primary', total_fund_raise: raise, valuation: pre,
            custom_tags: ['demo'], hq_location: state, hq_city: city,
            quick_summary: `${name} builds ${what} for ${whom}. Raising ₹${raise / CR} Cr ${round} at ₹${pre / CR} Cr pre-money; ${traction}.`,
            ingestion_source: 'demo-data', created_at: iso(created), updated_at: iso(created + r.int(0, ageDays) * DAY),
            terminal_status: null, is_overdue: false,
        };
        if (kind === 'active' && r.chance(0.2)) { row.sla_deadline = iso(now - r.int(1, 6) * DAY); row.is_overdue = true; }
        else if (kind === 'active') row.sla_deadline = iso(now + r.int(2, 21) * DAY);
        if (kind === 'rejected') row.terminal_status = 'Rejected';
        if (kind === 'awaiting') row.terminal_status = r.pick(['Awaiting Response', 'Blocker']);

        // Its history, in order: stage by stage to where it is now, then (if
        // rejected) the rejection. Squeezed into the past when it would run on.
        const target = stageName ? stageOrder.indexOf(stageName) : (kind === 'portfolio' ? stageOrder.length - 1 : r.int(0, 3));
        const moves = [];
        let t = created;
        for (let s = 1; s <= target; s++) { t += r.int(2, 9) * DAY; moves.push(t); }
        let rejectedAt = null;
        if (kind === 'rejected') { t += r.int(1, 6) * DAY; rejectedAt = t; }
        if (t > latest) {
            const scale = (latest - created) / (t - created);
            const squeeze = (x) => Math.round(created + (x - created) * scale);
            moves.splice(0, moves.length, ...moves.map(squeeze));
            if (rejectedAt) rejectedAt = squeeze(rejectedAt);
        }
        companies.push({ row: add('companies', row), kind, stageName: stageName || null, created, analyst, raise, pre, round, target, moves, rejectedAt });
    });

    // Portfolio: entry economics, follow-ons and health.
    const portfolio = companies.filter(c => c.kind === 'portfolio');
    portfolio.forEach((c, i) => {
        const p = c.row;
        const entryMs = c.created;
        const invest = money(1, 6);
        const post = c.pre + c.raise;
        const sharePrice = r.int(800, 4200);
        const ourShares = Math.round(invest / sharePrice);
        const totalShares = Math.round(post / sharePrice);
        const entryPct = Math.round((invest / post) * 10000) / 100;
        Object.assign(p, {
            terminal_status: 'Portfolio', pipeline_stage_id: stageByName['Due Diligence'] ?? p.pipeline_stage_id,
            initial_investment: invest, entry_valuation: c.pre, entry_pre_money_valuation: c.pre, entry_post_money_valuation: post,
            entry_total_raised: c.raise, entry_ownership: entryPct, share_price: sharePrice, num_shares: ourShares, total_shares: totalShares,
            entry_date: ymd(entryMs), investment_vehicle: i % 4 === 3 ? 'Syndicate' : entity, syndicate_name: i % 4 === 3 ? `${config.shortName} Angels I` : null,
            investment_instrument: r.pick(['CCPS', 'CCPS', 'Common Equity', 'CCD']), portfolio_status: 'Active',
            portfolio_health: r.pick(['Bullish', 'Base', 'Base', 'Bearish']), current_stage: c.round,
        });
        let pct = entryPct;
        let valuation = post;
        let held = ourShares;
        let price = sharePrice;
        const followOns = r.int(0, 2);
        for (let k = 0; k < followOns; k++) {
            const roundName = ['Series A', 'Series B', 'Series C'][Math.min(k + (c.round === 'Series A' ? 1 : 0), 2)];
            const date = entryMs + (k + 1) * r.int(240, 420) * DAY;
            if (date > now) break;
            const roundRaise = money(20, 80);
            const preMoney = Math.round(valuation * (1.6 + r.next() * 1.8));
            const postMoney = preMoney + roundRaise;
            price = Math.round(price * preMoney / valuation);
            const weInvest = r.chance(0.5);
            const ours = weInvest ? money(1, 4) : 0;
            const bought = weInvest ? Math.round(ours / price) : 0;
            held += bought;
            const dilution = Math.round((roundRaise / postMoney) * 10000) / 100;
            pct = Math.round(((pct / 100) * (preMoney / postMoney) + ours / postMoney) * 10000) / 100;
            add('portfolio_follow_ons', {
                id: id(`followon:${i}:${k}`), company_id: p.id, organization_id: org, round_name: roundName, round_date: iso(date),
                total_raised: roundRaise, our_investment: ours || null, did_we_invest: weInvest, round_valuation: postMoney,
                pre_money_valuation: preMoney, post_money_valuation: postMoney, share_price: price, num_shares: bought || null,
                total_shares: Math.round(postMoney / price), dv_total_shares: held, ownership_after: pct, dilution_percent: dilution,
                investment_vehicle: weInvest ? entity : null, investment_type: weInvest ? 'Primary' : null, investment_instrument: weInvest ? 'CCPS' : null,
                investor_names: r.pick(['Granary Capital, Second Street Ventures', 'Riverbend Capital (lead)', 'Cedar Lane Partners, angels', 'Saltmarsh Ventures']),
                notes: 'Demo round.', created_at: iso(date), updated_at: iso(date),
            });
            valuation = postMoney;
            p.current_stage = roundName;
        }
        p.current_ownership = pct;
        p.latest_valuation = valuation;
        if (i === portfolio.length - 1) { // one realised exit
            Object.assign(p, { portfolio_status: 'Exited', exit_value: Math.round(p.initial_investment * (2 + r.next() * 3)), exit_date: iso(now - r.int(30, 200) * DAY), portfolio_health: null });
        }
    });

    // Fund House: funds the team tracks.
    FUND_HOUSES.forEach(([, , stage, size, commitment], i) => {
        const house = `${stem()} ${r.pick(['Capital', 'Partners', 'Ventures'])}`;
        const fund = `${house.split(' ')[0]} ${r.pick(['Growth', 'Seed', 'Opportunities', 'Climate'])} Fund ${['II', 'III', 'IV'][i % 3]}`;
        const f = founder(house);
        add('companies', {
            id: id(`fundhouse:${i}`), organization_id: org, board: 'fund_house', company_name: fund, founder_name: f.name,
            founder_email: f.email, fund_house_name: house, fund_stage: stage, fund_size: size, fund_commitment: commitment,
            company_round: 'Growth Stage', custom_tags: ['demo'], ingestion_source: 'demo-data',
            created_at: iso(now - r.int(20, 160) * DAY), updated_at: iso(now - r.int(1, 15) * DAY),
        });
    });

    // Rejections with structured reasons.
    for (const c of companies.filter(x => x.kind === 'rejected')) {
        const cat = r.pick(lookups.categories);
        const subs = lookups.subReasons.filter(s => s.category_id === cat?.id);
        add('rejection_records', {
            id: id(`rejection:${c.row.id}`), company_id: c.row.id,
            reasons: cat ? [{ categoryId: cat.id, subReasonIds: r.shuffle(subs).slice(0, r.int(1, 2)).map(s => s.id) }] : [],
            rejection_stage_id: stageByName[r.pick(stageOrder.slice(0, 4))] ?? null,
            communication_method: r.pick(['Email', 'Call', 'Email', 'Not Yet Communicated']),
            rejection_email_recipient: c.row.founder_email, rejection_email_sent: r.chance(0.6), created_at: iso(c.rejectedAt),
        });
    }

    // Activity: every company was created, and moved to where it is now.
    for (const c of companies) {
        const by = c.analyst?.id ?? team[0]?.id;
        if (!by) continue;
        add('activity_logs', { id: id(`act:created:${c.row.id}`), company_id: c.row.id, user_id: by, action: 'created', details: `Added ${c.row.company_name} to the pipeline`, created_at: c.row.created_at });
        c.moves.forEach((at, k) => {
            const s = k + 1;
            add('activity_logs', {
                id: id(`act:stage:${c.row.id}:${s}`), company_id: c.row.id, user_id: s > 3 ? (r.pick(partners) ?? team[0]).id : by, action: 'stage_change',
                details: `Moved from ${stageOrder[s - 1]} to ${stageOrder[s]}`, from_stage_id: lookups.stages[s - 1].id, to_stage_id: lookups.stages[s].id,
                created_at: iso(at),
            });
        });
        if (c.rejectedAt) add('activity_logs', { id: id(`act:rejected:${c.row.id}`), company_id: c.row.id, user_id: by, action: 'rejected', details: 'Marked as rejected', created_at: iso(c.rejectedAt) });
    }

    // Discussion, scores and notes.
    const COMMENTS = [
        'Strong founder-market fit; second call booked for next week.', 'Unit economics look thin below ₹2 Cr ARR — ask for cohort data.',
        'Two reference calls done, both very positive.', 'Competitive space; need a sharper wedge story before IC.',
        'Shared the deck with the partners for async review.', 'Customer calls confirm the pain point is real.',
        'Cap table is clean; ESOP pool at 10%.', 'Founder asked for a term sheet by month-end.',
    ];
    companies.filter(c => c.kind !== 'rejected').slice(0, 16).forEach((c, i) => {
        const author = r.pick(team);
        if (author) add('comments', { id: id(`comment:${i}`), company_id: c.row.id, author_id: author.id, text: r.pick(COMMENTS), created_at: iso(past(c.created + r.int(1, 10) * DAY)) });
        add('company_scores', { id: id(`score:ai:${i}`), company_id: c.row.id, scorer_type: 'ai', scorer_id: null, score: r.int(52, 91), created_at: iso(past(c.created + DAY)) });
        if (author) add('company_scores', { id: id(`score:an:${i}`), company_id: c.row.id, scorer_type: 'analyst', scorer_id: author.id, score: r.int(45, 88), created_at: iso(past(c.created + 3 * DAY)) });
    });
    const NOTES = [
        ['Board meeting', 'Board meeting', 'Revenue tracking 8% ahead of plan. Hiring a VP Sales next quarter; burn steady at ~₹60L/month.'],
        ['Quarterly update', 'Update', 'Closed two enterprise logos. Runway 19 months. Asked us for intros to two distributors.'],
        ['Follow-on discussion', 'Investment', 'Company opening a bridge round. Pro-rata available; partners to decide by Friday.'],
        ['Customer reference', 'Diligence', 'Spoke with the ops head of a top customer: renewal likely, expanding to 3 more sites.'],
    ];
    portfolio.forEach((c, i) => {
        for (let k = 0; k < 2; k++) {
            const [title, category, content] = NOTES[(i + k) % NOTES.length];
            const author = r.pick(team);
            add('company_notes', {
                id: id(`note:${i}:${k}`), company_id: c.row.id, organization_id: org, author_id: author?.id ?? null, author_name: author?.name ?? '',
                note_date: ymd(now - r.int(5, 120) * DAY), title, category, content, pinned: k === 0 && i < 2,
                created_at: iso(now - r.int(1, 120) * DAY), updated_at: iso(now - r.int(0, 30) * DAY),
            });
        }
    });

    // Notifications for the firm's admins.
    for (const admin of lookups.admins) {
        companies.filter(c => c.kind === 'active').slice(0, 6).forEach((c, i) => {
            const type = ['new_company', 'stage_change', 'assignment', 'overdue', 'comment', 'stage_change'][i];
            const msg = {
                new_company: `${c.row.company_name} was added to the pipeline`, stage_change: `${c.row.company_name} moved to ${c.stageName}`,
                assignment: `You were assigned ${c.row.company_name}`, overdue: `${c.row.company_name} is past its SLA`, comment: `New comment on ${c.row.company_name}`,
            }[type];
            add('notifications', { id: id(`notif:${admin.id}:${i}`), user_id: admin.id, type, title: type.replace('_', ' ').replace(/^\w/, ch => ch.toUpperCase()), message: msg, company_id: c.row.id, read: i > 2, created_at: iso(now - i * 7 * 3600_000) });
        });
    }

    // Legal tracker for the portfolio.
    const DOCS = ['term_sheet', 'ssa', 'sha', 'share_certificate', 'cap_table', 'founder_kyc', 'financials_mis', 'board_resolutions'];
    const RIGHTS = ['board_seat', 'board_observer', 'information_rights', 'anti_dilution', 'pre_emptive', 'tag_along', 'drag_along', 'liquidation_preference'];
    portfolio.forEach((c, i) => {
        DOCS.forEach((doc, k) => {
            const status = k < 4 ? 'received' : r.pick(['received', 'pending', 'pending', 'na']);
            add('legal_documents', {
                id: id(`legal:${i}:${doc}`), organization_id: org, company_id: c.row.id, doc_type: doc, status,
                doc_date: status === 'received' ? ymd(c.created + r.int(5, 40) * DAY) : null, version: status === 'received' ? 'v1' : '',
                remarks: status === 'pending' ? 'Requested from the company secretary' : '',
            });
        });
        RIGHTS.forEach((right, k) => {
            add('investor_rights', {
                id: id(`right:${i}:${right}`), organization_id: org, company_id: c.row.id, right_key: right,
                status: r.pick(['available', 'available', 'available', 'not_available', 'unknown']),
                threshold_pct: k < 2 ? r.pick([5, 7.5, 10]) : null, condition_text: k < 2 ? 'Falls away below the threshold shareholding' : '',
                document_ref: 'SHA', next_action: '',
            });
        });
    });
    const ACTIONS = [
        ['Collect signed SHA amendment', 'documentation', 'high'], ['File FC-GPR acknowledgement', 'compliance', 'critical'],
        ['Update cap table after ESOP grant', 'transaction', 'medium'], ['Chase audited financials FY25', 'documentation', 'medium'],
        ['Review drag-along notice', 'transaction', 'low'],
    ];
    ACTIONS.forEach(([action, category, priority], i) => {
        const c = portfolio[i % portfolio.length];
        add('legal_actions', {
            id: id(`legalaction:${i}`), organization_id: org, company_id: c?.row.id ?? null, action, category, priority,
            owner: (r.pick(team))?.name ?? '', due_date: ymd(now + r.int(-5, 30) * DAY), status: i === 4 ? 'closed' : 'open', notes: '',
        });
    });

    // A debt facility with its repayment schedule.
    const borrower = portfolio[0];
    if (borrower) {
        const start = now - 200 * DAY;
        const principal = 2 * CR;
        const facility = add('debt_facilities', {
            id: id('debt:0'), organization_id: org, company_id: borrower.row.id, principal, annual_rate: 14, tenure_months: 24,
            frequency: 'Quarterly', repayment_type: 'interest_only_bullet', start_date: ymd(start), borrower_email: borrower.row.founder_email,
            reminders_enabled: true, reminder_days_before: 7, owner_user_id: partners[0]?.id ?? null, status: 'Active', notes: 'Venture debt alongside the equity round (demo).',
        });
        const interest = Math.round(principal * 0.14 / 4);
        for (let t = 1; t <= 3; t++) {
            const due = start + t * 91 * DAY;
            const received = due < now;
            add('debt_payments', {
                id: id(`debtpay:${t}`), organization_id: org, facility_id: facility.id, company_id: borrower.row.id, term_number: t,
                due_date: ymd(due), interest_due: interest, principal_due: 0, total_due: interest, status: received ? 'Received' : 'Pending',
                received_on: received ? ymd(due + 2 * DAY) : null, amount_received: received ? interest : null,
            });
        }
    }

    // LP commitments to other funds, with drawdowns and NAV.
    LP_FUNDS.slice(0, 3).map((name, i) => `${stem()} ${name.split(' ').slice(1).join(' ').replace(/ [IVX]+$/, '')} ${['I', 'II', 'III'][i]}`).forEach((fundName, i) => {
        const start = now - r.int(250, 700) * DAY;
        const commitment = r.pick([3, 5, 10]) * CR;
        const down = commitment * 0.2;
        const installments = 4;
        const inv = add('fund_investments', {
            id: id(`lp:${i}`), organization_id: org, fund_name: fundName, contribution_type: 'Quarterly', start_date: ymd(start),
            commitment, down_payment: down, installments, nav_at_investment: down, investment_entity: entity, status: 'Active', notes: 'Demo LP commitment.',
        });
        for (let s = 0; s <= installments; s++) {
            const due = start + s * 91 * DAY;
            const amount = s === 0 ? down : (commitment - down) / installments;
            const paid = due < now;
            add('fund_drawdowns', {
                id: id(`lp:${i}:dd:${s}`), organization_id: org, fund_investment_id: inv.id, sequence: s, due_date: ymd(due), amount,
                is_down_payment: s === 0, status: paid ? 'Paid' : 'Pending', paid_on: paid ? ymd(due + 3 * DAY) : null, amount_paid: paid ? amount : null,
            });
        }
        let nav = down;
        for (let q = 1; q <= 3; q++) {
            const asOf = start + q * 120 * DAY;
            if (asOf > now) break;
            nav = Math.round(nav * (1.05 + r.next() * 0.2) + (commitment - down) / installments);
            add('fund_nav_entries', { id: id(`lp:${i}:nav:${q}`), organization_id: org, fund_investment_id: inv.id, as_of_date: ymd(asOf), nav, notes: '' });
        }
    });

    // Bank ledger behind the Fund page.
    const accounts = config.investmentEntities.map((e, i) => add('fund_accounts', {
        id: id(`account:${i}`), organization_id: org, entity: e.name, country: e.currency === 'AED' ? 'UAE' : 'India',
        bank: i % 2 ? 'ICICI Bank' : 'HDFC Bank', account_label: 'Current A/c', currency: e.currency, opening_balance: 25 * CR,
    }));
    const acct = accounts[0];
    let balance = acct.opening_balance;
    const txns = [];
    const pushTxn = (daysAgo, description, amount, category, majorHead, extra = {}) => {
        txns.push({ daysAgo, description, amount, category, majorHead, ...extra });
    };
    pushTxn(330, 'NEFT CR CAPITAL CALL — LP CONTRIBUTIONS', 15 * CR, 'funds_received', 'FUND RECEIVED');
    pushTxn(150, 'NEFT CR CAPITAL CALL — LP CONTRIBUTIONS', 10 * CR, 'funds_received', 'FUND RECEIVED');
    portfolio.slice(0, 5).forEach((c, i) => pushTxn(300 - i * 45, `RTGS DR ${c.row.company_name.toUpperCase()} — SUBSCRIPTION`, -c.row.initial_investment, 'investment', 'INVESTMENT', { company_id: c.row.id, counterparty: c.row.company_name }));
    for (let m = 0; m < 10; m++) {
        pushTxn(320 - m * 30, 'OFFICE RENT', -r.int(4, 6) * 100_000, 'office_expense', 'OFFICE EXPENSE');
        if (m % 3 === 0) pushTxn(318 - m * 30, 'LEGAL & DD FEES', -r.int(2, 8) * 100_000, 'investment_expense', 'INVESTMENT EXPENSE');
        if (m % 3 === 1) pushTxn(315 - m * 30, 'INT.CR SAVINGS SWEEP', r.int(1, 3) * 100_000, 'other_income', 'INTEREST INCOME');
    }
    const exited = portfolio.find(c => c.row.portfolio_status === 'Exited');
    if (exited) pushTxn(60, `NEFT CR ${exited.row.company_name.toUpperCase()} — SECONDARY SALE PROCEEDS`, exited.row.exit_value, 'exit_proceeds', 'EXIT PROCEEDS', { company_id: exited.row.id, counterparty: exited.row.company_name });
    txns.sort((a, b) => b.daysAgo - a.daysAgo).forEach((t, i) => {
        balance += t.amount;
        const date = ymd(now - t.daysAgo * DAY);
        add('fund_transactions', {
            id: id(`txn:${i}`), organization_id: org, account_id: acct.id, entity: acct.entity, bank: acct.bank, txn_date: date,
            description: t.description, amount: t.amount, currency: 'INR', fx_rate: null, amount_inr: t.amount, balance_after: balance,
            category: t.category, category_source: 'rule', major_head: t.majorHead, dashboard_head: t.majorHead, ac_name: acct.entity,
            financial_year: fy(date), counterparty: t.counterparty ?? '', company_id: t.company_id ?? null, data_issues: [],
            source_file: 'demo-data', source_sheet: 'Statement', source_row: i + 2, import_key: `demo-${slug}-txn-${i}`,
        });
    });
    acct.stated_balance = balance;
    acct.stated_as_of = ymd(now);

    // The yearly investment / exit sheets behind the fund dashboard table.
    portfolio.forEach((c, i) => {
        const p = c.row;
        add('fund_portfolio_rows', {
            id: id(`fpr:inv:${i}`), organization_id: org, kind: 'investment', financial_year: fy(p.entry_date),
            fund_type: p.investment_vehicle === 'Syndicate' ? 'Syndicate' : 'Direct', invested_from: p.investment_vehicle === 'Syndicate' ? entity : p.investment_vehicle,
            company: p.company_name, status: p.portfolio_health || p.portfolio_status, stage: c.round, invested_on: p.entry_date, amount: p.initial_investment,
            current_value: Math.round(p.latest_valuation * (p.current_ownership / 100)), post_money: p.entry_post_money_valuation,
            equity_pct: p.entry_ownership, multiple: Math.round((p.latest_valuation * (p.current_ownership / 100) / p.initial_investment) * 100) / 100,
            source_file: 'demo-data', source_sheet: 'Investments', source_row: i + 2, import_key: `demo-${slug}-inv-${i}`,
        });
        if (p.portfolio_status === 'Exited') {
            add('fund_portfolio_rows', {
                id: id(`fpr:exit:${i}`), organization_id: org, kind: 'exit', financial_year: fy(p.exit_date.slice(0, 10)), fund_type: 'Direct',
                invested_from: p.investment_vehicle, company: p.company_name, status: 'Exited', stage: p.current_stage, invested_on: p.entry_date,
                amount: p.initial_investment, sold_on: p.exit_date.slice(0, 10), consideration: p.exit_value, exit_kind: 'exit',
                multiple: Math.round((p.exit_value / p.initial_investment) * 100) / 100,
                source_file: 'demo-data', source_sheet: 'Exits', source_row: 2, import_key: `demo-${slug}-exit-${i}`,
            });
        }
    });

    // The fund tracker record (entity balances, dues, expenses).
    const fundRecord = {
        organization_id: org, updated_by: null, updated_at: iso(now),
        payload: {
            demo: true, asOfDate: ymd(now), updatedAt: iso(now), statements: [],
            entities: config.investmentEntities.map((e, i) => ({
                id: e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), name: e.name, currency: e.currency,
                bankBalance: i === 0 ? balance : r.int(2, 9) * CR, paymentDue: r.int(1, 4) * CR, pendingFund: r.int(0, 3) * CR,
            })),
            expenses: [
                { id: 'demo-exp-1', date: ymd(now - 40 * DAY), project: 'Seed Fund I', amount: 450000, entityId: config.investmentEntities[0].name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), description: 'Fund admin fees (demo)' },
                { id: 'demo-exp-2', date: ymd(now - 12 * DAY), project: 'Angel Network', amount: 120000, entityId: config.investmentEntities[0].name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), description: 'Demo day sponsorship (demo)' },
            ],
        },
    };
    return { rows, fundRecord };
}

/** The demo team: one partner, one principal and two analysts, with emails nobody can receive. */
export function demoTeam(config) {
    const r = rng(`team:${config.firmSlug}`);
    const roles = ['partner', 'partner', 'analyst', 'analyst'];
    const used = new Set();
    return roles.map((role, i) => {
        let name;
        do { name = `${r.pick(FIRST)} ${r.pick(LAST)}`; } while (used.has(name));
        used.add(name);
        const handle = name.toLowerCase().replace(/[^a-z]+/g, '.');
        return { key: `team:${i}`, id: demoId(config.firmSlug, `team:${i}`), name, role, email: `${handle}@demo.${config.firmSlug}.example` };
    });
}

// ─── Writing and removing through the firm's own API ───────────────────

// Parents before children; removal runs in reverse.
export const TABLE_ORDER = [
    'deal_source_names', 'profiles', 'companies', 'portfolio_follow_ons', 'rejection_records', 'activity_logs', 'comments',
    'company_scores', 'company_notes', 'notifications', 'legal_documents', 'investor_rights', 'legal_actions',
    'debt_facilities', 'debt_payments', 'fund_investments', 'fund_drawdowns', 'fund_nav_entries',
    'fund_accounts', 'fund_transactions', 'fund_portfolio_rows',
];

export class FirmRest {
    constructor(url, serviceKey) {
        this.url = url.replace(/\/+$/, '');
        this.headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
    }

    async call(method, path, body, extraHeaders = {}) {
        const res = await fetch(`${this.url}${path}`, { method, headers: { ...this.headers, ...extraHeaders }, body: body === undefined ? undefined : JSON.stringify(body) });
        const text = await res.text();
        if (!res.ok) throw new Error(`${method} ${path.split('?')[0]} → ${res.status}: ${text.slice(0, 300)}`);
        return text ? JSON.parse(text) : null;
    }

    select(table, query) { return this.call('GET', `/rest/v1/${table}?${query}`); }

    async upsert(table, rows, onConflict = 'id') {
        for (let i = 0; i < rows.length; i += 500) {
            await this.call('POST', `/rest/v1/${table}?on_conflict=${onConflict}`, rows.slice(i, i + 500), { Prefer: 'resolution=merge-duplicates,return=minimal' });
        }
    }

    /** Deletes every demo row of a table: ids inside the demo prefix range only. */
    deleteDemo(table) {
        return this.call('DELETE', `/rest/v1/${table}?id=gte.${RANGE.gte}&id=lte.${RANGE.lte}`, undefined, { Prefer: 'return=representation' });
    }

    async listUsers() {
        const out = [];
        for (let page = 1; page < 50; page++) {
            const data = await this.call('GET', `/auth/v1/admin/users?page=${page}&per_page=200`);
            const users = data?.users ?? [];
            out.push(...users);
            if (users.length < 200) break;
        }
        return out;
    }

    async ensureUser({ id, email, name }) {
        const existing = (await this.listUsers()).find(u => u.email === email);
        if (existing) return existing.id;
        const created = await this.call('POST', '/auth/v1/admin/users', {
            id, email, password: randomBytes(24).toString('base64url'), email_confirm: true,
            user_metadata: { full_name: name, demo: true },
        });
        return created.id;
    }

    deleteUser(userId) { return this.call('DELETE', `/auth/v1/admin/users/${userId}`); }
}

/**
 * PostgREST needs every object in one bulk insert to carry the same keys.
 * Padding the missing ones with null would defeat NOT NULL DEFAULT columns,
 * so rows are sent in groups that share a key set instead.
 */
function byKeySet(rows) {
    const groups = new Map();
    for (const row of rows) {
        const clean = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
        const sig = Object.keys(clean).sort().join(',');
        groups.set(sig, [...(groups.get(sig) || []), clean]);
    }
    return [...groups.values()];
}

export async function addDemoData(config, api, { log = () => {}, now = Date.now() } = {}) {
    // The team first: auth users, then their profiles in this firm's organization.
    const team = [];
    for (const member of demoTeam(config)) {
        const userId = await api.ensureUser(member);
        team.push({ ...member, id: userId });
    }
    await api.upsert('profiles', team.map(t => ({ id: t.id, email: t.email, name: t.name, role: t.role, avatar_url: '', organization_id: config.organizationId, permissions: [] })));
    log(`  team: ${team.map(t => `${t.name} (${t.role})`).join(', ')}`);

    const org = config.organizationId;
    const lookups = {
        team,
        stages: await api.select('pipeline_stages', `select=id,name,order&organization_id=eq.${org}&order=order`),
        industries: await api.select('industries', `select=id,name&organization_id=eq.${org}`),
        categories: await api.select('rejection_reason_categories', `select=id,name&organization_id=eq.${org}`),
        subReasons: await api.select('rejection_sub_reasons', 'select=id,category_id'),
        admins: config.superAdminEmails.length
            ? await api.select('profiles', `select=id,email&email=in.(${encodeURIComponent(config.superAdminEmails.map(e => `"${e}"`).join(','))})`)
            : [],
    };
    if (lookups.stages.length < 2) throw new Error('The firm\'s pipeline stages are missing — apply its migrations (and seed) first');

    const { rows, fundRecord } = buildDemoRows(config, lookups, now);
    const counts = {};
    for (const table of TABLE_ORDER) {
        if (!rows[table]?.length) continue;
        for (const group of byKeySet(rows[table])) await api.upsert(table, group);
        counts[table] = rows[table].length;
    }
    const existing = await api.select('fund_records', `select=organization_id,payload&organization_id=eq.${org}`);
    if (!existing.length || existing[0].payload?.demo) {
        await api.upsert('fund_records', [fundRecord], 'organization_id');
        counts.fund_records = 1;
    } else {
        log('  fund_records: the firm already keeps its own fund record — left untouched');
    }
    return { counts, admins: lookups.admins.length };
}

export async function removeDemoData(config, api, { log = () => {} } = {}) {
    const removed = {};
    for (const table of [...TABLE_ORDER].reverse()) {
        if (table === 'profiles') continue;
        const gone = await api.deleteDemo(table);
        if (gone?.length) removed[table] = gone.length;
    }
    const record = await api.select('fund_records', `select=organization_id,payload&organization_id=eq.${config.organizationId}`);
    if (record[0]?.payload?.demo) {
        await api.call('DELETE', `/rest/v1/fund_records?organization_id=eq.${config.organizationId}`);
        removed.fund_records = 1;
    }
    // The demo team: only users created as demo, at the demo address.
    const users = (await api.listUsers()).filter(u => u.user_metadata?.demo === true && u.email?.endsWith(`@demo.${config.firmSlug}.example`));
    for (const u of users) {
        await api.call('DELETE', `/rest/v1/profiles?id=eq.${u.id}`);
        await api.deleteUser(u.id);
    }
    if (users.length) removed.team = users.length;
    log(`  removed: ${Object.entries(removed).map(([t, n]) => `${n} ${t}`).join(', ') || 'nothing (no demo data found)'}`);
    return removed;
}
