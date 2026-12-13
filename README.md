# HandoverOS

Website ownership handover, done properly.

HandoverOS lets a developer register a website, manage the client receiving it,
and — in later phases — hand over Vercel, GitHub, Supabase and domain ownership
through one guided client portal with verified outcomes and an audit trail.

**This repository currently implements Phases 1-2** (foundation, invitations and
the client portal) and prepares the Phase 3-6 architecture. It does not claim
any provider transfer is implemented until its adapter is enabled and verified.

## Current status

| Area | Status |
| --- | --- |
| Next.js App Router + TypeScript + Tailwind + shadcn/ui-style components | Implemented |
| Supabase auth (email/password, email confirmation, session refresh) | Implemented |
| Database migrations, RLS, audit schema, storage bucket | Implemented |
| Developer dashboard: overview, profile, clients, projects | Implemented |
| Client portal + secure invitations | Implemented (needs live Supabase verification) |
| Vercel adapter | Phase 3 (contracts and capability matrix only) |
| GitHub adapter | Phase 4 (contracts and capability matrix only) |
| Supabase Management + domain adapters | Phase 5 (contracts only) |
| Verification engine + handover reports | Phase 6 (readiness checks implemented) |
| Database-backed transfer queue + retry worker | Implemented foundation |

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
| `INVITATION_SIGNING_SECRET` | Phase 2+ | HMAC key for signed invitation tokens |
| `PROVIDER_TOKEN_ENCRYPTION_KEY` | Phase 3+ | AES-256-GCM key for provider credentials |
| `CRON_SECRET` | Worker | Bearer secret for `/api/jobs/tick` |
| `VERCEL_CLIENT_ID/SECRET` | Phase 3 | Vercel OAuth app |
| `GITHUB_CLIENT_ID/SECRET` | Phase 4 | GitHub OAuth app |
| `SUPABASE_MANAGEMENT_API_TOKEN` | Phase 5 | Supabase Management API token |

Never expose the service-role key, Management API token or encryption keys to the
browser. None use the `NEXT_PUBLIC_` prefix.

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
| Vercel | OAuth | Discover projects, verify ownership | Create transfer claim | Client accepts claim in Vercel |
| GitHub | OAuth | Discover repo, validate permissions, verify destination, ZIP fallback | Initiate transfer | Recipient accepts transfer |
| Supabase | Management API token | Inspect projects, preview dependencies, verify organization | — | Organization/project transfer where no documented automated endpoint exists |
| Domain | Manual | Record registrar, verify DNS/HTTP | — | Registrar transfer and auth code |

## Testing and verification

```bash
npm run typecheck
npm run lint
npm run build
```

Phases 1-2 have been verified by typecheck, lint and a production build. Live
Supabase auth, database migrations and email delivery require a configured
project. Provider integrations and transfer flows are tested with mocked APIs
before any real transfer, and real transfers are only run on explicitly
authorized test projects.

## Deployment (Vercel)

1. Push this repository to GitHub.
2. Import it in Vercel.
3. Add every environment variable from `.env.example`.
4. Set `NEXT_PUBLIC_SITE_URL` to the production origin.
5. Add the production callback URLs to Supabase Auth:
   `https://YOUR_DOMAIN/auth/callback`.
6. Deploy. Check `/api/health` returns `200` before inviting clients.

## Roadmap

- **Phase 2:** signed invitation lifecycle, client email OTP identity
  verification, portal, transfer session tasks and progress UI. **Implemented.**
- **Phase 3:** Vercel OAuth, project discovery, claim generation/expiry,
  ownership verification against a real test project.
- **Phase 4:** GitHub OAuth, permission checks, transfer request, recipient
  acceptance, destination verification and archive fallback.
- **Phase 5:** Supabase Management API inspection/validation/preview, guided
  project transfer, domain instructions and DNS verification.
- **Phase 6:** comprehensive verification, PDF/JSON reports, security testing,
  delivery packages and production hardening.
