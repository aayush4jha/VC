// The firm configuration: how the factory builds it, writes it into an
// instance as src/lib/vc-config.ts, and reads it back.
//
// That TypeScript file is the single source of a firm's identity inside an
// instance. Its config block is plain JSON between two markers, which is what
// lets the factory read it back without evaluating TypeScript.

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { EMAIL, PROJECT_REF, initials, normalizeHex, slugify } from './util.mjs';

export const CONFIG_FILE = 'src/lib/vc-config.ts';
const BEGIN = '/* @vc-config:begin */';
const END = '/* @vc-config:end */';

// The original platform's palette, kept as the default so a firm that names no
// colours gets the interface exactly as it was designed.
export const DEFAULT_PRIMARY = '#6366f1';
export const DEFAULT_SECONDARY = '#8b5cf6';
export const CURRENCIES = ['INR', 'AED', 'USD'];

/**
 * Builds a complete, validated config from create-vc options. Throws with a
 * message naming the bad field.
 */
export function buildConfig(opts) {
    const firmName = String(opts.firmName || '').trim().replace(/\s+/g, ' ');
    if (!firmName) throw new Error('A firm name is required, e.g. npm run create-vc -- "ABC Ventures"');
    if (firmName.length > 80) throw new Error('Firm name is longer than 80 characters');

    const firmSlug = opts.slug ? slugify(opts.slug) : slugify(firmName);
    if (!firmSlug || firmSlug.length < 2) throw new Error(`Cannot derive a URL slug from "${firmName}" — pass --slug`);

    const config = {
        firmName,
        firmSlug,
        shortName: String(opts.shortName || initials(firmName)).trim().slice(0, 6),
        productName: String(opts.productName || 'Deal Flow Management').trim(),
        tagline: String(opts.tagline || '').trim(),
        logo: '/assets/logo.svg',
        primaryColor: normalizeHex(opts.primaryColor, '--primary-color') || DEFAULT_PRIMARY,
        secondaryColor: normalizeHex(opts.secondaryColor, '--secondary-color') || DEFAULT_SECONDARY,
        supportEmail: String(opts.supportEmail || '').trim(),
        emailDomain: String(opts.domain || '').trim().toLowerCase().replace(/^@/, ''),
        pipelineEmail: '',
        superAdminEmails: [],
        organizationId: opts.organizationId || randomUUID(),
        supabaseProjectRef: null,
        investmentEntities: [],
        features: { whatsapp: opts.whatsapp !== false },
    };

    if (config.emailDomain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(config.emailDomain)) {
        throw new Error(`--domain must look like abcventures.com (got "${opts.domain}")`);
    }
    config.pipelineEmail = String(opts.pipelineEmail || (config.emailDomain ? `pipeline@${config.emailDomain}` : '')).trim().toLowerCase();

    const admins = [].concat(opts.adminEmail || []).flatMap(v => String(v).split(',')).map(s => s.trim().toLowerCase()).filter(Boolean);
    config.superAdminEmails = [...new Set(admins)];

    const currency = String(opts.currency || 'INR').toUpperCase();
    if (!CURRENCIES.includes(currency)) throw new Error(`--currency must be one of ${CURRENCIES.join(', ')}`);
    const entities = opts.entities
        ? String(opts.entities).split(',').map(s => s.trim()).filter(Boolean)
        : [firmName];
    config.investmentEntities = entities.map(name => ({ name, currency }));

    validateConfig(config);
    return config;
}

// Optional parts of the platform a firm can switch off. A config written
// before a switch existed gets its default, which is the original behaviour.
export const FEATURE_DEFAULTS = { whatsapp: true };

export function validateConfig(config) {
    config.features = { ...FEATURE_DEFAULTS, ...(config.features || {}) };
    const problems = [];
    for (const [k, v] of Object.entries(config.features)) {
        if (!(k in FEATURE_DEFAULTS)) problems.push(`features.${k} is not a known feature (${Object.keys(FEATURE_DEFAULTS).join(', ')})`);
        else if (typeof v !== 'boolean') problems.push(`features.${k} must be true or false`);
    }
    const req = (k) => { if (typeof config[k] !== 'string' || !config[k].trim()) problems.push(`${k} is required`); };
    ['firmName', 'firmSlug', 'shortName', 'productName', 'logo', 'primaryColor', 'secondaryColor', 'organizationId'].forEach(req);
    // The name goes into email display names ("Firm" <addr>) and HTML bodies.
    for (const k of ['firmName', 'shortName', 'productName', 'tagline']) {
        if (/["<>\r\n\\`$]/.test(config[k] || '')) problems.push(`${k} may not contain quotes, angle brackets, backslashes, backticks, $ or line breaks`);
    }
    if (config.firmSlug && config.firmSlug !== slugify(config.firmSlug)) problems.push(`firmSlug "${config.firmSlug}" is not URL-safe`);
    for (const k of ['primaryColor', 'secondaryColor']) if (config[k] && !/^#[0-9a-f]{6}$/i.test(config[k])) problems.push(`${k} must be #rrggbb`);
    for (const k of ['supportEmail', 'pipelineEmail']) if (config[k] && !EMAIL.test(config[k])) problems.push(`${k} "${config[k]}" is not an email address`);
    if (!Array.isArray(config.superAdminEmails)) problems.push('superAdminEmails must be an array');
    else for (const e of config.superAdminEmails) if (!EMAIL.test(e)) problems.push(`superAdminEmails: "${e}" is not an email address`);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(config.organizationId || '')) problems.push('organizationId must be a UUID');
    if (config.supabaseProjectRef !== null && config.supabaseProjectRef !== 'local' && !PROJECT_REF.test(config.supabaseProjectRef || '')) {
        problems.push('supabaseProjectRef must be null, "local", or a 20-character project ref');
    }
    if (!Array.isArray(config.investmentEntities) || config.investmentEntities.length === 0) problems.push('investmentEntities needs at least one entity');
    else for (const e of config.investmentEntities) {
        if (!e?.name) problems.push('every investment entity needs a name');
        if (!CURRENCIES.includes(e?.currency)) problems.push(`investment entity "${e?.name}" has an unsupported currency`);
        if (/^syndicate$/i.test(e?.name || '')) problems.push('"Syndicate" is added automatically; do not list it as an entity');
    }
    if (problems.length) throw new Error(`Invalid firm config:\n  - ${problems.join('\n  - ')}`);
    return config;
}

// Key order in the written file — identity first, then branding, then wiring.
const KEY_ORDER = [
    'firmName', 'firmSlug', 'shortName', 'productName', 'tagline', 'logo', 'primaryColor', 'secondaryColor',
    'supportEmail', 'emailDomain', 'pipelineEmail', 'superAdminEmails',
    'organizationId', 'supabaseProjectRef', 'investmentEntities', 'features',
];

function ordered(config) {
    const out = {};
    for (const k of KEY_ORDER) out[k] = config[k];
    for (const k of Object.keys(config)) if (!(k in out)) out[k] = config[k];
    return out;
}

export function renderConfigTs(config) {
    validateConfig(config);
    const json = JSON.stringify(ordered(config), null, 4);
    return `// ──────────────────────────────────────────────────────────────────────────
// Firm configuration — the one place this instance's identity and branding
// live. Every firm name, colour, address and ID the platform shows or uses is
// read from here; nothing else in src/ names a firm.
//
// Written by the VC Platform Factory (npm run create-vc). The block between
// the @vc-config markers is plain JSON so the factory can read it back: keep
// double quotes and no trailing commas when editing it by hand.
//
// supabaseProjectRef pins this instance to exactly one Supabase project. It is
// set by provisioning or \`npm run vc:link\`, and the app refuses to serve when
// NEXT_PUBLIC_SUPABASE_URL points anywhere else (see supabase-guard.ts).
// organizationId is this firm's own row in its own database; it is generated
// per firm, so no two instances ever share one.
// ──────────────────────────────────────────────────────────────────────────

export type EntityCurrency = 'INR' | 'AED' | 'USD';

export interface InvestmentEntityConfig {
    name: string;
    currency: EntityCurrency;
}

export interface VcConfig {
    firmName: string;
    firmSlug: string;
    /** Abbreviation used in compact labels ("Total shares owned by AV"). */
    shortName: string;
    productName: string;
    tagline: string;
    /** Path under public/ or an absolute URL. */
    logo: string;
    primaryColor: string;
    secondaryColor: string;
    supportEmail: string;
    emailDomain: string;
    /** The inbox Gmail ingestion watches (to:<address>). Empty disables it. */
    pipelineEmail: string;
    /** Always treated as admins, even before a profile row exists. */
    superAdminEmails: string[];
    organizationId: string;
    supabaseProjectRef: string | null;
    /** The firm's own investing entities. "Syndicate" is added automatically. */
    investmentEntities: InvestmentEntityConfig[];
    /** Optional parts of the platform. Off removes the feature from the UI and its API. */
    features: {
        /** The WhatsApp bot: send decks and deals to the platform from a phone. */
        whatsapp: boolean;
    };
}

export const VC_CONFIG: VcConfig = ${BEGIN} ${json} ${END};

// ─── Derived values ─────────────────────────────────────────────────────

/** Lower-case words of the firm's name and its abbreviation ("abc", "ventures", "av"). */
export const FIRM_NAME_WORDS: string[] = Array.from(new Set(
    [...VC_CONFIG.firmName.toLowerCase().split(/[^a-z0-9]+/), VC_CONFIG.shortName.toLowerCase()]
        .filter(w => w.length >= 2),
));

/**
 * The firm's abbreviation as it appears in its own paperwork, lower-cased:
 * bookkeeping heads ("FUND TRANSFER AV"), term sheets ("shares issued to AV").
 */
export const FIRM_ABBREVIATION: string = VC_CONFIG.shortName.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Investment vehicles offered by default: the firm's entities, then Syndicate. */
export const INVESTMENT_VEHICLE_NAMES: string[] = [
    ...VC_CONFIG.investmentEntities.map(e => e.name),
    'Syndicate',
];

/**
 * Browser-storage key scoped to this firm. Two instances served from the same
 * origin (localhost:3000 in development) must never read each other's cached
 * mail, filters or records.
 */
export function firmStorageKey(key: string): string {
    return \`\${VC_CONFIG.firmSlug}.\${key}\`;
}

/**
 * The cookie this firm's Supabase session lives in. Named for the firm, not
 * the project host, so two firms on one host (localhost in development, or
 * two local Supabase stacks on 127.0.0.1) can never read or overwrite each
 * other's session.
 */
export const SESSION_COOKIE: string = \`sb-\${VC_CONFIG.firmSlug}-auth-token\`;

export function isSuperAdminEmail(email?: string | null): boolean {
    if (!email) return false;
    const e = email.toLowerCase();
    return VC_CONFIG.superAdminEmails.some(admin => admin.toLowerCase() === e);
}
`;
}

export function parseConfigTs(text, file = CONFIG_FILE) {
    const start = text.indexOf(BEGIN);
    const end = text.indexOf(END);
    if (start === -1 || end === -1 || end < start) {
        throw new Error(`${file}: the @vc-config markers are missing — regenerate the file with the factory`);
    }
    const json = text.slice(start + BEGIN.length, end);
    try {
        return JSON.parse(json);
    } catch (err) {
        throw new Error(`${file}: the config block is not valid JSON (${err.message}). Keep double quotes and no trailing commas.`);
    }
}

export function readInstanceConfig(instanceDir) {
    const file = path.join(instanceDir, CONFIG_FILE);
    return validateConfig(parseConfigTs(fs.readFileSync(file, 'utf8'), file));
}

export function writeInstanceConfig(instanceDir, config) {
    const file = path.join(instanceDir, CONFIG_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderConfigTs(config));
}

/** The placeholder config the template itself carries. Never deployable: no project is pinned. */
export function templateConfig() {
    return {
        firmName: 'Your Firm Name',
        firmSlug: 'your-firm',
        shortName: 'YF',
        productName: 'Deal Flow Management',
        tagline: '',
        logo: '/assets/logo.svg',
        primaryColor: DEFAULT_PRIMARY,
        secondaryColor: DEFAULT_SECONDARY,
        supportEmail: '',
        emailDomain: '',
        pipelineEmail: '',
        superAdminEmails: [],
        organizationId: '00000000-0000-0000-0000-000000000000',
        supabaseProjectRef: null,
        investmentEntities: [{ name: 'Your Firm Name', currency: 'INR' }],
        features: { ...FEATURE_DEFAULTS },
    };
}
