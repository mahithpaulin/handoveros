# HandoverOS

Website ownership handover, done properly.

HandoverOS lets a developer register a website, manage the client receiving it,
and hand over Vercel, GitHub, Supabase and domain ownership through one guided
client portal with verified outcomes and an audit trail.

**This repository implements Phases 1-6** (foundation, invitations, client
portal, provider connections and transfers, verification reports and delivery
packages). Provider code paths are complete, but no live provider transfer has
been verified yet because this deployment has no provider credentials. Do not
claim a live transfer until it is run against an authorized test project.

## Current status

| Area | Status |
| --- | --- |
| Next.js App Router + TypeScript + Tailwind + shadcn/ui-style components | Implemented |
| Supabase auth (email/password, email confirmation, session refresh) | Implemented |
| Database migrations, RLS, audit schema, storage bucket | Implemented |
| Developer dashboard: overview, profile, clients, projects | Implemented |
| Client portal + secure invitations | Implemented (needs live Supabase verification) |
| Vercel OAuth/access token + ownership claim flow | Implemented (not live-verified) |
| GitHub OAuth + repository transfer flow | Implemented (not live-verified) |
| Supabase Management API + project transfer | Implemented (not live-verified) |
| Domain DNS TXT verification + manual registrar guidance | Implemented (not live-verified) |
| Verification engine, PDF/JSON reports and ZIP delivery | Implemented (unit-tested) |
| Security scanning (CodeQL) and dependency updates | Enabled on GitHub Actions |
| Database-backed transfer queue + retry worker | Implemented |

Every adapter explicitly labels each operation as **Automated**, **Approval
required**, or **Manual**. No manual provider step is presented as automated.

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 with shadcn/ui conventions (`components.json`)
- Supabase PostgreSQL, Auth and Storage
- Vercel deployment
- Server-only providers: Vercel REST, GitHub REST, Supabase Management API

## Local setup

1. Create a Supabase project.
2. Apply the migrations in order with the Supabase SQL editor or CLI:

   ```bash
   supabase link --project-ref YOUR_REF
   supabase db push
   ```

   Or paste each file from `supabase/migrations/` into the SQL editor in
   filename order.
3. Copy `.env.example` to `.env.local` and fill in the values.
4. Install and run:

   ```bash
   npm install
   npm run dev
   ```

5. Open `http://localhost:3000`, create a developer account, confirm the email,
   then sign in.

If configuration is missing, `/setup` lists which variables are present without
revealing any values. `/api/health` reports database and environment readiness.

### Generating secrets

```bash
openssl rand -base64 48   # INVITATION_SIGNING_SECRET
openssl rand -base64 32   # PROVIDER_TOKEN_ENCRYPTION_KEY
openssl rand -base64 32   # CRON_SECRET
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser-safe Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only admin operations, jobs, identity linking |
| `NEXT_PUBLIC_SITE_URL` | Yes | Auth redirects and invitation links |
| `INVITATION_SIGNING_SECRET` | Yes | HMAC key for signed invitation tokens |
| `PROVIDER_TOKEN_ENCRYPTION_KEY` | Yes | AES-256-GCM key for provider credentials |
| `CRON_SECRET` | Worker | Bearer secret for `/api/jobs/tick` |
| `VERCEL_CLIENT_ID/SECRET` | Optional | Vercel OAuth app; project permissions are private beta |
| `GITHUB_CLIENT_ID/SECRET` | GitHub | GitHub OAuth app |

Supabase uses a per-developer Management API token entered in
`/dashboard/integrations`; it is encrypted with `PROVIDER_TOKEN_ENCRYPTION_KEY`
and never displayed again. Vercel supports the same access-token fallback because
OAuth project permissions are still private beta; the token needs access to the
project's account or team. Never expose the service-role key, provider tokens or
encryption keys to the browser. None use the `NEXT_PUBLIC_` prefix.

## Architecture

```
app/
  dashboard/        Developer dashboard (overview, clients, projects, handovers,
                    integrations, activity, settings)
  login, signup     Developer authentication
  auth/callback     Email confirmation / OAuth code exchange
  api/health        Readiness probe
  api/jobs/tick     Database-backed transfer worker entrypoint
components/
  dashboard/ client-portal/ transfer/ shared/ ui/
lib/
  auth/ database/ security/ integrations/ transfer-engine/ verification/
  supabase/{browser,server,admin,middleware}.ts
supabase/migrations/
types/
```

### Security model

- RLS: developers access only their own clients/projects/sessions; clients can
  read only handover sessions bound to their verified `client_identity_id`.
- Provider credentials live in `integration_secrets`, which has RLS enabled, no
  policies, and revoked grants for `anon`/`authenticated`. Only server code with
  the service role can read it, and payloads are encrypted at rest.
- Invitation tokens are random, HMAC-signed, stored as SHA-256 hashes and expire.
- OAuth state rows are service-role only; PKCE verifiers are encrypted.
- Every mutating server action re-checks the authenticated user and resource
  ownership; the browser never sends a developer id.
- Transfer ownership changes require explicit client approval. The original site
  and backups are never deleted automatically.
- Audit logs and transfer events redact token-like values before persistence.

### Transfer queue

`transfer_tasks` is a database-backed queue. `claim_transfer_tasks` locks due
tasks with `FOR UPDATE SKIP LOCKED`, increments attempts, sets a five-minute
lease and supports recovery after crashes (leased tasks become due again).
Retries use exponential backoff; permanent failures or unknown handlers move to
`needs_attention`/`failed`. Invoke the worker with:

```bash
curl -X POST https://YOUR_APP/api/jobs/tick \
  -H "Authorization: Bearer $CRON_SECRET"
```

A `vercel.json` cron entry can be added when the worker is enabled in Phase 2+.
Do not use in-memory background jobs.

## Provider honesty matrix

| Provider | Authorization | Automated | Approval required | Manual |
| --- | --- | --- | --- | --- |
| Vercel | OAuth or access token | Discover projects, verify ownership | Create transfer claim | Client accepts claim in Vercel |
| GitHub | OAuth | Discover repo, validate permissions, verify destination, ZIP fallback | Initiate transfer | Recipient accepts transfer |
| Supabase | Management API token | Validate organization, preview dependencies, transfer project, verify organization | Handover approval before transfer | Billing/add-on changes and paid-plan decisions |
| Domain | Manual | Record registrar, verify DNS/HTTP | — | Registrar transfer and auth code |

## Testing and verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

`npm test` runs the delivery and report unit tests through `tsx`. The GitHub
Actions CI workflow runs typecheck, lint, unit tests, external ZIP/PDF parser
checks, a production build and production route smoke tests on every push. The
Database workflow boots local Supabase, applies every migration from scratch and
runs schema, RLS and RPC tests. The Security workflow runs CodeQL weekly and on
pull requests. Local builds are optional, which keeps phone-class development
machines free for editing. Reports and delivery packages are available at
`/api/handovers/{id}/report?format=json|pdf` and
`/api/handovers/{id}/package`.

Phases 1-6 have been verified by typecheck, lint, unit tests and a production
build in GitHub Actions. Live
Supabase auth, database migrations and email delivery require a configured
project. Provider code paths are not yet verified against real APIs: connect
accounts, run a handover against an explicitly authorized test project, and
record the result before claiming a provider flow works end to end.

Vercel OAuth only returns identity scopes by default; project API permissions
remain in private beta. If an OAuth connection cannot list projects, connect
Vercel with an access token from `vercel.com/account/tokens` instead. OAuth
callbacks that cannot access projects fail with a clear message rather than
appearing connected.

## Deployment (Vercel)

1. Push this repository to GitHub.
2. Import it in Vercel.
3. Add every required environment variable from `.env.example`.
4. Set `NEXT_PUBLIC_SITE_URL` to the production origin.
5. For Vercel handovers, either configure the OAuth app (if project permissions
   are enabled for it) or connect with a Vercel access token in
   `/dashboard/integrations`.
6. Add the production callback URLs to Supabase Auth:
   `https://YOUR_DOMAIN/auth/callback`.
7. Deploy. Check `/api/health` returns `200` before inviting clients.

## Roadmap

- **Phase 2:** signed invitation lifecycle, client email OTP identity
  verification, portal, transfer session tasks and progress UI. **Implemented.**
- **Phase 3:** Vercel OAuth/access-token connection, project discovery, claim
  generation/expiry, ownership verification. **Implemented; needs live
  verification.**
- **Phase 4:** GitHub OAuth, permission checks, transfer request, recipient
  acceptance, destination verification and archive fallback. **Implemented;
  needs live verification.**
- **Phase 5:** Supabase Management API token connection, validation/preview,
  project transfer, domain instructions and DNS TXT verification. **Implemented;
  needs live verification.**
- **Phase 6:** comprehensive verification, PDF/JSON reports, ZIP delivery,
  unit tests, CodeQL security scanning, Dependabot and production security
  headers. **Implemented; live provider verification still required.**
