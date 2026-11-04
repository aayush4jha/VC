# VC Platform Factory

Turns the Dholakia Ventures deal-flow platform into a platform any venture
firm can have its own copy of. Give it a firm's name and it produces a
complete, independent application for that firm: its own code, its own
Supabase project and database, its own users, storage, keys and
integrations, and its own branding.

```bash
npm run create-vc -- "ABC Ventures"
```

The original platform (`../Dholakia/dealflow-app`) is never modified. The
factory only reads it, with `git archive` and `git log`, to derive the template.

---

## Contents

1. [Architecture](#1-architecture)
2. [Create a new firm](#2-create-a-new-firm)
3. [Give it its own Supabase project](#3-give-it-its-own-supabase-project)
4. [Environment variables](#4-environment-variables)
5. [Migrations](#5-migrations)
6. [The first admin](#6-the-first-admin)
7. [Run locally](#7-run-locally)
8. [Deploy](#8-deploy)
9. [How data isolation is enforced](#9-how-data-isolation-is-enforced)
10. [Keeping the template current](#10-keeping-the-template-current)
11. [Tests](#11-tests)
12. [What differs from the original](#12-what-differs-from-the-original)

---

## 1. Architecture

```text
Desktop/
├── Dholakia/dealflow-app/        the original platform — READ ONLY, never written to
└── VC/                           this factory
    ├── package.json              the commands below (no dependencies; Node 20+)
    ├── factory/
    │   ├── bin/                  create-vc, provision, link, migrate, check-isolation, list, protect, sync-template
    │   ├── lib/                  config, branding, migrations, registry, Management API client, isolation audit
    │   ├── template/
    │   │   ├── transforms.mjs    every change made to the original's source, as exact edits
    │   │   ├── overlay/          files added on top (guard, middleware, hardening SQL, …)
    │   │   └── firm-defaults.json  pipeline stages, industries, rejection reasons, instruments
    │   ├── protected.json        SHA-256 fingerprints of the Dholakia deployment (no values)
    │   └── test/                 the factory's test suite
    ├── vc-platform-template/     the complete platform, firm-agnostic — GENERATED
    └── vc-clients/
        ├── registry.json         every firm made: slug, org id, Supabase project, port
        ├── abc-ventures/         an independent app (its own repo, project, deployment)
        └── xyz-capital/
```

**The app.** The application is the full Dholakia platform, a Next.js 16 /
React 19 app on Supabase (Postgres, Auth, Storage, Realtime) and Vercel. That
covers deal flow (Kanban and table), Fund House, portfolio and follow-ons,
legal (document tracker, rights matrix, SHA grids), the fund ledger and
imports, LP fund investments, debt facilities, analytics, audit trail, RBAC,
Gmail ingestion, the email workspace and deck reports, Calendar booking
links, the WhatsApp bot, Gemini AI workflows (deck analysis, IC memo, KPIs,
call analysis, reply drafts), notes, documents and the daily cron. Nothing is
removed or simplified: every one of the original's 86 routes (21 pages, 65 API
routes) is in each firm's build, and all 25 of the original's unit-test suites
run in every instance with the same assertion counts.

**One firm per deployment.** Every firm is its own deployment with its own
database. The app's organisation model is kept: each firm's database holds
exactly one organisation row, with an ID generated for that firm.

**`VC_CONFIG`.** Every firm-specific value lives in one file,
`src/lib/vc-config.ts`:

```ts
export const VC_CONFIG: VcConfig = /* @vc-config:begin */ {
    "firmName": "ABC Ventures",
    "firmSlug": "abc-ventures",
    "shortName": "AV",                     // labels like "Total shares owned by AV"
    "productName": "Deal Flow Management",
    "tagline": "Backing bold founders",
    "logo": "/assets/logo.svg",
    "primaryColor": "#0f766e",
    "secondaryColor": "#14b8a6",
    "supportEmail": "hello@abcventures.com",
    "emailDomain": "abcventures.com",
    "pipelineEmail": "pipeline@abcventures.com",  // the inbox Gmail ingestion reads
    "superAdminEmails": ["gp@abcventures.com"],
    "organizationId": "8cf0910a-…",        // generated per firm
    "supabaseProjectRef": "…",             // pinned by provisioning / vc:link
    "investmentEntities": [{ "name": "ABC Ventures", "currency": "INR" }],
    "features": { "whatsapp": true }       // false: no WhatsApp bot in the UI, its API (404) or the policies
} /* @vc-config:end */;
```

Optional features are switched per firm in `features`, with
`npm run create-vc -- "…" --no-whatsapp` or by editing the file. A config
written before a switch existed gets the default, which is the original
behaviour.

The following all read from this file:
- **Brand surfaces:** login, sidebar, page titles and metadata, the founder
  booking page, privacy and terms.
- **Generated content:** invite, reminder and report emails, PDF and DOCX
  report footers, calendar invites, rejection emails, the WhatsApp bot and
  every AI prompt.
- **Colours and logo:** CSS tokens via `brand-theme.ts`, the logo and the tab
  icon.
- **Behaviour:** the super-admin rule, the organisation ID, the investing
  entities, the firm-name words filtered out of deck filenames, the
  bookkeeping and term-sheet phrases that name the firm, and browser-storage
  keys.

---

## 2. Create a new firm

```bash
cd ~/Desktop/VC
npm run create-vc -- "ABC Ventures"
```

With all the options:

```bash
npm run create-vc -- "ABC Ventures" \
  --admin-email gp@abcventures.com \
  --domain abcventures.com \
  --primary-color "#0f766e" --secondary-color "#14b8a6" \
  --tagline "Backing bold founders" --support-email hello@abcventures.com \
  --logo ./abc-logo.svg \
  --entities "ABC Ventures Fund I,ABC Ventures LLP" --currency INR \
  --site-url https://platform.abcventures.com
```

What it does, in order:

1. **Names the firm.** Derives the slug (`abc-ventures`) and refuses one that
   already exists.
2. **Copies the platform.** Copies the complete template to
   `vc-clients/abc-ventures/` and gives it a dev port of its own (3101, 3102,
   …), so firms run side by side.
3. **Writes the config.** Writes `src/lib/vc-config.ts` with a fresh
   organisation ID.
4. **Brands it.** Generates the logo and tab icon in the firm's colours, or
   uses `--logo`.
5. **Prepares the database.** Writes the firm's seed migration (its
   organisation row and workflow defaults only) and `supabase/bundle.sql`.
6. **Writes `.env.local`.** Generates fresh secrets (`CRON_SECRET`,
   `WHATSAPP_VERIFY_TOKEN`) and leaves the Supabase values empty: they are
   never copied from anywhere.
7. **Registers it.** Records the firm in `vc-clients/registry.json`, which
   refuses a shared organisation ID, project or port.
8. **Scans it.** Checks the new instance for any name, ID or project ref of
   the original firm and stops if one is found.
9. **Installs.** Runs `npm ci`; skip it with `--no-install`.
10. **Provisions.** If `SUPABASE_ACCESS_TOKEN` is set, provisions the firm's
    own Supabase project (section 3); skip it with `--no-provision`.

Create as many firms as you like. `npm run vc:list` shows them all.

---

## 3. Give it its own Supabase project

Every firm gets a **new** project. The factory never reuses one, never falls
back to one, and refuses Dholakia's.

### Automatically: Supabase Management API

```bash
export SUPABASE_ACCESS_TOKEN=sbp_…      # supabase.com/dashboard/account/tokens
npm run vc:provision -- abc-ventures \
  [--supabase-org <org-slug>] [--region ap-south-1] \
  [--google-client-id … --google-client-secret …]
```

This is also what `create-vc` runs when the token is set. It:

1. **Creates the project.** It uses a generated database password, saved as
   `SUPABASE_DB_PASSWORD` in the firm's `.env.local`.
2. **Pins it at once.** It writes the new project ref into `vc-config.ts`
   and the registry straight away, so a failure later resumes the same
   project instead of making another.
3. **Waits for health and fetches the keys.** Once the project is
   `ACTIVE_HEALTHY`, it fetches the anon and service-role keys and checks they
   were issued for this project.
4. **Applies the schema.** It applies every migration, each in its own
   transaction, and records the versions where the Supabase CLI keeps them.
5. **Configures auth.** It sets the Site URL and redirect URLs, and enables
   Google sign-in if you pass the firm's OAuth client.
6. **Verifies the result.** It asks the new database whose it is: exactly
   one organisation, this firm's, and zero companies, profiles and users.

Re-running it is safe: it resumes and applies nothing twice.

### By hand

1. Create a new project at <https://supabase.com/dashboard/new>.
2. Pin the firm to it:
   ```bash
   npm run vc:link -- abc-ventures --ref <project-ref> \
     --anon-key <anon key> --service-role-key <service_role key>
   ```
   `vc:link` refuses:
   - a project that belongs to another firm, or to Dholakia;
   - keys issued for a different project;
   - a service key passed as the anon key;
   - silently re-pinning a firm that already has a project (pass `--force`
     only when you are deliberately moving it).
3. Apply the schema (section 5).
4. Configure auth in that project's dashboard, as described in the firm's own
   `README.md`.

---

## 4. Environment variables

Each firm has its own `.env.local`, which is gitignored and set to mode 600.
`.env.example` documents every variable.

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Provisioning or `vc:link` — the firm's own project |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, `GOOGLE_REDIRECT_URI` | Set by `create-vc` from the firm's URL/port |
| `CRON_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Generated fresh per firm |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The firm's own Google Cloud OAuth client (Gmail, Calendar, Drive) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | The firm's own sender for invite emails |
| `GEMINI_API_KEY` (+ `_BACKUP`) | The firm's own Gemini key |
| `WHATSAPP_*` | The firm's own Meta app, if it uses the bot |

`npm run vc:check` fails the firm if any value is one of Dholakia's
credentials (matched by fingerprint), or if two firms share any secret.

---

## 5. Migrations

`supabase/migrations/` in each firm contains, in this order:

- **The original's files.** All 49 of Dholakia's SQL files, ordered by when
  each was first committed and named in Supabase CLI format
  (`20260228093153_schema.sql`, …). The only changes are the original firm's
  data, which is removed.
- **`20261102000001_vc_hardening.sql`.** Closes the RLS gaps described in
  section 12.
- **`20261102000002_vc_storage.sql`.** Creates the private `company-documents`
  bucket.
- **`20261102000100_vc_firm_seed.sql`.** This firm's organisation row,
  pipeline stages, industries, rejection reasons, investment vehicles and
  instruments. Configuration only.

There are three ways to apply them to the firm's own project:

```bash
npm run vc:migrate -- abc-ventures     # Management API (needs SUPABASE_ACCESS_TOKEN); applies only what is pending
```

- **SQL editor.** Paste `vc-clients/abc-ventures/supabase/bundle.sql` into
  the project's SQL editor. It runs as one transaction: everything applies or
  nothing does.
- **Supabase CLI.** From the firm's directory, run
  `supabase link --project-ref <ref> && supabase db push`. The factory records
  versions in the same table, so the CLI and the factory agree.

---

## 6. The first admin

Super-admins are the addresses in `superAdminEmails` in the firm's
`vc-config.ts`, set with `--admin-email` or edited later.

1. Make sure Google sign-in is enabled in the firm's Supabase project.
2. Open the firm's app and sign in with Google as that address.
3. The first sign-in creates the admin profile, as the original platform
   always did for its super-admin.
4. Invite everyone else from **Admin → Invite**. Only invited addresses can
   register.

---

## 7. Run locally

```bash
cd vc-clients/abc-ventures
npm run dev                       # http://localhost:3101 (each firm has its own port)
npm test                          # the platform's 25 unit suites
npm run check:isolation           # this firm's own isolation audit
```

The app refuses to start until the firm is pinned to its own project and
`.env.local` holds that project's URL and keys.

### Demo data

```bash
npm run vc:demo-data -- abc-ventures            # fill the firm's database with fictional demo data
npm run vc:demo-data -- abc-ventures --remove   # delete exactly that demo data again
```

Every page gets something to show: about 40 invented companies (pipeline,
rejections, portfolio with follow-ons, Fund House), a four-person team,
activity, comments, scores, notes, notifications, the legal tracker, a debt
facility, LP fund commitments, a bank ledger and the fund dashboard.

- **Invented per firm.** The data is generated from the firm's slug, so two
  firms get different companies and figures.
- **Written through the firm's own API.** It uses the firm's own service key,
  after the same project checks the app makes.
- **Cleanly removable.** Every demo row's ID starts with `de11de00`, so
  `--remove` deletes only demo rows. Data entered by people is untouched.
- **Local by default.** It refuses a hosted, real project unless you pass
  `--allow-hosted`.

---

## 8. Deploy

Each firm is deployed on its own and owns its whole stack:

- **Repository.** Make `vc-clients/<slug>/` its own git repository. It is
  self-contained and the factory's `.gitignore` leaves it out.
- **Vercel.** Give it its own Vercel project (`vercel link`, then
  `vercel env add` for every variable, then `vercel --prod`).
- **Production URL.** Set `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL` and
  `GOOGLE_REDIRECT_URI` to it, and add it to the firm's Supabase redirect URLs
  and its Google OAuth client.
- **Cron.** The daily job in `vercel.json` needs that firm's `CRON_SECRET`.

A deployment given another firm's Supabase environment **fails its build**.

---

## 9. How data isolation is enforced

| Layer | Mechanism |
|---|---|
| Separate stacks | Every firm has its own Supabase project (database, auth users, storage, keys), its own env file, secrets and deployment. Nothing is shared at runtime. |
| Pinning | `supabaseProjectRef` in `vc-config.ts` ties the code to one project. `src/lib/supabase-guard.ts` checks the URL and the `ref`/`role` claims inside both keys against it. |
| Build | `next.config.ts` runs the guard: a build, dev server or `next start` with the wrong project's env, a missing env, or an unlinked firm stops before anything is bundled. |
| Boot | `src/instrumentation.ts` re-checks at server start, and asks the database itself whether its organisation row is this firm's. |
| Every request | `src/middleware.ts` answers 503 to every page and API route if the checks fail. That includes a database holding another firm's organisation. |
| Every client | The browser, server and service-role client factories refuse to construct a client for any other project. |
| Protected list | `src/lib/protected-projects.json` carries the SHA-256 of Dholakia's project ref. Every layer refuses it, even for an instance pinned to it. The factory also holds fingerprints of Dholakia's credentials and refuses them anywhere. |
| No secrets in the browser | The guard rejects a service-role or secret key in a `NEXT_PUBLIC_` variable. The audit fails any `'use client'` file that references the service key, and scans the built `.next/static` bundle for every secret value. |
| RLS | Every table has row-level security, and no policy is open to every role (both are checked statically and against a live database). The public anon key reads nothing. |
| Sessions | Each firm's Supabase signs its own JWTs, so a session from one firm is invalid at another. The session cookie is named for the firm (`sb-<firm-slug>-auth-token`), so two firms on one host, such as `localhost`, never read or overwrite each other's session. Browser-storage keys are prefixed with the firm's slug for the same reason. |
| Factory | The registry refuses two firms sharing a slug, organisation ID, project or port. `vc:link` and provisioning refuse a project already owned or protected. |

Audit any time:

```bash
npm run vc:check                  # every firm: config, env, source, bundle, migrations, plus cross-firm checks
npm run vc:check -- abc-ventures --live   # also probe that firm's live project with its public key
```

---

## 10. Keeping the template current

When the Dholakia platform gains features, run:

```bash
npm run template:sync
```

This re-derives `vc-platform-template/` from Dholakia's current git HEAD.
Dholakia is only read: `git archive` and `git log`, never a write. The sync
applies `factory/template/transforms.mjs` and the overlay, then:

- **Stops on an outdated edit.** If an expected edit no longer matches the
  source, the sync stops and names it.
- **Stops on a changed overlay target.** If a file the overlay replaces has
  changed upstream, it stops; it's pinned by hash.
- **Scans for leaks.** It scans for anything naming the original firm: names,
  people, entities, real portfolio companies, IDs, or the Supabase project
  (matched by fingerprint).
- **Refuses local edits.** It won't overwrite local edits to the template
  (`--force` overrides).

Firms that already exist are not changed. New firms get the new template.

To protect another deployment the same way:
`npm run vc:protect -- --label "Name" --env-file <its .env>`, then
`npm run template:sync`.

---

## 11. Tests

```bash
npm test          # everything (about 2 minutes; needs Postgres binaries and the template's node_modules)
npm run test:fast # everything except the production build/serve test
```

| Suite | What it proves |
|---|---|
| `unit` | Naming, config validation and round-trip, SQL escaping, env handling, credential fingerprinting |
| `guard` | Every rule of the app's isolation guard, compiled from the template, including the database-identity check |
| `db` | Migrations apply to an empty Postgres with Supabase's roles and schemas. It also checks: only this firm's configuration is present; no trace of Dholakia; RLS on every table; no open policy; anon and strangers read nothing while members keep access; sign-up doesn't grant membership; the schema is **structurally identical to Dholakia's except the declared hardening**; and the original's gaps reproduce |
| `provision` | Full provisioning against a stand-in Management API backed by real Postgres. It also covers resume, refusing an owned or protected project, and `create-vc`'s automatic path |
| `factory-e2e` | Two firms share nothing. Linking rules hold, and the audit catches 7 kinds of tampering. A firm builds, passes all 25 platform suites, ships no secret to the browser, contains every original route, and serves its own brand. It refuses to start on another firm's env, and won't build unlinked |

The database tests run a throwaway Postgres on a private Unix socket. They
never touch your running Postgres or any real Supabase project.

---

## 12. What differs from the original

Every difference is listed in `factory/template/transforms.mjs` and
`factory/template/overlay/`.

- **Firm identity → `VC_CONFIG`:**
  - the firm's name in about 45 places (UI, emails, PDFs, prompts, user
    agents, invite emails);
  - the super-admin email;
  - the organisation ID, hard-coded in 37 files;
  - the investing entities;
  - the ingest inbox;
  - the privacy contact and deployment host;
  - the brand colour, through the CSS tokens;
  - the firm abbreviation in bookkeeping and term-sheet parsing rules.
- **Original firm's data → removed.** The original's organisation row and
  named deal-source contacts (`seed.sql`), its entity names, two holdings
  back-filled by ID, and test fixtures that held real portfolio rows, exits,
  balances, a real SHA rights grid, and real people and deal names. Those
  fixtures were replaced with invented data; every assertion is kept and all
  suites pass with the same counts.
- **Isolation guard added**, as described in section 9.
- **Security hardening (`vc_hardening.sql`):**
  - Six "Service role full access" policies were declared without a role, so
    the public anon key could read and write `google_tokens` (users' Google
    OAuth refresh tokens), `booking_tokens`, `audit_logs`, `company_scores`,
    `company_feedback` and `company_notes`. They are now scoped
    `TO service_role`.
  - Two insert policies let anyone write notifications and ingested emails;
    they are now scoped the same way.
  - The `on_auth_user_created` trigger gave every new Google sign-in a
    profile, and so membership, bypassing the invite allowlist. It is removed;
    the auth callback already creates profiles for invited users.
  - The app uses all of these tables through service-role routes only, so its
    behaviour is unchanged. The `db` tests reproduce both gaps against the
    original schema.

> These two issues exist in the **live Dholakia schema as written in its SQL
> files**. The factory has not touched Dholakia's database. Applying
> `vc-platform-template/supabase/migrations/20261102000001_vc_hardening.sql`
> there is a decision for you to make.

**Known limitations:**
- The platform is built for Indian funds: INR formatting, Indian states for
  HQ, and AED/USD entities. That is unchanged, not configurable.
- Existing firms are not upgraded automatically when the template changes;
  apply new migration files to them with `vc:migrate`.
