// Test helpers: a throwaway Postgres, fake Supabase keys, and the CLI run
// against a scratch clients directory. Nothing here touches the real
// vc-clients/, any real Supabase project, or the original platform.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT_DIR } from '../lib/util.mjs';

export function tempDir(prefix = 'vc-test-') {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** An unsigned JWT with the given payload — enough for code that only decodes keys. */
export function fakeJwt(payload) {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: 'supabase', iat: 1700000000, exp: 2000000000, ...payload })}.c2lnbmF0dXJl`;
}

/** A syntactically valid project ref no real project is likely to have. */
export function fakeRef(seed) {
    return (seed + 'zzzzzzzzzzzzzzzzzzzz').toLowerCase().replace(/[^a-z0-9]/g, 'z').slice(0, 20);
}

/** Runs a factory command with its own clients dir. Returns { status, stdout, stderr }. */
export function factory(args, { clientsDir, env = {} } = {}) {
    const r = spawnSync(process.execPath, args, {
        cwd: ROOT_DIR,
        env: { ...process.env, SUPABASE_ACCESS_TOKEN: '', NO_COLOR: '1', VC_CLIENTS_DIR: clientsDir, ...env },
        encoding: 'utf8',
    });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}

// ─── Throwaway Postgres ─────────────────────────────────────────────────

export function findPgBin() {
    const candidates = [
        process.env.PG_BIN,
        ...['17', '16', '15'].flatMap(v => [`/opt/homebrew/opt/postgresql@${v}/bin`, `/usr/local/opt/postgresql@${v}/bin`, `/usr/lib/postgresql/${v}/bin`]),
    ].filter(Boolean);
    try { candidates.unshift(execFileSync('pg_config', ['--bindir'], { encoding: 'utf8' }).trim()); } catch { /* not on PATH */ }
    return candidates.find(dir => fs.existsSync(path.join(dir, 'initdb')) && fs.existsSync(path.join(dir, 'psql'))) || null;
}

// The parts of a Supabase database the migrations rely on: its roles, the
// auth and storage schemas, the realtime publication, and its default grants
// (every public table is granted to anon and authenticated, so RLS is the
// only thing standing between the public key and the data — as in Supabase).
export const SUPABASE_STUB = `
DO $$ BEGIN
    -- Roles are cluster-wide: made once, shared by every database in the cluster.
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN NOINHERIT; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN NOINHERIT; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS; END IF;
END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb, created_at timestamptz DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '')::text $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, owner uuid, public boolean DEFAULT false,
    file_size_limit bigint, allowed_mime_types text[], created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE PUBLICATION supabase_realtime;
GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role(), auth.jwt() TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
`;

export class Postgres {
    constructor(bin) {
        this.bin = bin;
        this.root = tempDir('vc-pg-');
        this.data = path.join(this.root, 'data');
        this.socket = path.join(this.root, 's');
        fs.mkdirSync(this.socket);
        this.port = 55000 + Math.floor(Math.random() * 4000);
    }

    start() {
        execFileSync(path.join(this.bin, 'initdb'), ['-D', this.data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-locale'], { stdio: 'ignore' });
        // Unix socket only: no TCP listener, so it cannot collide with any other Postgres.
        execFileSync(path.join(this.bin, 'pg_ctl'), ['-D', this.data, '-w', '-l', path.join(this.root, 'log'),
            '-o', `-p ${this.port} -k ${this.socket} -c listen_addresses=''`, 'start'], { stdio: 'ignore' });
        return this;
    }

    stop() {
        try { execFileSync(path.join(this.bin, 'pg_ctl'), ['-D', this.data, '-m', 'immediate', 'stop'], { stdio: 'ignore' }); } catch { /* already down */ }
        fs.rmSync(this.root, { recursive: true, force: true });
    }

    createDb(name) {
        this.psql('postgres', `CREATE DATABASE ${name};`);
        this.psql(name, SUPABASE_STUB);
        return name;
    }

    /** Runs SQL; throws with psql's error on the first failure. */
    psql(db, sql, { file } = {}) {
        const args = ['-X', '-q', '-h', this.socket, '-p', String(this.port), '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-At', '-F', '\t'];
        const r = spawnSync(path.join(this.bin, 'psql'), file ? [...args, '-f', file] : args, { input: file ? undefined : sql, encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`psql (${db}) failed: ${r.stderr.trim()}`);
        return r.stdout.trim();
    }

    /** The rows of a single SELECT, as objects. */
    rows(db, select) {
        const out = this.psql(db, `SELECT coalesce(json_agg(t), '[]'::json) FROM (${select.replace(/;\s*$/, '')}) t;`);
        return JSON.parse(out || '[]');
    }

    dumpSchema(db) {
        const r = spawnSync(path.join(this.bin, 'pg_dump'), ['-h', this.socket, '-p', String(this.port), '-U', 'postgres', '-d', db,
            '--schema-only', '--no-owner', '--no-privileges', '-n', 'public'], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(r.stderr);
        return r.stdout;
    }
}
