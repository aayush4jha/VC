// The README every firm instance carries: how to run, provision and deploy
// this one firm's platform, written for whoever operates it.

export function renderInstanceReadme({ config, port, siteUrl, provisioned }) {
    const s = config.firmSlug;
    return `# ${config.firmName} — ${config.productName}

This is ${config.firmName}'s own, independent copy of the platform: its own
code, its own Supabase project and database, its own users, storage, keys and
integrations. Nothing in it is shared with any other firm.

| | |
|---|---|
| Firm | ${config.firmName} (\`${s}\`) |
| Organization id | \`${config.organizationId}\` |
| Supabase project | ${config.supabaseProjectRef ? `\`${config.supabaseProjectRef}\`` : '_not linked yet — see step 1_'} |
| Local URL | ${siteUrl} (\`npm run dev\` uses port ${port}) |
| Branding | \`src/lib/vc-config.ts\`, \`public/assets/logo.svg\`, \`src/app/icon.svg\` |

## 1. Its own Supabase project

${provisioned ? 'Provisioned by the factory: the project exists, the schema is applied, and the keys are in `.env.local`.' : `Not created yet. From the factory root, either let the factory do it:

\`\`\`bash
SUPABASE_ACCESS_TOKEN=sbp_… npm run vc:provision -- ${s}
\`\`\`

or create a **new** project by hand at <https://supabase.com/dashboard/new>, then:

\`\`\`bash
npm run vc:link -- ${s} --ref <project-ref> --anon-key <anon key> --service-role-key <service_role key>
\`\`\`

and apply the schema by pasting \`supabase/bundle.sql\` into the project's SQL
editor (one transaction; it creates every table, policy, function, trigger and
the private storage bucket, and seeds only this firm's configuration).`}

The app is **pinned** to that one project (\`supabaseProjectRef\` in
\`src/lib/vc-config.ts\`). Builds, the server and every request refuse to run
if \`NEXT_PUBLIC_SUPABASE_URL\` or the keys belong to any other project.

## 2. Authentication

In the Supabase dashboard of this firm's project:

1. **Authentication → URL Configuration**: Site URL \`${siteUrl}\`; add
   \`${siteUrl}/**\` (and the production URL once deployed) to Redirect URLs.
2. **Authentication → Providers → Google**: enable it with **this firm's own**
   Google OAuth client (console.cloud.google.com → Credentials). Add
   \`https://<project-ref>.supabase.co/auth/v1/callback\` as an authorized
   redirect URI on that client, and \`${siteUrl}/api/auth/google/callback\` for
   the Gmail/Calendar connection (\`GOOGLE_REDIRECT_URI\`).

## 3. The first admin

Super-admins are listed in \`superAdminEmails\` in \`src/lib/vc-config.ts\`
(${config.superAdminEmails.length ? config.superAdminEmails.map(e => `\`${e}\``).join(', ') : '_none yet — add one_'}).
Sign in with Google as that address: the first sign-in creates the admin
profile. Everyone else is invited from **Admin → Invite** — only invited
addresses can register.

## 4. Environment

\`.env.local\` was created with fresh secrets for this firm (\`CRON_SECRET\`,
\`WHATSAPP_VERIFY_TOKEN\`). Fill in the rest from \`.env.example\`: Google OAuth,
Gmail sender, Gemini, WhatsApp — all of them this firm's own.

## 5. Run

\`\`\`bash
npm ci            # if the factory did not already
npm run dev       # ${siteUrl}
npm test          # the platform's unit suites
npm run check:isolation          # config, env, source, bundle and RLS checks
npm run check:isolation -- --live   # also probe the live project with the public key
\`\`\`

## 6. Deploy

Deploy as its **own** Vercel project (never a project shared with another firm):

\`\`\`bash
vercel link        # create a new project, e.g. ${s}-platform
vercel env add …   # every variable from .env.local, for Production
vercel --prod
\`\`\`

Then set \`NEXT_PUBLIC_SITE_URL\`, \`NEXT_PUBLIC_APP_URL\` and
\`GOOGLE_REDIRECT_URI\` to the production URL, add it to Supabase's redirect
URLs and the Google client, and redeploy. The daily cron in \`vercel.json\`
needs \`CRON_SECRET\`.

## Configuration reference

Edit \`src/lib/vc-config.ts\` to change the firm's name, colours, logo, tagline,
contact address, pipeline inbox, admins or investing entities. Keep the block
between the \`@vc-config\` markers valid JSON. Do not change \`organizationId\`
or \`supabaseProjectRef\` by hand — use \`npm run vc:link\` from the factory.
`;
}
