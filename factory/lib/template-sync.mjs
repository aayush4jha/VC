// Derives vc-platform-template/ from the original platform's source.
//
// The original is only ever READ: `git archive HEAD` and `git log`, nothing
// that writes to its working tree, index or refs. Everything the template
// changes is declared in factory/template/transforms.mjs and overlay/, and the
// sync fails rather than produce a template it cannot vouch for.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
    ANONYMISE, CSS_FILE, EDITS, EXCLUDE, FORBIDDEN, ORG_ID_LITERAL, OVERLAY_REPLACES,
} from '../template/transforms.mjs';
import { FACTORY_DIR, TEMPLATE_DIR, copyTree, listFiles, readJSON, sha256, writeJSON } from './util.mjs';
import { CONFIG_FILE, renderConfigTs, templateConfig } from './vc-config.mjs';
import { writeBrandAssets } from './branding.mjs';
import { loadProtected, protectedRefHashes, writeAppProtectedProjects } from './protected.mjs';

export const MANIFEST = '.template-manifest.json';
const OVERLAY_DIR = path.join(FACTORY_DIR, 'template', 'overlay');
const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.md', '.sql', '.css', '.html', '.txt', '.yml', '.yaml', '.svg', '.example', '']);
// Never part of the template's own content: build output, installs, test output.
const IGNORED = (rel) => /^(node_modules|\.next|out|build|coverage)(\/|$)/.test(rel)
    || /^\.[a-z]+-test(\/|$)/.test(rel) || /\.tsbuildinfo$/.test(rel) || rel === 'next-env.d.ts'
    || /^\.env(\.(?!example$)[^/]*)?$/.test(rel) || rel === MANIFEST;

export function isText(rel) {
    const base = path.basename(rel);
    if (base.startsWith('.') && !base.slice(1).includes('.')) return true; // .gitignore, .env.example
    return TEXT_EXT.has(path.extname(rel).toLowerCase());
}

// GIT_OPTIONAL_LOCKS=0: git may not even refresh the source's index stat cache.
// The original platform's repository is read, never written — not one byte.
function git(source, args, opts = {}) {
    return execFileSync('git', ['-C', source, ...args], {
        maxBuffer: 512 * 1024 * 1024, ...opts, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    });
}

function timestamp(epochSeconds) {
    const d = new Date(epochSeconds * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

/**
 * The loose supabase/*.sql files carry no order of their own; the order they
 * were written in is the order they were applied in. Each gets the time it
 * was first committed as its version, ties broken by name.
 */
function orderMigrations(source, staging, log) {
    const dir = path.join(staging, 'supabase');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql'));
    const dated = files.map(f => {
        const out = git(source, ['log', '--diff-filter=A', '--format=%at', '--', `supabase/${f}`]).toString().trim().split('\n').filter(Boolean);
        if (!out.length) throw new Error(`supabase/${f} has no commit that adds it — commit it in the source first`);
        return { file: f, epoch: Number(out[out.length - 1]) };
    }).sort((a, b) => a.epoch - b.epoch || a.file.localeCompare(b.file));

    const used = new Set();
    const map = {};
    fs.mkdirSync(path.join(dir, 'migrations'), { recursive: true });
    for (const m of dated) {
        let epoch = m.epoch;
        while (used.has(timestamp(epoch))) epoch++;
        const version = timestamp(epoch);
        used.add(version);
        const name = m.file.replace(/\.sql$/, '');
        const target = `${version}_${name}.sql`;
        fs.renameSync(path.join(dir, m.file), path.join(dir, 'migrations', target));
        map[name] = `supabase/migrations/${target}`;
    }
    log(`  ordered ${dated.length} SQL files into supabase/migrations/`);
    return map;
}

// ─── Import handling ────────────────────────────────────────────────────

/** Adds `names` to an import from `from`, merging into an existing one. */
export function ensureImport(text, names, from) {
    const esc = from.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const existing = new RegExp(`^import \\{([^}]*)\\} from (['"])${esc}\\2;?[ \\t]*$`, 'm');
    const m = text.match(existing);
    if (m) {
        const have = m[1].split(',').map(s => s.trim()).filter(Boolean);
        const merged = [...have, ...names.filter(n => !have.includes(n))];
        return text.replace(existing, `import { ${merged.join(', ')} } from ${m[2]}${from}${m[2]};`);
    }

    const lines = text.split('\n');
    let lastEnd = -1;
    let inImport = false;
    let quote = "'";
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!inImport && /^import[\s{*'"]/.test(line)) {
            inImport = true;
            const q = line.match(/from (['"])/) || line.match(/^import (['"])/);
            if (q && lastEnd === -1) quote = q[1];
        }
        if (inImport && (/from\s+['"][^'"]+['"]\s*;?\s*$/.test(line) || /^import\s+['"][^'"]+['"]\s*;?\s*$/.test(line))) {
            inImport = false;
            lastEnd = i;
        }
    }
    const statement = `import { ${names.join(', ')} } from ${quote}${from}${quote};`;
    if (lastEnd >= 0) {
        lines.splice(lastEnd + 1, 0, statement);
        return lines.join('\n');
    }
    // No imports: after a 'use client' / 'use server' directive, else at the top.
    const directive = lines.findIndex(l => /^['"]use (client|server)['"];?\s*$/.test(l));
    lines.splice(directive + 1, 0, statement);
    return lines.join('\n');
}

function configModuleFor(rel) {
    return /^src\/lib\/[^/]+\.tsx?$/.test(rel) ? './vc-config' : '@/lib/vc-config';
}

// ─── Codemods ───────────────────────────────────────────────────────────

function replaceOrgIds(staging, log) {
    const files = listFiles(staging, (r) => IGNORED(r)).filter(r => /^src\/.*\.tsx?$/.test(r));
    let count = 0;
    const touched = [];
    for (const rel of files) {
        const file = path.join(staging, rel);
        const before = fs.readFileSync(file, 'utf8');
        if (!before.includes(ORG_ID_LITERAL)) continue;
        let text = before.replace(
            new RegExp(`^(\\s*)(export\\s+)?const ORGANIZATION_ID = '${ORG_ID_LITERAL}';`, 'gm'),
            (_, indent, exp = '') => { count++; return `${indent}${exp}const ORGANIZATION_ID = VC_CONFIG.organizationId;`; },
        );
        text = text.replace(new RegExp(`'${ORG_ID_LITERAL}'`, 'g'), () => { count++; return 'VC_CONFIG.organizationId'; });
        text = ensureImport(text, ['VC_CONFIG'], configModuleFor(rel));
        fs.writeFileSync(file, text);
        touched.push(rel);
    }
    log(`  organization id: ${count} hard-coded uses in ${touched.length} files now read VC_CONFIG.organizationId`);
    return touched;
}

function resolveEditTargets(staging, pattern) {
    if (!pattern.includes('*')) return [pattern];
    const rx = new RegExp('^' + pattern.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
    return listFiles(staging, (r) => IGNORED(r)).filter(r => rx.test(r));
}

function applyEdits(staging, log) {
    let total = 0;
    for (const spec of EDITS) {
        const targets = resolveEditTargets(staging, spec.file);
        if (targets.length !== 1) throw new Error(`transform target ${spec.file} matched ${targets.length} files (expected 1)`);
        const rel = targets[0];
        const file = path.join(staging, rel);
        let text = fs.readFileSync(file, 'utf8');
        for (const [find, replace, expected = 1] of spec.edits) {
            const n = text.split(find).length - 1;
            if (n !== expected) {
                throw new Error(`${rel}: expected ${expected} occurrence(s) of\n    ${JSON.stringify(find.slice(0, 120))}\n  but found ${n}. The source has changed: update factory/template/transforms.mjs.`);
            }
            text = text.split(find).join(replace);
            total += n;
        }
        for (const [from, ...names] of spec.imports || []) text = ensureImport(text, names, from);
        fs.writeFileSync(file, text);
    }
    log(`  ${total} declared edits applied across ${EDITS.length} files`);
}

function rewriteMigrationPaths(staging, map, log) {
    let count = 0;
    for (const rel of listFiles(staging, (r) => IGNORED(r)).filter(r => /^src\/.*\.tsx?$/.test(r))) {
        const file = path.join(staging, rel);
        const text = fs.readFileSync(file, 'utf8');
        const next = text.replace(/supabase\/([a-z0-9-]+)\.sql/g, (m, name) => {
            if (!map[name]) return m;
            count++;
            return map[name];
        });
        if (next !== text) fs.writeFileSync(file, next);
    }
    log(`  ${count} references to SQL files now name their migration`);
}

function themeCss(staging, log) {
    const file = path.join(staging, CSS_FILE);
    let css = fs.readFileSync(file, 'utf8');
    const anchor = '  --primary-bg: rgba(99, 102, 241, 0.08);';
    if (!css.includes(anchor)) throw new Error(`${CSS_FILE}: the --primary-bg token has changed; update template-sync themeCss()`);
    css = css.replace(anchor, `${anchor}\n  /* The brand colour as r, g, b, so translucent tints follow it (brand-theme.ts sets it per firm). */\n  --primary-rgb: 99, 102, 241;\n  --brand-secondary: #8b5cf6;`);
    let tints = 0;
    css = css.replace(/rgba\(99,\s*102,\s*241,\s*/g, () => { tints++; return 'rgba(var(--primary-rgb), '; });
    let solids = 0;
    css = css.replace(/^(?!\s*--primary:)(.*)#6366f1/gim, (_, before) => { solids++; return `${before}var(--primary)`; });
    fs.writeFileSync(file, css);
    log(`  globals.css: ${tints} brand tints and ${solids} brand colour literals now follow the firm's colour`);
}

function escapeRx(s) {
    return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function anonymise(staging, log) {
    let count = 0;
    const files = listFiles(staging, (r) => IGNORED(r)).filter(isText);
    for (const rel of files) {
        const file = path.join(staging, rel);
        let text = fs.readFileSync(file, 'utf8');
        const before = text;
        for (const group of ANONYMISE) {
            if (!group.scope.test(rel)) continue;
            for (const [from, to] of group.pairs) {
                // Whole token: no letter or digit on either side — except that the
                // letter of an escape sequence ("\nAayush" in a JS string) is a break.
                const rx = group.word
                    ? new RegExp(`(?<!(?<!\\\\)[A-Za-z0-9])${escapeRx(from)}(?![A-Za-z0-9])`, 'g')
                    : new RegExp(escapeRx(from), 'g');
                text = text.replace(rx, () => { count++; return to; });
            }
        }
        if (text !== before) fs.writeFileSync(file, text);
    }
    log(`  ${count} names of real companies, people and entities anonymised`);
}

function applyOverlay(staging, log) {
    const files = listFiles(OVERLAY_DIR);
    copyTree(OVERLAY_DIR, staging);
    log(`  ${files.length} overlay files added`);
}

function checkOverlayReplacements(staging) {
    for (const [rel, expected] of Object.entries(OVERLAY_REPLACES)) {
        const actual = sha256(fs.readFileSync(path.join(staging, rel)));
        if (actual !== expected) {
            throw new Error(`${rel} changed in the source since overlay/${rel} was written against it (sha256 ${actual}). Port the change into the overlay, then update OVERLAY_REPLACES.`);
        }
    }
}

/** Every forbidden string, and every token that hashes to a protected project ref. */
export function scanForbidden(dir, { skip = () => false } = {}) {
    const hits = [];
    const protectedHashes = protectedRefHashes(loadProtected());
    for (const rel of listFiles(dir, (r) => IGNORED(r) || skip(r)).filter(isText)) {
        const text = fs.readFileSync(path.join(dir, rel), 'utf8');
        const lines = text.split('\n');
        lines.forEach((line, i) => {
            for (const rx of FORBIDDEN) {
                if (rx.test(line)) hits.push(`${rel}:${i + 1}: ${rx} — ${line.trim().slice(0, 140)}`);
            }
            for (const token of line.match(/[a-z0-9]{20}/g) || []) {
                if (protectedHashes.has(sha256(token))) hits.push(`${rel}:${i + 1}: the protected deployment's Supabase project ref`);
            }
        });
    }
    return hits;
}

function manifestFor(dir) {
    const files = {};
    for (const rel of listFiles(dir, (r) => IGNORED(r)).sort()) files[rel] = sha256(fs.readFileSync(path.join(dir, rel)));
    return files;
}

/** Files in the existing template that differ from what the last sync wrote. */
export function localTemplateChanges() {
    const manifestFile = path.join(TEMPLATE_DIR, MANIFEST);
    if (!fs.existsSync(manifestFile)) return fs.existsSync(TEMPLATE_DIR) && fs.readdirSync(TEMPLATE_DIR).length ? ['(no manifest: template was not produced by a sync)'] : [];
    const recorded = readJSON(manifestFile).files;
    const current = manifestFor(TEMPLATE_DIR);
    const changes = [];
    for (const [rel, hash] of Object.entries(current)) {
        if (!(rel in recorded)) changes.push(`added    ${rel}`);
        else if (recorded[rel] !== hash) changes.push(`modified ${rel}`);
    }
    for (const rel of Object.keys(recorded)) if (!(rel in current)) changes.push(`deleted  ${rel}`);
    return changes;
}

export function syncTemplate({ source, force = false, log = console.log }) {
    source = path.resolve(source);
    if (!fs.existsSync(path.join(source, 'package.json'))) throw new Error(`${source} does not look like the platform's app directory`);
    const head = git(source, ['rev-parse', 'HEAD']).toString().trim();
    const committedAt = git(source, ['log', '-1', '--format=%aI', 'HEAD']).toString().trim();
    if (!force) {
        const changes = localTemplateChanges();
        if (changes.length) {
            throw new Error(`vc-platform-template/ has changes the sync would overwrite:\n  ${changes.slice(0, 20).join('\n  ')}${changes.length > 20 ? `\n  … and ${changes.length - 20} more` : ''}\nMove them into factory/template/ (transforms or overlay), or pass --force.`);
        }
    }

    log(`Reading ${source} at ${head.slice(0, 10)} (${committedAt}) — read-only`);
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-template-'));
    try {
        // Run from the app's directory, git archive takes just that subtree of
        // HEAD, and never touches the working tree.
        const tar = git(source, ['archive', '--format=tar', 'HEAD']);
        execFileSync('tar', ['-x', '-C', staging], { input: tar, maxBuffer: 512 * 1024 * 1024 });

        checkOverlayReplacements(staging);

        let excluded = 0;
        for (const rel of listFiles(staging)) {
            if (EXCLUDE.some(rx => rx.test(rel))) { fs.rmSync(path.join(staging, rel)); excluded++; }
        }
        fs.rmSync(path.join(staging, 'supabase', '.temp'), { recursive: true, force: true });
        log(`  ${excluded} files left out (original firm's seed and CLI state, backups, boilerplate)`);

        const migrationMap = orderMigrations(source, staging, log);
        replaceOrgIds(staging, log);
        applyEdits(staging, log);
        rewriteMigrationPaths(staging, migrationMap, log);
        themeCss(staging, log);
        anonymise(staging, log);
        applyOverlay(staging, log);

        // The template's own placeholder firm. Never deployable: no project is pinned.
        const config = templateConfig();
        fs.writeFileSync(path.join(staging, CONFIG_FILE), renderConfigTs(config));
        writeAppProtectedProjects(staging); // the factory's own list only, never test additions
        writeBrandAssets(staging, config);

        const hits = scanForbidden(staging);
        if (hits.length) {
            throw new Error(`The derived template still names the original firm or its data:\n  ${hits.slice(0, 30).join('\n  ')}${hits.length > 30 ? `\n  … and ${hits.length - 30} more` : ''}`);
        }
        log('  scan: no names, IDs or project refs of the original firm remain');

        const manifest = {
            note: 'Written by npm run template:sync. Edit factory/template/, not this directory, or the next sync will refuse to overwrite your changes.',
            source: { commit: head, committedAt },
            syncedAt: new Date().toISOString(),
            migrations: migrationMap,
            files: manifestFor(staging),
        };

        // Swap in, keeping an installed node_modules so the template stays runnable.
        const keepModules = path.join(TEMPLATE_DIR, 'node_modules');
        const hadModules = fs.existsSync(keepModules);
        const parked = path.join(path.dirname(TEMPLATE_DIR), `.template-node_modules-${process.pid}`);
        if (hadModules) fs.renameSync(keepModules, parked);
        fs.rmSync(TEMPLATE_DIR, { recursive: true, force: true });
        copyTree(staging, TEMPLATE_DIR);
        writeJSON(path.join(TEMPLATE_DIR, MANIFEST), manifest);
        if (hadModules) fs.renameSync(parked, keepModules);
        log(`Template written: ${Object.keys(manifest.files).length} files → ${path.relative(process.cwd(), TEMPLATE_DIR) || TEMPLATE_DIR}`);
        return manifest;
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
}
