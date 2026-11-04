// Shared by the explore and record scripts: a signed-in XYZ Capital browser.
// Credentials are read from the demo firm's own files and never printed.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

export const FIRM_DIR = '/Users/aayushjha/Desktop/VC/demo-clients/xyz-capital';
export const BASE = 'http://localhost:3102';
export const SLUG = 'xyz-capital';
export const ADMIN_EMAIL = 'partner@xyzcapital.com';

function env() {
    return Object.fromEntries(fs.readFileSync(path.join(FIRM_DIR, '.env.local'), 'utf8').split('\n')
        .filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

/** The session cookie the app's browser client would set after sign-in. */
export async function sessionCookies() {
    const e = env();
    const password = fs.readFileSync(path.join(FIRM_DIR, '.demo-admin-password'), 'utf8').trim();
    const res = await fetch(`${e.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST', headers: { apikey: e.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ email: ADMIN_EMAIL, password }),
    });
    const session = await res.json();
    if (!session.access_token) throw new Error('demo sign-in failed');
    const name = `sb-${SLUG}-auth-token`;
    const value = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
    const chunks = value.match(/.{1,3180}/g);
    const named = chunks.length === 1 ? [[name, value]] : chunks.map((c, i) => [`${name}.${i}`, c]);
    return named.map(([n, v]) => ({ name: n, value: v, domain: 'localhost', path: '/', sameSite: 'Lax' }));
}

// Development-only chrome that a production deployment does not have.
export const HIDE_DEV_CHROME = `
  nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }
`;

// A Chrome for Testing build already in Playwright's cache, so nothing is downloaded.
export const CHROME = '/Users/aayushjha/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

export async function launch({ headless = true } = {}) {
    const browser = await chromium.launch({ headless, executablePath: CHROME, args: ['--force-color-profile=srgb', '--hide-scrollbars', '--font-render-hinting=none'] });
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light' });
    await context.addCookies(await sessionCookies());
    await context.addInitScript((css) => {
        const add = () => { const s = document.createElement('style'); s.textContent = css; document.documentElement.appendChild(s); };
        if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add);
    }, HIDE_DEV_CHROME);
    return { browser, context };
}
