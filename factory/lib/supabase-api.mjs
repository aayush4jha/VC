// Supabase Management API client — creates and configures each firm's own
// project. https://supabase.com/docs/reference/api
//
// Authenticated with a personal access token (SUPABASE_ACCESS_TOKEN) read from
// the environment. The token is never written into any instance.

const DEFAULT_BASE = 'https://api.supabase.com';

export class SupabaseManagementApi {
    constructor({ token, baseUrl = process.env.SUPABASE_API_URL || DEFAULT_BASE, fetchImpl = fetch } = {}) {
        if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is not set. Create one at https://supabase.com/dashboard/account/tokens');
        this.token = token;
        this.baseUrl = baseUrl.replace(/\/+$/, '');
        this.fetch = fetchImpl;
    }

    async request(method, path, body, { retries = 4 } = {}) {
        for (let attempt = 0; ; attempt++) {
            let res;
            try {
                res = await this.fetch(`${this.baseUrl}${path}`, {
                    method,
                    headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
            } catch (err) {
                if (attempt < retries) { await sleep(backoff(attempt)); continue; }
                throw new Error(`${method} ${path}: ${err.message}`);
            }
            if ((res.status === 429 || res.status >= 500) && attempt < retries) {
                await sleep(backoff(attempt));
                continue;
            }
            const text = await res.text();
            let data;
            try { data = text ? JSON.parse(text) : null; } catch { data = text; }
            if (!res.ok) {
                const message = (data && (data.message || data.error || data.msg)) || text || res.statusText;
                const err = new Error(`${method} ${path} → ${res.status}: ${typeof message === 'string' ? message : JSON.stringify(message)}`);
                err.status = res.status;
                throw err;
            }
            return data;
        }
    }

    listOrganizations() {
        return this.request('GET', '/v1/organizations');
    }

    /** POST /v1/projects. Returns { ref, id, status, ... }. */
    createProject({ name, organizationSlug, dbPass, region }) {
        return this.request('POST', '/v1/projects', {
            name,
            organization_slug: organizationSlug,
            db_pass: dbPass,
            region_selection: { type: 'specific', code: region },
        }, { retries: 0 }); // never retry a create: a retry could make a second project
    }

    getProject(ref) {
        return this.request('GET', `/v1/projects/${ref}`);
    }

    async waitForHealthy(ref, { timeoutMs = 15 * 60_000, intervalMs = 5000, onStatus = () => {} } = {}) {
        const started = Date.now();
        let last;
        for (;;) {
            const project = await this.getProject(ref);
            if (project.status !== last) { onStatus(project.status); last = project.status; }
            if (project.status === 'ACTIVE_HEALTHY') return project;
            if (['INIT_FAILED', 'REMOVED', 'RESTORE_FAILED', 'PAUSE_FAILED'].includes(project.status)) {
                throw new Error(`Project ${ref} entered status ${project.status}`);
            }
            if (Date.now() - started > timeoutMs) throw new Error(`Project ${ref} was not healthy after ${Math.round(timeoutMs / 60000)} minutes (status ${project.status})`);
            await sleep(intervalMs);
        }
    }

    /**
     * The project's API keys: { anon, serviceRole }. Prefers the legacy JWT
     * keys the app's supabase-js clients were written against, and falls back
     * to the newer publishable/secret pair.
     */
    async getApiKeys(ref) {
        const keys = await this.request('GET', `/v1/projects/${ref}/api-keys?reveal=true`);
        const legacy = (name) => keys.find(k => k.name === name && (!k.type || k.type === 'legacy'))?.api_key;
        const ofType = (type) => keys.find(k => k.type === type)?.api_key;
        const anon = legacy('anon') || ofType('publishable');
        const serviceRole = legacy('service_role') || ofType('secret');
        if (!anon || !serviceRole) throw new Error(`Project ${ref} returned no usable anon/service keys yet`);
        return { anon, serviceRole };
    }

    runQuery(ref, query) {
        return this.request('POST', `/v1/projects/${ref}/database/query`, { query });
    }

    updateAuthConfig(ref, config) {
        return this.request('PATCH', `/v1/projects/${ref}/config/auth`, config);
    }
}

function backoff(attempt) {
    return Math.min(30_000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 250);
}

export function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
