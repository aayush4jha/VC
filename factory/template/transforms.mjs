// Every change the template makes to the original platform's source.
//
// The template is DERIVED: `npm run template:sync` takes the original's git
// HEAD (read-only), applies exactly what is listed here, adds the files in
// overlay/, and refuses to finish if any of it no longer applies. So this
// file is both the recipe and the complete, reviewable list of differences
// between the template and the platform it came from.
//
//   EXCLUDE        files that are not carried over at all
//   OVERLAY_REPLACES  original files overlay/ replaces wholesale, pinned to the
//                  version that was reviewed — a newer one stops the sync
//   EDITS          exact find/replace edits, each expected a fixed number of
//                  times; `imports` adds names from the firm config module
//   ANONYMISE      names of real deals, portfolio companies, people and
//                  entities, replaced wherever they appear (fixtures, comments)
//   FORBIDDEN      what must not survive anywhere in the template

// ─── Not carried over ───────────────────────────────────────────────────
export const EXCLUDE = [
    /^supabase\/\.temp\//,            // Supabase CLI state of the original project
    /^supabase\/seed\.sql$/,          // the original firm's organization and contacts; replaced per firm
    /^src\/lib\/context\.tsx\.bak$/,  // a stale backup, not part of the app
    /^README\.md$/,                   // create-next-app boilerplate; replaced by overlay/README.md
    /^src\/app\/favicon\.ico$/,       // replaced by the firm's generated src/app/icon.svg
    /(^|\/)\.DS_Store$/,
];

// ─── Replaced wholesale by overlay/ ─────────────────────────────────────
// sha256 of the original file the overlay version was written against.
export const OVERLAY_REPLACES = {
    'src/middleware.ts': '1011a2bcf7dc9dfc81f6070422d5b1ea14b302a5cfffe22ad9ffde94ea181411',
    // Its fixture was the original firm's real investment and exit sheets —
    // companies, cheques, valuations, bank balances. Rewritten with invented
    // figures and every assertion kept.
    'scripts/verify-fund-portfolio.mjs': '376c71465d94c7bf0c21aee38c59af97395a4940e2e346f1db7175e7eadaed0a',
};

const CFG = '@/lib/vc-config';
const CFG_REL = './vc-config';

// ─── Exact edits ────────────────────────────────────────────────────────
// [find, replace] or [find, replace, expectedCount]. `imports` are merged into
// an existing import from the same module, or added after the last import.
export const EDITS = [
    // ── Shell, metadata and brand surfaces ──
    {
        file: 'src/app/layout.tsx',
        edits: [
            [`import { AppProvider } from "@/lib/context";

export const metadata: Metadata = {
  title: "Dholakia Ventures — Deal Flow Management",
  description: "Pre-investment assessment pipeline management for Dholakia Ventures",
};`, `import { AppProvider } from "@/lib/context";
import { VC_CONFIG } from "@/lib/vc-config";
import { brandCss } from "@/lib/brand-theme";

export const metadata: Metadata = {
  title: \`\${VC_CONFIG.firmName} — \${VC_CONFIG.productName}\`,
  description: VC_CONFIG.tagline || \`Pre-investment assessment pipeline management for \${VC_CONFIG.firmName}\`,
};`],
            [`    <html lang="en">
      <body>`, `    <html lang="en">
      <head>
        {/* The firm's colours, from src/lib/vc-config.ts. */}
        <style id="vc-brand" dangerouslySetInnerHTML={{ __html: brandCss() }} />
      </head>
      <body>`],
        ],
    },
    {
        file: 'src/app/login/page.tsx',
        imports: [[CFG, 'VC_CONFIG'], ['@/lib/brand-theme', 'brandRgba']],
        edits: [
            [`                    <div style={{
                        width: 56, height: 56, borderRadius: 14,
                        background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        margin: '0 auto 16px',
                        fontSize: 22, fontWeight: 800, color: '#fff',
                        boxShadow: '0 4px 20px rgba(139,92,246,0.35)',
                    }}>
                        DV
                    </div>`, `                    {/* eslint-disable-next-line @next/next/no-img-element -- an SVG mark or the firm's own logo, shown as-is */}
                    <img
                        src={VC_CONFIG.logo}
                        alt={\`\${VC_CONFIG.firmName} logo\`}
                        width={56}
                        height={56}
                        style={{
                            display: 'block', width: 56, height: 56, borderRadius: 14,
                            objectFit: 'contain', margin: '0 auto 16px',
                            boxShadow: \`0 4px 20px \${brandRgba(VC_CONFIG.secondaryColor, 0.35)}\`,
                        }}
                    />`],
            [`                        Dholakia Ventures
                    </h1>`, `                        {VC_CONFIG.firmName}
                    </h1>`],
            [`                        Deal Flow Management Platform
`, `                        {VC_CONFIG.tagline || \`\${VC_CONFIG.productName} Platform\`}
`],
        ],
    },
    {
        file: 'src/components/layout/Sidebar.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            [`<div className="sidebar-brand-text">Dholakia Ventures</div>
                        <div className="sidebar-brand-sub">Deal Flow Management</div>`,
             `<div className="sidebar-brand-text">{VC_CONFIG.firmName}</div>
                        <div className="sidebar-brand-sub">{VC_CONFIG.productName}</div>`],
        ],
    },
    {
        // The founder-facing booking page: the firm's name and colour.
        file: 'src/app/book/page.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            [`color: '#6366f1', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                        Dholakia Ventures`, `color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                        {VC_CONFIG.firmName}`],
            [`background: '#6366f1', color: '#fff',`, `background: 'var(--primary)', color: '#fff',`, 2],
            [`<Calendar size={14} style={{ color: '#6366f1' }} />`, `<Calendar size={14} style={{ color: 'var(--primary)' }} />`],
            [`border: isSelected ? '2px solid #6366f1' : '1px solid #e2e8f0',`, `border: isSelected ? '2px solid var(--primary)' : '1px solid #e2e8f0',`],
        ],
    },
    {
        file: 'src/app/privacy/page.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            [`    title: 'Privacy Policy — Dholakia Ventures',
    description: 'How the Dholakia Ventures deal-flow platform handles data.',`,
             `    title: \`Privacy Policy — \${VC_CONFIG.firmName}\`,
    description: \`How the \${VC_CONFIG.firmName} deal-flow platform handles data.\`,`],
            [`const CONTACT = 'nishantbatra03@gmail.com';`, `const CONTACT = VC_CONFIG.supportEmail || VC_CONFIG.superAdminEmails[0] || '';
// The address this deployment is served from, as configured for it.
const SITE_HOST = (() => {
    try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || '').host; } catch { return ''; }
})();`],
            [`<p style={{ color: '#666', marginTop: 0 }}>Dholakia Ventures · Last updated {UPDATED}</p>`,
             `<p style={{ color: '#666', marginTop: 0 }}>{VC_CONFIG.firmName} · Last updated {UPDATED}</p>`],
            [`                    This policy covers the internal deal-flow platform operated by Dholakia Ventures
                    at <code>vc-software.vercel.app</code>. The platform is used by our own investment`,
             `                    This policy covers the internal deal-flow platform operated by {VC_CONFIG.firmName}
                    {SITE_HOST ? <> at <code>{SITE_HOST}</code></> : null}. The platform is used by our own investment`],
            // The policy describes WhatsApp processing only where the firm runs the bot.
            [`other documents sent to our team by email or WhatsApp, together with the`,
             `other documents sent to our team by email{VC_CONFIG.features.whatsapp ? ' or WhatsApp' : ''}, together with the`],
            [`                    <li>
                        <strong>WhatsApp messages</strong> sent to our business number, including any
                        attachments, so that a deck can be filed without leaving the chat.
                    </li>`, `                    {VC_CONFIG.features.whatsapp && (
                    <li>
                        <strong>WhatsApp messages</strong> sent to our business number, including any
                        attachments, so that a deck can be filed without leaving the chat.
                    </li>
                    )}`],
            [`                    The platform relies on Supabase, Vercel, Google (Gmail and Gemini APIs) and the
                    WhatsApp Business Platform operated by Meta. Each processes data on our`,
             `                    The platform relies on Supabase, Vercel{VC_CONFIG.features.whatsapp
                        ? ', Google (Gmail and Gemini APIs) and the WhatsApp Business Platform operated by Meta'
                        : ' and Google (Gmail and Gemini APIs)'}. Each processes data on our`],
        ],
    },
    {
        file: 'src/app/terms/page.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            [`    title: 'Terms of Use — Dholakia Ventures',
    description: 'Terms governing use of the Dholakia Ventures deal-flow platform.',`,
             `    title: \`Terms of Use — \${VC_CONFIG.firmName}\`,
    description: \`Terms governing use of the \${VC_CONFIG.firmName} deal-flow platform.\`,`],
            [`const CONTACT = 'nishantbatra03@gmail.com';`, `const CONTACT = VC_CONFIG.supportEmail || VC_CONFIG.superAdminEmails[0] || '';`],
            [`<p style={{ color: '#666', marginTop: 0 }}>Dholakia Ventures · Last updated {UPDATED}</p>`,
             `<p style={{ color: '#666', marginTop: 0 }}>{VC_CONFIG.firmName} · Last updated {UPDATED}</p>`],
            [`This platform is operated by Dholakia Ventures for its own investment team.`,
             `This platform is operated by {VC_CONFIG.firmName} for its own investment team.`],
            [`Sending a pitch deck or other material to our team, by email or WhatsApp, does not`,
             `Sending a pitch deck or other material to our team, by email{VC_CONFIG.features.whatsapp ? ' or WhatsApp' : ''}, does not`],
        ],
    },

    // ── The WhatsApp bot is a per-firm feature (VC_CONFIG.features.whatsapp) ──
    // Off: no Settings section, no Email Workspace tab or panel, no mention in
    // the policies, and middleware answers 404 for /api/whatsapp/*.
    {
        file: 'src/app/settings/page.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            [`    { id: 'whatsapp',  label: 'WhatsApp',                 icon: MessageCircle },
];`, `    ...(VC_CONFIG.features.whatsapp ? [{ id: 'whatsapp' as const, label: 'WhatsApp', icon: MessageCircle }] : []),
];`],
            [`{active === 'whatsapp'   && <WhatsAppLink showSetupStatus />}`, `{active === 'whatsapp' && VC_CONFIG.features.whatsapp && <WhatsAppLink showSetupStatus />}`],
        ],
    },
    {
        file: 'src/components/common/CompanyDocuments.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [[`or it appears when one arrives by email or WhatsApp.`, `or it appears when one arrives by email{VC_CONFIG.features.whatsapp ? ' or WhatsApp' : ''}.`]],
    },

    // ── Analytics → Team Performance: cards no longer overflow ──
    // Three stats sat in a non-wrapping row inside a card whose content could
    // not shrink, so a long rupee figure pushed Avg MOIC out of the card. The
    // stats now wrap, long source names truncate, and the accent is the firm's.
    {
        file: 'src/app/analytics/page.tsx',
        edits: [[`                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
                            {teamPerformance.map(member => (
                                <div key={member.name} className="portfolio-kpi-card" style={{ borderLeft: '4px solid #6366f1' }}>
                                    <div className="portfolio-kpi-content">
                                        <div className="portfolio-kpi-label" style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 12 }}>{member.name}</div>
                                        <div style={{ display: 'flex', gap: 20 }}>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Deals Sourced</div>
                                                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>{member.deals}</div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Total Invested</div>
                                                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>{formatPortfolioCurrency(member.invested)}</div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Avg MOIC</div>
                                                <div style={{ fontSize: 20, fontWeight: 700, color: member.avgMoic >= 1 ? '#10b981' : '#ef4444' }}>{formatMOIC(member.avgMoic)}</div>
                                            </div>
                                        </div>`, `                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
                            {teamPerformance.map(member => (
                                <div key={member.name} className="portfolio-kpi-card" style={{ borderLeft: '4px solid var(--primary)', minWidth: 0 }}>
                                    <div className="portfolio-kpi-content" style={{ flex: 1, minWidth: 0 }}>
                                        <div className="portfolio-kpi-label" title={member.name} style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{member.name}</div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 20px' }}>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>Deals Sourced</div>
                                                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>{member.deals}</div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>Total Invested</div>
                                                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>{formatPortfolioCurrency(member.invested)}</div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>Avg MOIC</div>
                                                <div style={{ fontSize: 18, fontWeight: 700, color: member.avgMoic >= 1 ? '#10b981' : '#ef4444', whiteSpace: 'nowrap' }}>{formatMOIC(member.avgMoic)}</div>
                                            </div>
                                        </div>`]],
    },

    // ── Identity: super-admins and the firm's organization row ──
    {
        file: 'src/lib/permissions.ts',
        imports: [[CFG, 'isSuperAdminEmail']],
        edits: [
            [`// This email is always treated as an admin, even before a profile row exists.
export const SUPER_ADMIN_EMAIL = 'aayush4jha@gmail.com';`,
             `// The firm's super-admin emails (VC_CONFIG.superAdminEmails) are always
// treated as admins, even before a profile row exists.`],
            [`    return !!email && email.toLowerCase() === SUPER_ADMIN_EMAIL;`, `    return isSuperAdminEmail(email);`],
        ],
    },
    {
        file: 'src/app/auth/callback/route.ts',
        imports: [[CFG, 'isSuperAdminEmail']],
        edits: [
            [`// This email is always granted admin access, regardless of what is stored in the DB.
// It will be created automatically on first login if no profile exists yet.
const SUPER_ADMIN_EMAIL = 'aayush4jha@gmail.com';`,
             `// The firm's super-admin emails (VC_CONFIG.superAdminEmails) are always granted
// admin access, regardless of what is stored in the DB. Their profile is
// created automatically on first login if none exists yet.`],
            [`const isSuperAdmin = userEmail === SUPER_ADMIN_EMAIL;`, `const isSuperAdmin = isSuperAdminEmail(userEmail);`],
        ],
    },
    {
        file: 'src/app/api/me/route.ts',
        edits: [
            [`            name: 'Dholakia Ventures',
            slug: 'dholakia-ventures',`, `            name: VC_CONFIG.firmName,
            slug: VC_CONFIG.firmSlug,`],
        ],
    },
    {
        file: 'src/app/api/gmail/ingest/route.ts',
        edits: [
            [`const TARGET_EMAIL = 'pipeline@dholakiaventures.com';`,
             `// The firm's pipeline inbox (VC_CONFIG.pipelineEmail): ingestion reads only mail sent to it.
const TARGET_EMAIL = VC_CONFIG.pipelineEmail;`],
            [`    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
        return NextResponse.json({ error: 'Server config missing' }, { status: 500 });
    }

    try {
        const gmail = google.gmail(`, `    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
        return NextResponse.json({ error: 'Server config missing' }, { status: 500 });
    }

    // Without a pipeline address the query would be "to:" — every message in
    // the mailbox — so ingestion stays off until one is configured.
    if (!TARGET_EMAIL) {
        return NextResponse.json(
            { error: 'No pipeline inbox is configured. Set pipelineEmail in src/lib/vc-config.ts.' },
            { status: 400 },
        );
    }

    try {
        const gmail = google.gmail(`],
        ],
    },
    {
        file: 'src/app/api/invite-user/route.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            ['from: `"VC-SAAS" <${GMAIL_USER}>`,', 'from: `"${VC_CONFIG.firmName}" <${GMAIL_USER}>`,'],
            [`subject: 'You are invited to join VC-SAAS',`, 'subject: `You are invited to join ${VC_CONFIG.firmName}`,'],
            ['You have been invited to join VC-SAAS as a ${role}.', 'You have been invited to join ${VC_CONFIG.firmName} as a ${role}.'],
            ['<p>You have been invited to join <b>VC-SAAS</b> as a <b>${role}</b>.</p>', '<p>You have been invited to join <b>${VC_CONFIG.firmName}</b> as a <b>${role}</b>.</p>'],
        ],
    },

    // ── AI prompts: the analyst works for this firm ──
    ...['call-analysis', 'deck-analysis', 'filter-brief', 'ic-memo', 'kpi-extraction', 'quick-summary'].map(route => ({
        file: `src/app/api/ai/${route}/route.ts`,
        imports: [[CFG, 'VC_CONFIG']],
        edits: [[' at Dholakia Ventures.', ' at ${VC_CONFIG.firmName}.']],
    })),
    {
        file: 'src/app/api/gmail/send-to-kanban/route.ts',
        edits: [['received by Dholakia Ventures, a Venture Capital firm.', 'received by ${VC_CONFIG.firmName}, a Venture Capital firm.']],
    },
    {
        file: 'src/app/api/gmail/draft-reply/route.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            [' * and send. Written in the first person for Dholakia Ventures, grounded in what', ' * and send. Written in the first person for the firm, grounded in what'],
            ["${partnerName || 'a partner'} at Dholakia Ventures will send", "${partnerName || 'a partner'} at ${VC_CONFIG.firmName} will send"],
            ['not "we at Dholakia Ventures" unless', 'not "we at ${VC_CONFIG.firmName}" unless'],
        ],
    },

    // ── Outbound mail, documents and bot messages ──
    {
        file: 'src/app/api/calendar/book/route.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [[`'Booked via Dholakia Ventures scheduling link.',`, '`Booked via ${VC_CONFIG.firmName} scheduling link.`,']],
    },
    {
        file: 'src/components/integrations/CalendarInvite.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            ['| Dholakia Ventures`,', '| ${VC_CONFIG.firmName}`,'],
            ["${user?.name || 'Dholakia Ventures'}`,", '${user?.name || VC_CONFIG.firmName}`,'],
        ],
    },
    {
        file: 'src/components/company/RejectionFlow.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [['— Dholakia Ventures`,', '— ${VC_CONFIG.firmName}`,']],
    },
    {
        file: 'src/lib/report-download.ts',
        imports: [[CFG_REL, 'VC_CONFIG']],
        edits: [['`Generated by Dholakia Ventures Deal Flow Platform — ', '`Generated by ${VC_CONFIG.firmName} Deal Flow Platform — ', 2]],
    },
    {
        file: 'src/lib/server/debt-reminders.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            ['`This is a reminder that the following repayment to Dholakia Ventures ${when}:`,', '`This is a reminder that the following repayment to ${VC_CONFIG.firmName} ${when}:`,'],
            [`        'Regards,',
        'Dholakia Ventures',`, `        'Regards,',
        VC_CONFIG.firmName,`],
            ['<p>This is a reminder that the following repayment to Dholakia Ventures ${escapeHtml(when)}:</p>', '<p>This is a reminder that the following repayment to ${escapeHtml(VC_CONFIG.firmName)} ${escapeHtml(when)}:</p>'],
            ['<p>Regards,<br>Dholakia Ventures</p>', '<p>Regards,<br>${escapeHtml(VC_CONFIG.firmName)}</p>'],
        ],
    },
    {
        file: 'src/lib/server/deck-report.ts',
        edits: [['your Gmail is connected to Dholakia Ventures. Turn it off', 'your Gmail is connected to ${escapeHtml(VC_CONFIG.firmName)}. Turn it off']],
    },
    {
        file: 'src/lib/server/whatsapp-ingest.ts',
        edits: [[`'This number is not linked to a Dholakia Ventures account. Add it under Settings → WhatsApp on the platform, then send this again.'`,
                 '`This number is not linked to a ${VC_CONFIG.firmName} account. Add it under Settings → WhatsApp on the platform, then send this again.`']],
    },
    {
        file: 'src/lib/whatsapp.ts',
        imports: [[CFG_REL, 'VC_CONFIG']],
        edits: [[`'Send me a startup and I will add it to the Dholakia Ventures deal flow:',`, '`Send me a startup and I will add it to the ${VC_CONFIG.firmName} deal flow:`,']],
    },
    {
        file: 'src/app/api/whatsapp/test/route.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [[`'Dholakia Ventures — your deal-flow bot is connected. '`, '`${VC_CONFIG.firmName} — your deal-flow bot is connected. `']],
    },
    {
        file: 'src/components/common/WhatsAppLink.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [['to the Dholakia Ventures bot on WhatsApp', 'to the {VC_CONFIG.firmName} bot on WhatsApp']],
    },
    {
        file: 'src/app/api/gmail/image/route.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [[`'User-Agent': 'Mozilla/5.0 (compatible; DholakiaVentures-MailViewer/1.0)',`, "'User-Agent': `Mozilla/5.0 (compatible; ${VC_CONFIG.firmSlug}-MailViewer/1.0)`,"]],
    },
    {
        file: 'src/app/api/news/route.ts',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [[`headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DholakiaVC/1.0)' },`, "headers: { 'User-Agent': `Mozilla/5.0 (compatible; ${VC_CONFIG.firmSlug}/1.0)` },"]],
    },
    {
        file: 'src/components/common/BulkEmailModal.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [['placeholder="colleague@dholakiaventures.com, analyst@…"', "placeholder={`colleague@${VC_CONFIG.emailDomain || 'yourfirm.com'}, analyst@…`}"]],
    },

    // ── The firm's own entities and labels ("DV" was the original's abbreviation) ──
    {
        file: 'src/types/database.ts',
        imports: [['../lib/vc-config', 'INVESTMENT_VEHICLE_NAMES']],
        edits: [
            ['// Dholakia Ventures — Deal Flow Management Types', '// Deal Flow Management Types'],
            [`// Entity the money was invested from. 'Syndicate' carries a free-text name
// alongside it; the fixed vehicles do not.
export const INVESTMENT_VEHICLES = [
  'Dravya Personal', 'DVPL', 'DVFZ LLC', 'DV DMCC', 'Syndicate',
] as const;
export type InvestmentVehicle = typeof INVESTMENT_VEHICLES[number];`,
             `// Entity the money was invested from: the firm's own entities (VC_CONFIG),
// then 'Syndicate', which carries a free-text name alongside it; the fixed
// vehicles do not.
export const INVESTMENT_VEHICLES: readonly string[] = INVESTMENT_VEHICLE_NAMES;
export type InvestmentVehicle = string;`],
            ['// Current DV Shareholding — drives latest valuation', '// Current shareholding — drives latest valuation'],
            ['// Override for derived "Total Shares Owned by DV" at company level', '// Override for derived "Total Shares Owned by <firm>" at company level'],
            ['// The day DV entered the cap table;', '// The day the firm entered the cap table;'],
            ['// running total of shares DV owns after this round', '// running total of shares the firm owns after this round'],
        ],
    },
    {
        file: 'src/lib/fund-data.ts',
        imports: [[CFG_REL, 'VC_CONFIG', 'firmStorageKey']],
        edits: [
            ['    project: string;         // "Fundamental", "100X.vc", "SPARROW", ...', '    project: string;         // "Seed Fund I", "Angel Network", "ORION", ...'],
            [`        // Named from INVESTMENT_VEHICLES, the same registry Portfolio and Legal
        // pick from, so an entity is called one thing across the whole app.
        // 'Syndicate' is deliberately absent: it is a way to invest, not an
        // entity holding a bank balance. Records saved before this seeded
        // DVLLP / DRAVYA / RAK / NBF and keep those names until renamed from
        // the entity card, which now picks from the registry too.
        entities: [
            { id: 'dravya-personal', name: 'Dravya Personal', currency: 'INR', bankBalance: 0, paymentDue: 0, pendingFund: 0 },
            { id: 'dvpl',            name: 'DVPL',            currency: 'INR', bankBalance: 0, paymentDue: 0, pendingFund: 0 },
            { id: 'dvfz-llc',        name: 'DVFZ LLC',        currency: 'AED', bankBalance: 0, paymentDue: 0, pendingFund: 0 },
            { id: 'dv-dmcc',         name: 'DV DMCC',         currency: 'AED', bankBalance: 0, paymentDue: 0, pendingFund: 0 },
        ],`, `        // Named from the firm's investment entities (VC_CONFIG), the same
        // registry Portfolio and Legal pick from, so an entity is called one
        // thing across the whole app. 'Syndicate' is deliberately absent: it is
        // a way to invest, not an entity holding a bank balance.
        entities: VC_CONFIG.investmentEntities.map(e => ({
            id: e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
            name: e.name, currency: e.currency, bankBalance: 0, paymentDue: 0, pendingFund: 0,
        })),`],
            [`const STORAGE_KEY = 'dholakia.fund.v1';`, `const STORAGE_KEY = firmStorageKey('fund.v1');`],
            [`/** Retired entity ids that must not come back from an old payload. */
const RETIRED_ENTITY_IDS = new Set(['dmcc', 'dvfl', 'dvfz_aed', 'dvfz_usd']);`,
             `/** Retired entity ids that must not come back from an old payload. None yet for this firm. */
const RETIRED_ENTITY_IDS = new Set<string>([]);`],
        ],
    },
    {
        file: 'src/components/fund/FundDashboard.tsx',
        edits: [['placeholder="Fundamental, 100X.vc, SPARROW..."', 'placeholder="Seed Fund I, Angel Network, ORION..."']],
    },
    {
        // The bookkeeper's heads name the firm by its abbreviation ("FUND
        // TRANSFER DV"), so the rules that read them follow the configured one.
        file: 'src/lib/fund-ledger.ts',
        imports: [[CFG_REL, 'FIRM_ABBREVIATION']],
        edits: [
            [`excludes: 'Internal transfers between DV entities',`, `excludes: "Internal transfers between the firm's own entities",`],
            [`includes: 'Movement between DV bank accounts or entities',`, `includes: "Movement between the firm's own bank accounts or entities",`],
            [`    { pattern: /^(?:dvllp )?fund received$|^fund received for investment$|^personal income$/, category: 'funds_received' },
    { pattern: /^fund for investment$|^fund transfer dv for investment$|^fund for dv$|^fund transfer dv$/, category: 'internal_transfer' },`,
             `    // The firm's own abbreviation, as its bookkeeper writes it ("FUND TRANSFER <abbr>").
    { pattern: new RegExp(\`^(?:\${FIRM_ABBREVIATION}llp )?fund received$|^fund received for investment$|^personal income$\`), category: 'funds_received' },
    { pattern: new RegExp(\`^fund for investment$|^fund transfer \${FIRM_ABBREVIATION} for investment$|^fund for \${FIRM_ABBREVIATION}$|^fund transfer \${FIRM_ABBREVIATION}$\`), category: 'internal_transfer' },`],
            [`    { pattern: /^transfer(?: .*)?$|^.* to (?:dr|dv|llp)$|^bank transfer (?:cr|dr)$|^trasnfer$|^transfer family internally$/, category: 'internal_transfer' },`,
             `    { pattern: new RegExp(\`^transfer(?: .*)?$|^.* to (?:\${FIRM_ABBREVIATION}|llp)$|^bank transfer (?:cr|dr)$|^trasnfer$|^transfer family internally$\`), category: 'internal_transfer' },`],
        ],
    },
    {
        // Term sheets name the firm too: "Shares issued to DV", "DV holding".
        file: 'src/lib/legal-import.ts',
        imports: [[CFG_REL, 'FIRM_ABBREVIATION']],
        edits: [
            [`'no of securities', 'shares issued to dv', 'shares',`, "'no of securities', `shares issued to ${FIRM_ABBREVIATION}`, 'shares',"],
            [`'ownership', 'dv holding', 'our stake', 'holding at entry',`, "'ownership', `${FIRM_ABBREVIATION} holding`, 'our stake', 'holding at entry',"],
        ],
    },
    {
        file: 'scripts/verify-master-import.mjs',
        imports: [['../.masterimport-test/vc-config.mjs', 'FIRM_ABBREVIATION']],
        edits: [[`dashboardHead: 'FUND TRANSFER DV FOR INVESTMENT' }`, 'dashboardHead: `FUND TRANSFER ${FIRM_ABBREVIATION.toUpperCase()} FOR INVESTMENT` }']],
    },
    {
        file: 'src/lib/portfolio-utils.ts',
        imports: [[CFG_REL, 'VC_CONFIG']],
        edits: [
            ['// Based on Dholakia Ventures Formulas & Calculations Reference', "// Based on the platform's Formulas & Calculations Reference"],
            [`dv_total_shares: { label: 'Total shares owned by DV',`, 'dv_total_shares: { label: `Total shares owned by ${VC_CONFIG.shortName}`,'],
        ],
    },
    {
        file: 'src/components/company/PortfolioCompanyDetail.tsx',
        edits: [
            ['label="Number of Shares (Owned by DV)"', 'label={`Number of Shares (Owned by ${VC_CONFIG.shortName})`}'],
            ['label="Total Shares Owned by DV"', 'label={`Total Shares Owned by ${VC_CONFIG.shortName}`}'],
            ['{/* No. of Shares bought + Total shares owned by DV + Outstanding Shares */}', '{/* No. of Shares bought + Total shares owned by the firm + Outstanding Shares */}'],
            ['<label className="form-label">Total shares owned by DV</label>', '<label className="form-label">Total shares owned by {VC_CONFIG.shortName}</label>'],
            [`placeholder="DV's cumulative shares after this round"`, "placeholder={`${VC_CONFIG.shortName}'s cumulative shares after this round`}"],
            ['{/* Yes-only rows: Our investment + Shares bought + Total DV shares + Equity sought */}', '{/* Yes-only rows: Our investment + Shares bought + Total shares we own + Equity sought */}'],
            ['label="Total shares owned by DV"', 'label={`Total shares owned by ${VC_CONFIG.shortName}`}'],
            ['placeholder="e.g. Dholakia Angels I"', 'placeholder={`e.g. ${VC_CONFIG.shortName} Angels I`}'],
        ],
    },
    {
        file: 'src/components/company/PortfolioCompanyForm.tsx',
        imports: [[CFG, 'VC_CONFIG']],
        edits: [
            ['{/* Number of Shares (Owned by DV) + Outstanding Shares */}', '{/* Number of Shares (Owned by the firm) + Outstanding Shares */}'],
            ['<label className="form-label">Number of Shares (Owned by DV)</label>', '<label className="form-label">Number of Shares (Owned by {VC_CONFIG.shortName})</label>'],
            ['{/* No. of Shares bought + Total shares owned by DV */}', '{/* No. of Shares bought + Total shares owned by the firm */}'],
            ['<label className="form-label" style={{ fontSize: 12 }}>Total shares owned by DV</label>', '<label className="form-label" style={{ fontSize: 12 }}>Total shares owned by {VC_CONFIG.shortName}</label>'],
            [`placeholder="DV's cumulative shares after this round"`, "placeholder={`${VC_CONFIG.shortName}'s cumulative shares after this round`}"],
            ['placeholder="e.g. Dholakia Angels I"', 'placeholder={`e.g. ${VC_CONFIG.shortName} Angels I`}', 2],
        ],
    },

    // ── Browser storage, scoped per firm ──
    {
        file: 'src/lib/legal-data.ts',
        imports: [[CFG_REL, 'firmStorageKey']],
        edits: [[`const STORAGE_KEY = 'dholakia.legal.v1';`, `const STORAGE_KEY = firmStorageKey('legal.v1');`]],
    },
    {
        file: 'src/app/emails/page.tsx',
        imports: [[CFG, 'firmStorageKey', 'VC_CONFIG']],
        edits: [
            [`const CACHE_KEY = 'dv.emailWorkspace.v1';`, `const CACHE_KEY = firmStorageKey('emailWorkspace.v1');`],
            // WhatsApp tab, panel and deep link exist only where the firm runs the bot.
            [`initialView === 'decks' || initialView === 'whatsapp' ? initialView : 'inbox',`,
             `initialView === 'decks' || (initialView === 'whatsapp' && VC_CONFIG.features.whatsapp) ? initialView : 'inbox',`],
            [`                    {/* WhatsApp does not need Gmail, so it is reachable from here too. */}
                    <div style={{ maxWidth: 640, margin: '0 auto', padding: '0 24px 32px' }}>
                        <WhatsAppLink />
                    </div>`, `                    {/* WhatsApp does not need Gmail, so it is reachable from here too. */}
                    {VC_CONFIG.features.whatsapp && (
                    <div style={{ maxWidth: 640, margin: '0 auto', padding: '0 24px 32px' }}>
                        <WhatsAppLink />
                    </div>
                    )}`],
            [`                        { key: 'whatsapp' as const, label: 'WhatsApp', icon: <MessageCircle size={14} /> },`,
             `                        ...(VC_CONFIG.features.whatsapp ? [{ key: 'whatsapp' as const, label: 'WhatsApp', icon: <MessageCircle size={14} /> }] : []),`],
        ],
    },
    {
        file: 'src/components/pipeline/ColumnPicker.tsx',
        imports: [[CFG, 'firmStorageKey']],
        edits: [[`const STORAGE_KEY = 'dealflow.hiddenColumns';`, `const STORAGE_KEY = firmStorageKey('dealflow.hiddenColumns');`]],
    },
    {
        file: 'src/components/pipeline/FilterBar.tsx',
        imports: [[CFG, 'firmStorageKey']],
        edits: [[`const SAVED_VIEWS_KEY = 'dealflow_saved_views';`, `const SAVED_VIEWS_KEY = firmStorageKey('dealflow_saved_views');`]],
    },

    // ── Email parsing: the firm's own name is noise in a deck's filename ──
    {
        file: 'src/lib/email-company.ts',
        imports: [[CFG_REL, 'FIRM_NAME_WORDS']],
        edits: [
            [`    // Spelling variants of the same name count — "Dholakiya" and "Dholakia's"
    // join an existing "Dholakia".`, `    // Spelling variants of the same name count — "Bhatiya" and "Bhatia's"
    // join an existing "Bhatia".`],
            [`'confidential', 'intro', 'introduction', 'for', 'dv', 'dholakia', 'ventures', 'vc',`,
             `'confidential', 'intro', 'introduction', 'for', 'ventures', 'vc', ...FIRM_NAME_WORDS,`],
        ],
    },

    // ── Comments that used the original firm as their example ──
    {
        file: 'src/lib/company-dedupe.ts',
        edits: [
            [`// "Dholakia", "Dholakiya" and "Dholakia's" are one company typed three ways.`, `// "Bhatia", "Bhatiya" and "Bhatia's" are one company typed three ways.`],
            [` *   Dholakia / Dholakiya / Dholakia's / DHOLAKIA PVT LTD   -> "dolakia"`, ` *   Bhatia / Bhatiya / Bhatia's / BHATIA PVT LTD           -> "batia"`],
            [`    // Possessive and apostrophes: dholakia's -> dholakia`, `    // Possessive and apostrophes: bhatia's -> bhatia`],
            [`// dholakiya -> dholakia`, `// bhatiya -> bhatia`],
            [`// doubled letters: swiggy -> swigy`, `// doubled letters: jaggery -> jagery`],
            [`// swigy -> swigi, matching swiggi`, `// jagery -> jageri, matching jaggeri`],
            [` * first. Adds near-misses and one name containing the other ("Dholakia" vs
 * "Dholakia Ventures")`, ` * first. Adds near-misses and one name containing the other ("Bhatia" vs
 * "Bhatia Ventures")`],
        ],
    },
    {
        file: 'src/components/common/DuplicateCompanyWarning.tsx',
        edits: [[`"Dholakiya" when "Dholakia" exists`, `"Bhatiya" when "Bhatia" exists`]],
    },
    {
        file: 'src/lib/reply-draft.ts',
        edits: [[`// "This email is a standard automated rejection. Dholakia Ventures is a VC`, `// "This email is a standard automated rejection. Example Capital is a VC`]],
    },
    {
        file: 'src/lib/legal-tracker.ts',
        edits: [[` * "Search by company, DV entity, document type,`, ` * "Search by company, investing entity, document type,`]],
    },
    {
        file: 'src/app/analytics/page.tsx',
        edits: [[`    // DVPL followed by a syndicate follow-on lands in both buckets with the`, `    // An entity investment followed by a syndicate follow-on lands in both buckets with the`]],
    },
    {
        file: 'src/components/common/InvestmentEntitySelect.tsx',
        edits: [[` * same entity was called DVPL on one page and DVLLP on another.`, ` * same entity was called one name on one page and another elsewhere.`]],
    },
    {
        file: 'src/components/legal/LegalDashboard.tsx',
        edits: [[`// how the same entity ended up called DVPL here and DVLLP there.`, `// how the same entity ended up called one thing here and another there.`]],
    },
    {
        file: 'src/lib/stock-quote.ts',
        edits: [[`"Swiggy Ltd"`, `"Reliance Industries Ltd"`]],
    },
    {
        file: 'src/lib/mock-data.ts',
        edits: [
            ['Vikram Dholakia', 'Vikram Rao', 2],
            ['@dv.com', '@example.com', 5],
            [`{ id: 'ds1', name: 'Rajesh Gupta' }`, `{ id: 'ds1', name: 'Ramesh Iyer' }`],
        ],
    },

    // ── SQL: structure kept, the original firm's data dropped ──
    {
        file: 'supabase/migrations/*_schema.sql',
        edits: [['-- Dholakia Ventures — Dealflow Platform Database Schema', '-- Dealflow Platform Database Schema']],
    },
    {
        file: 'supabase/migrations/*_shared-records.sql',
        edits: [['(localStorage keys dholakia.fund.v1 and dholakia.legal.v1)', '(localStorage keys <firm>.fund.v1 and <firm>.legal.v1)']],
    },
    {
        file: 'supabase/migrations/*_investment-vehicle.sql',
        edits: [['-- investment_vehicle: Dravya Personal / DVPL / DVFZ LLC / DV DMCC / Syndicate.', "-- investment_vehicle: one of the firm's own entities, or Syndicate."]],
    },
    {
        file: 'supabase/migrations/*_company-dv-total-shares.sql',
        edits: [['-- Company-level override for "Total Shares Owned by DV".', '-- Company-level override for "Total Shares Owned by <firm>".']],
    },
    {
        file: 'supabase/migrations/*_dv-total-shares.sql',
        edits: [
            ['-- Total shares owned by DV after each follow-on round.', '-- Total shares owned by the firm after each follow-on round.'],
            ["-- count of DV's holdings after the round closes.", "-- count of the firm's holdings after the round closes."],
        ],
    },
    {
        file: 'supabase/migrations/*_entry-date.sql',
        edits: [['-- Separates the business event (when DV entered the cap table) from', '-- Separates the business event (when the firm entered the cap table) from']],
    },
    {
        file: 'supabase/migrations/*_investment-vehicle-list.sql',
        edits: [[`-- Seeded with the fixed vehicles; anything else is added from the UI.

CREATE TABLE`, `-- Seeded per firm (*_vc_firm_seed.sql) with the firm's own entities;
-- anything else is added from the UI.

CREATE TABLE`], [`

INSERT INTO public.investment_vehicles (organization_id, name)
SELECT '00000000-0000-0000-0000-000000000001', v
FROM (VALUES ('Dravya Personal'), ('DVPL'), ('DVFZ LLC'), ('DV DMCC'), ('Syndicate')) AS t(v)
ON CONFLICT (organization_id, name) DO NOTHING;`, ``]],
    },
    {
        file: 'supabase/migrations/*_investment-instrument.sql',
        edits: [[`INSERT INTO public.investment_instruments (organization_id, name)
SELECT '00000000-0000-0000-0000-000000000001', v
FROM (VALUES ('CCPS'), ('CCD'), ('Debt'), ('Common Equity')) AS t(v)
ON CONFLICT (organization_id, name) DO NOTHING;`, `-- Seeded per firm, with this firm's organization id (*_vc_firm_seed.sql).`]],
    },
    {
        file: 'supabase/migrations/*_stock-quote-url.sql',
        edits: [[`

UPDATE public.companies SET stock_quote_url = 'https://www.google.com/finance/quote/SWIGGY:NSE'
WHERE id = 'debfc219-e7f0-4932-a69e-f234ff5ea4b4' AND stock_quote_url IS NULL;

UPDATE public.companies SET stock_quote_url = 'https://www.google.com/finance/quote/JARO:NSE'
WHERE id = 'f99f81ff-2a96-40e2-9c64-4d2d250ee1e8' AND stock_quote_url IS NULL;`, ``]],
    },
    {
        file: 'supabase/migrations/*_fund-permission.sql',
        edits: [[`

-- Verify
SELECT email, role, 'fund' = ANY(permissions) AS has_fund, permissions
FROM profiles
ORDER BY email;`, ``]],
    },

    // ── Scripts ──
    {
        file: 'scripts/import-notion-deals.mjs',
        edits: [[`const ORGANIZATION_ID = '00000000-0000-0000-0000-000000000001';`,
                 `// This firm's organization, read from the config block in src/lib/vc-config.ts.
const ORGANIZATION_ID = JSON.parse(readFileSync(new URL('../src/lib/vc-config.ts', import.meta.url), 'utf8')
    .split('/* @vc-config:begin */')[1].split('/* @vc-config:end */')[0]).organizationId;`]],
    },
    {
        file: 'scripts/inspect-sheet.mjs',
        edits: [[`"/path/to/WhiteINC SHA Rights Grid.xlsx"`, `"/path/to/SHA Rights Grid.xlsx"`]],
    },
    {
        // portfolio-utils now imports the firm config, so its test output needs
        // the same import rewriting every other suite already uses.
        file: 'package.json',
        edits: [
            [`"name": "dealflow-app",`, `"name": "vc-platform-template",`],
            [`mv -f .portfolio-test/portfolio-utils.js .portfolio-test/portfolio-utils.mjs && node scripts/verify-overrides.mjs`,
             `node scripts/fix-test-imports.mjs .portfolio-test && node scripts/verify-overrides.mjs`],
            [`"lint": "eslint",`, `"lint": "eslint",
    "check:isolation": "node scripts/vc-isolation-check.mjs",`],
        ],
    },
    {
        file: '.env.example',
        edits: [[`# Copy to .env.local for local dev. In production, set these in
# Vercel → Project → Settings → Environment Variables.`, `# Copy to .env.local for local dev. In production, set these in
# Vercel → Project → Settings → Environment Variables.
#
# Every value below belongs to THIS firm alone: its own Supabase project, its
# own Google OAuth client, its own Gmail sender, Gemini key and WhatsApp app.
# The app refuses to run when the Supabase values point at any project other
# than the one pinned in src/lib/vc-config.ts, and \`npm run check:isolation\`
# rejects credentials reused from another firm or the original platform.`]],
    },
    {
        file: 'next.config.ts',
        edits: [[`import type { NextConfig } from "next";`, `import type { NextConfig } from "next";
import { checkSupabaseIsolation, isolationMessage } from "./src/lib/supabase-guard";`],
            [`export default nextConfig;`, `// The build is the first place a deployment can be caught pointing at the
// wrong Supabase project, before NEXT_PUBLIC_SUPABASE_URL is baked into the
// browser bundle — so a build, a dev server or a start with this firm's
// Supabase env missing or wrong stops here. The service-role key is checked
// when present (Vercel provides it at build time; a CI build may not).
export default async function config(): Promise<NextConfig> {
  const report = await checkSupabaseIsolation({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NODE_ENV: process.env.NODE_ENV,
  }, { server: !!process.env.SUPABASE_SERVICE_ROLE_KEY });
  if (!report.ok) throw new Error(isolationMessage(report.problems));
  return nextConfig;
}`]],
    },
    // Every cookie-backed Supabase client: refuses any project but this firm's,
    // and keeps its session in a cookie named for the firm (SESSION_COOKIE),
    // so two firms on one host never share or overwrite a session.
    {
        file: 'src/lib/supabase/client.ts',
        imports: [['@/lib/supabase-guard', 'assertSupabaseTarget'], [CFG, 'SESSION_COOKIE']],
        edits: [
            [`export function createClient() {
    return createBrowserClient(`, `export function createClient() {
    assertSupabaseTarget(SUPABASE_URL);
    return createBrowserClient(`],
            [`createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);`, `createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY, { cookieOptions: { name: SESSION_COOKIE } });`],
        ],
    },
    {
        file: 'src/lib/supabase/server.ts',
        imports: [['@/lib/supabase-guard', 'assertSupabaseTarget'], [CFG, 'SESSION_COOKIE']],
        edits: [
            [`export async function createClient() {
    const cookieStore = await cookies();`, `export async function createClient() {
    assertSupabaseTarget(SUPABASE_URL);
    const cookieStore = await cookies();`],
            [`        SUPABASE_ANON_KEY,
        {
            cookies: {`, `        SUPABASE_ANON_KEY,
        {
            cookieOptions: { name: SESSION_COOKIE },
            cookies: {`],
        ],
    },
    {
        file: 'src/lib/supabase/middleware.ts',
        imports: [[CFG, 'SESSION_COOKIE']],
        edits: [[`        SUPABASE_ANON_KEY,
        {
            cookies: {`, `        SUPABASE_ANON_KEY,
        {
            cookieOptions: { name: SESSION_COOKIE },
            cookies: {`]],
    },
    {
        file: 'src/app/api/auth/google/callback/route.ts',
        imports: [[CFG, 'SESSION_COOKIE']],
        edits: [[`            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {`, `            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookieOptions: { name: SESSION_COOKIE },
                cookies: {`]],
    },
    {
        file: 'src/lib/api-auth.ts',
        imports: [['@/lib/supabase-guard', 'assertSupabaseTarget'], [CFG, 'SESSION_COOKIE']],
        edits: [
            [`function serviceClient() {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return null;
    return createSupabaseClient(`, `function serviceClient() {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return null;
    assertSupabaseTarget(SUPABASE_URL);
    return createSupabaseClient(`],
            [`    const client = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        cookies: {`, `    const client = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        cookieOptions: { name: SESSION_COOKIE },
        cookies: {`],
        ],
    },
];

// ─── Hard-coded organization id → the firm's own ────────────────────────
// 37 files declared the original firm's organization UUID as a constant.
export const ORG_ID_LITERAL = '00000000-0000-0000-0000-000000000001';

// ─── CSS: brand colour literals → the tokens brand-theme.ts sets ────────
export const CSS_FILE = 'src/app/globals.css';

// ─── Names of real deals, companies, people and entities ────────────────
// Applied to every text file after EDITS. `word` matches only as a whole
// token (letters and digits on neither side; underscores count as a break,
// so "BrightX_Deck.pdf" is caught too).
export const ANONYMISE = [
    // Per-scope variants of the original firm's name, in test fixtures only.
    { scope: /^scripts\/verify-(company-dedupe|email-matching|deck-report)\.mjs$/, pairs: [
        ['Dholakiya', 'Bhatiya'], ['Dholakia', 'Bhatia'], ['DHOLAKIA', 'BHATIA'], ['Dolakya', 'Batya'],
    ] },
    { scope: /^scripts\//, pairs: [
        ['Dravya Dholakia', 'Asha Mehta'], ['dravya-dholakia', 'asha-mehta'],
        ['DHOLAKIA VENTURES', 'EXAMPLE CAPITAL'], ['Dholakia Ventures', 'Example Capital'],
        ['dholakia ventures', 'example capital'], ['dholakia-ventures', 'example-capital'],
        ['Dholakia &amp; Co', 'Mehta &amp; Co'], ['Dholakia & Co', 'Mehta & Co'],
        ['dd bank for ayush.xlsx', 'bank statements.xlsx'],
        ['addressed to "Aayush"', 'addressed to "Riya"'],
        ['<> DV @', '<> EC @'],
        ['dvfz llc', 'ecfz llc'],
    ] },
    { scope: /^scripts\//, word: true, pairs: [
        ['Swiggy', 'Jaggery'], ['Swiggi', 'Jaggeri'],
    ] },
    // Everywhere: deal-flow companies, portfolio companies, co-investors, people.
    { scope: /.*/, word: true, pairs: [
        ['Aayush Jha', 'Riya Shah'], ['Aayush', 'Riya'], ['Nishant', 'Priya'],
        ['Dravya', 'Asha'], ['DRAVYA', 'ASHA'],
        ['StrainX', 'BrightX'], ['Strain X', 'Bright X'], ['strain-x', 'bright-x'], ['strainx', 'brightx'],
        ['Veyra', 'Velora'], ['WebLedger', 'LedgerLoop'], ['HEVA AI', 'Orbit AI'],
        ['Flipspaces', 'Roomcraft'], ['Dhiwise', 'Codewise'], ['Nooble', 'Quillo'], ['SPARROW', 'ORION'],
        ['WhiteInc', 'Acme'], ['WhiteINC', 'Acme'], ['EMBER', 'NORTHWIND'], ['Ember', 'Northwind'],
        ['1Mhnr', 'EXAMPLE1'], ['rc have right', 'lead has right'],
        ['SWIGGY', 'RELIANCE'], ['JARO', 'TCS'],
        ['DV LLP', 'EC LLP'], ['DV FZ LLC', 'EC FZ LLC'], ['DV FZ-LLC', 'EC FZ-LLC'], ['ledger-dv-fz-llc', 'ledger-ec-fz-llc'],
        ['DV/2025/114', 'EC/2025/114'], ['DVPL', 'ECPL'], ['dvpl', 'ecpl'], ['DVFZ LLC', 'ECFZ LLC'],
        ['dvfz-llc', 'ecfz-llc'], ['DVLLP', 'ECLLP'],
    ] },
];

// ─── Must not survive anywhere ──────────────────────────────────────────
// Checked over every file after the sync; any hit stops it. (The original
// firm's Supabase project ref is checked separately, by its fingerprint.)
export const FORBIDDEN = [
    /dholakia/i, /dholakiya/i, /dravya/i, /aayush/i, /nishant/i, /batra/i,
    /\bDVPL\b/i, /\bDVFZ\b/i, /\bDV DMCC\b/i, /\bDVLLP\b/i, /\bDV\b/,
    // Lower-case "dv" as a word (inside a regex, a phrase list) — but not the
    // schema's dv_total_shares / dv-total-shares names, which are structure.
    /(?<![\w./-])dv(?![\w-])/,
    /swiggy/i, /whiteinc/i, /strainx/i, /flipspaces/i, /dhiwise/i, /nooble/i, /\bveyra\b/i, /webledger/i,
    /vc-software\.vercel\.app/i, /VC-SAAS/,
    /debfc219-e7f0-4932-a69e-f234ff5ea4b4/, /f99f81ff-2a96-40e2-9c64-4d2d250ee1e8/,
    new RegExp(ORG_ID_LITERAL),
];
