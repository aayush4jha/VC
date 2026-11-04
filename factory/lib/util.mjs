// Small shared helpers for the factory. No dependencies: the factory must run
// on a bare Node 20+ install, before any instance has a node_modules.

import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FACTORY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT_DIR = path.resolve(FACTORY_DIR, '..');
export const TEMPLATE_DIR = path.join(ROOT_DIR, 'vc-platform-template');

/** Where instances live. Overridable so tests never touch the real vc-clients/. */
export function clientsDir() {
    return path.resolve(process.env.VC_CLIENTS_DIR || path.join(ROOT_DIR, 'vc-clients'));
}

export function sha256(value) {
    return createHash('sha256').update(String(value)).digest('hex');
}

export function randomSecret(bytes = 32) {
    return randomBytes(bytes).toString('hex');
}

/** "ABC Ventures & Co." -> "abc-ventures-co" */
export function slugify(name) {
    return String(name)
        .normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-')
        .slice(0, 48)
        .replace(/-+$/g, '');
}

/** "Dholakia Ventures" -> "DV", "XYZ" -> "XYZ", "a16z" -> "A1". At most three letters. */
export function initials(name) {
    const words = String(name).replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'VC';
    if (words.length === 1) {
        const w = words[0];
        return (w === w.toUpperCase() && w.length <= 4 ? w : w.slice(0, 2)).toUpperCase();
    }
    return words.slice(0, 3).map(w => w[0]).join('').toUpperCase();
}

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PROJECT_REF = /^[a-z0-9]{20}$/;

export function normalizeHex(value, label) {
    if (!value) return null;
    let v = String(value).trim();
    if (/^#?[0-9a-fA-F]{3}$/.test(v)) v = '#' + v.replace('#', '').split('').map(c => c + c).join('');
    if (!v.startsWith('#')) v = '#' + v;
    if (!HEX_COLOR.test(v)) throw new Error(`${label} must be a hex colour like #1d4ed8 (got "${value}")`);
    return v.toLowerCase();
}

/** Single-quoted SQL literal. Every string the factory puts in SQL goes through here. */
export function sqlString(value) {
    return `'${String(value).replace(/'/g, "''")}'`;
}

export function readJSON(file, fallback) {
    if (!fs.existsSync(file)) {
        if (fallback !== undefined) return fallback;
        throw new Error(`Missing ${file}`);
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeJSON(file, value) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

// ─── .env files ──────────────────────────────────────────────────────────

/** Parses KEY=value lines. Tolerates `KEY =value`, quotes and comments. */
export function parseEnv(text) {
    const out = {};
    for (const raw of String(text).split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!m) continue;
        let value = m[2].trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        } else {
            value = value.replace(/\s+#.*$/, '');
        }
        out[m[1]] = value;
    }
    return out;
}

export function readEnvFile(file) {
    return fs.existsSync(file) ? parseEnv(fs.readFileSync(file, 'utf8')) : {};
}

/**
 * Rewrites values in an env file in place, keeping its comments and order.
 * Keys not already present are appended.
 */
export function updateEnvFile(file, values) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\n+$/, '') : '';
    const seen = new Set();
    const lines = (text ? text.split(/\r?\n/) : []).map(line => {
        const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=/);
        if (m && Object.prototype.hasOwnProperty.call(values, m[1])) {
            seen.add(m[1]);
            return `${m[1]}=${values[m[1]] ?? ''}`;
        }
        return line;
    });
    for (const [k, v] of Object.entries(values)) if (!seen.has(k)) lines.push(`${k}=${v ?? ''}`);
    fs.writeFileSync(file, lines.join('\n').replace(/\n*$/, '\n'));
    // It holds secrets. (A mode passed to writeFileSync only applies to a new
    // file, and env files usually start life as a copy of .env.example.)
    fs.chmodSync(file, 0o600);
}

// ─── Supabase identifiers ────────────────────────────────────────────────

/** "https://abcdefghijklmnopqrst.supabase.co" -> "abcdefghijklmnopqrst"; null for anything else. */
export function projectRefFromUrl(url) {
    try {
        const u = new URL(String(url));
        const m = u.hostname.match(/^([a-z0-9]{20})\.supabase\.(co|in)$/);
        return m ? m[1] : null;
    } catch {
        return null;
    }
}

/** The payload of a legacy Supabase JWT key, or null for the newer sb_* keys and junk. */
export function decodeJwtPayload(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    try {
        return JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    } catch {
        return null;
    }
}

// ─── CLI ─────────────────────────────────────────────────────────────────

/** `--key value`, `--key=value` and bare `--flag` (true). `--no-x` sets x=false. */
export function parseArgs(argv) {
    const positional = [];
    const flags = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith('--')) { positional.push(a); continue; }
        const eq = a.indexOf('=');
        if (eq !== -1) { flags[camel(a.slice(2, eq))] = a.slice(eq + 1); continue; }
        const key = a.slice(2);
        if (key.startsWith('no-')) { flags[camel(key.slice(3))] = false; continue; }
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) { flags[camel(key)] = next; i++; }
        else flags[camel(key)] = true;
    }
    return { positional, flags };
}

function camel(s) {
    return s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

const COLOR = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (COLOR ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const c = { bold: paint(1), dim: paint(2), red: paint(31), green: paint(32), yellow: paint(33), cyan: paint(36) };

export function fail(message, code = 1) {
    console.error(`${c.red('✖')} ${message}`);
    process.exit(code);
}

/** Runs a CLI main(), turning thrown errors into a clean message instead of a stack. */
export async function runCli(main) {
    try {
        await main();
    } catch (err) {
        if (process.env.VC_DEBUG) console.error(err);
        fail(err?.message || String(err));
    }
}

/** Copies a directory tree, skipping anything `skip(relPath, dirent)` rejects. */
export function copyTree(src, dest, skip = () => false, rel = '') {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const r = rel ? `${rel}/${entry.name}` : entry.name;
        if (skip(r, entry)) continue;
        const from = path.join(src, entry.name);
        const to = path.join(dest, entry.name);
        if (entry.isDirectory()) copyTree(from, to, skip, r);
        else if (entry.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), to);
        else fs.copyFileSync(from, to);
    }
}

/** Every file under dir, as forward-slash paths relative to it. */
export function listFiles(dir, skip = () => false, rel = '') {
    const out = [];
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        const r = rel ? `${rel}/${entry.name}` : entry.name;
        if (skip(r, entry)) continue;
        if (entry.isDirectory()) out.push(...listFiles(dir, skip, r));
        else out.push(r);
    }
    return out;
}
