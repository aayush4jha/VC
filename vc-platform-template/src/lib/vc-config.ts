// ──────────────────────────────────────────────────────────────────────────
// Firm configuration — the one place this instance's identity and branding
// live. Every firm name, colour, address and ID the platform shows or uses is
// read from here; nothing else in src/ names a firm.
//
// Written by the VC Platform Factory (npm run create-vc). The block between
// the @vc-config markers is plain JSON so the factory can read it back: keep
// double quotes and no trailing commas when editing it by hand.
//
// supabaseProjectRef pins this instance to exactly one Supabase project. It is
// set by provisioning or `npm run vc:link`, and the app refuses to serve when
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

export const VC_CONFIG: VcConfig = /* @vc-config:begin */ {
    "firmName": "Your Firm Name",
    "firmSlug": "your-firm",
    "shortName": "YF",
    "productName": "Deal Flow Management",
    "tagline": "",
    "logo": "/assets/logo.svg",
    "primaryColor": "#6366f1",
    "secondaryColor": "#8b5cf6",
    "supportEmail": "",
    "emailDomain": "",
    "pipelineEmail": "",
    "superAdminEmails": [],
    "organizationId": "00000000-0000-0000-0000-000000000000",
    "supabaseProjectRef": null,
    "investmentEntities": [
        {
            "name": "Your Firm Name",
            "currency": "INR"
        }
    ],
    "features": {
        "whatsapp": true
    }
} /* @vc-config:end */;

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
    return `${VC_CONFIG.firmSlug}.${key}`;
}

/**
 * The cookie this firm's Supabase session lives in. Named for the firm, not
 * the project host, so two firms on one host (localhost in development, or
 * two local Supabase stacks on 127.0.0.1) can never read or overwrite each
 * other's session.
 */
export const SESSION_COOKIE: string = `sb-${VC_CONFIG.firmSlug}-auth-token`;

export function isSuperAdminEmail(email?: string | null): boolean {
    if (!email) return false;
    const e = email.toLowerCase();
    return VC_CONFIG.superAdminEmails.some(admin => admin.toLowerCase() === e);
}
