# VC Platform — template

The reusable source every firm instance is created from. It is the complete
platform: deal flow, portfolio, legal, fund, analytics, email, calendar,
WhatsApp, AI workflows, RBAC, realtime and storage. It differs from the
platform it was derived from only in where firm-specific values come from.

**This directory is generated.** `npm run template:sync` (from the factory
root) rebuilds it from the original platform's git HEAD, applying
`factory/template/transforms.mjs` and adding `factory/template/overlay/`.
Change those, not the files here: the next sync refuses to overwrite local
changes. `.template-manifest.json` records the source commit and a hash of
every file.

It is not deployable on its own. `src/lib/vc-config.ts` names a placeholder
firm and pins no Supabase project, so the build and the server refuse to run
until `npm run create-vc` stamps out a real instance.

What the template adds to the original:

| File | Purpose |
|---|---|
| `src/lib/vc-config.ts` | The firm's identity and branding, in one place |
| `src/lib/brand-theme.ts` | The firm's colours as the CSS tokens the UI uses |
| `src/lib/supabase-guard.ts` | Pins the app to one Supabase project; refuses protected ones |
| `src/lib/protected-projects.json` | Fingerprints of projects no instance may touch |
| `src/instrumentation.ts`, `src/middleware.ts` | Enforce the guard at boot and on every request |
| `supabase/migrations/` | The original schema, in order, minus the original firm's data |
| `supabase/migrations/*_vc_hardening.sql` | Closes RLS gaps inherited from the original |
| `supabase/migrations/*_vc_storage.sql` | Creates the private storage bucket |
| `scripts/vc-isolation-check.mjs` | `npm run check:isolation` |

See the factory README one level up for the full guide.
