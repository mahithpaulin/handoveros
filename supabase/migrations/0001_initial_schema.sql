-- HandoverOS initial schema
-- Requires PostgreSQL 15+ (Supabase).

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  company_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  developer_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  company text check (char_length(company) <= 120),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_id_developer_unique unique (id, developer_id)
);

create index clients_developer_id_idx on public.clients (developer_id);
create unique index clients_developer_email_unique
  on public.clients (developer_id, lower(email));

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  developer_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid,
  name text not null check (char_length(name) between 2 and 120),
  website_url text not null check (website_url ~* '^https?://'),
  description text check (char_length(description) <= 2000),
  hosting_provider text not null default 'vercel'
    check (hosting_provider in ('vercel', 'other', 'none')),
  repository_provider text not null default 'github'
    check (repository_provider in ('github', 'other', 'none')),
  database_provider text not null default 'supabase'
    check (database_provider in ('supabase', 'other', 'none')),
  domain_provider text not null default 'none'
    check (domain_provider in ('cloudflare', 'namecheap', 'godaddy', 'google_domains', 'other', 'none')),
  domain_name text check (char_length(domain_name) <= 253),
  repo_full_name text check (char_length(repo_full_name) <= 200),
  vercel_project_id text check (char_length(vercel_project_id) <= 120),
  supabase_project_ref text check (char_length(supabase_project_ref) <= 64),
  status text not null default 'draft'
    check (status in ('draft', 'in_handover', 'transferred', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_client_owner_fk
    foreign key (client_id, developer_id)
    references public.clients (id, developer_id)
    on delete set null (client_id)
);

create index projects_developer_id_idx on public.projects (developer_id);
create index projects_client_id_idx on public.projects (client_id);
create index projects_status_idx on public.projects (developer_id, status);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Integrations (metadata only; secrets live in integration_secrets)
-- ---------------------------------------------------------------------------

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  developer_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('vercel', 'github', 'supabase')),
  status text not null default 'disconnected'
    check (status in ('disconnected', 'connected', 'needs_attention', 'error')),
  account_label text,
  scopes text[],
  metadata jsonb not null default '{}'::jsonb,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint integrations_developer_provider_unique unique (developer_id, provider)
);

create index integrations_developer_id_idx on public.integrations (developer_id);

create trigger integrations_set_updated_at
  before update on public.integrations
  for each row execute function public.set_updated_at();

-- Credentials are encrypted with AES-256-GCM before storage. This table has no
-- RLS policies and no grants for client roles; only the service role may access
-- it through server-side code.
create table public.integration_secrets (
  integration_id uuid primary key references public.integrations (id) on delete cascade,
  encrypted_credentials text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger integration_secrets_set_updated_at
  before update on public.integration_secrets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Handover sessions
-- ---------------------------------------------------------------------------

create table public.handover_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  developer_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft', 'invited', 'client_verified', 'approved', 'in_progress', 'completed', 'cancelled')),
  token_hash text not null unique,
  token_expires_at timestamptz not null,
  client_email text not null,
  client_identity_id uuid references auth.users (id) on delete set null,
  client_verified_at timestamptz,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index handover_sessions_project_id_idx on public.handover_sessions (project_id);
create index handover_sessions_developer_id_idx on public.handover_sessions (developer_id);
create index handover_sessions_client_identity_idx
  on public.handover_sessions (client_identity_id);
create index handover_sessions_status_idx on public.handover_sessions (developer_id, status);

create trigger handover_sessions_set_updated_at
  before update on public.handover_sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Transfer tasks (database-backed job queue)
-- ---------------------------------------------------------------------------

create table public.transfer_tasks (
  id uuid primary key default gen_random_uuid(),
  handover_session_id uuid not null references public.handover_sessions (id) on delete cascade,
  provider text not null
    check (provider in ('vercel', 'github', 'supabase', 'domain', 'system')),
  operation text not null,
  status text not null default 'not_started'
    check (status in ('not_started', 'prepared', 'awaiting_client', 'in_progress', 'verifying', 'completed', 'needs_attention', 'failed', 'expired')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 20),
  idempotency_key text not null unique,
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  last_error text,
  scheduled_at timestamptz not null default now(),
  started_at timestamptz,
  timeout_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transfer_tasks_session_idx on public.transfer_tasks (handover_session_id);
create index transfer_tasks_queue_idx on public.transfer_tasks (status, scheduled_at);
create index transfer_tasks_provider_idx on public.transfer_tasks (provider);

create trigger transfer_tasks_set_updated_at
  before update on public.transfer_tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Transfer events (audit trail for a handover)
-- ---------------------------------------------------------------------------

create table public.transfer_events (
  id uuid primary key default gen_random_uuid(),
  handover_session_id uuid references public.handover_sessions (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  actor_type text not null default 'system'
    check (actor_type in ('developer', 'client', 'system')),
  actor_id uuid,
  event_type text not null,
  provider text,
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index transfer_events_session_idx
  on public.transfer_events (handover_session_id, created_at desc);
create index transfer_events_project_idx
  on public.transfer_events (project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Handover documents
-- ---------------------------------------------------------------------------

create table public.handover_documents (
  id uuid primary key default gen_random_uuid(),
  handover_session_id uuid not null references public.handover_sessions (id) on delete cascade,
  kind text not null
    check (kind in ('handover_report', 'delivery_package', 'verification_report', 'other')),
  file_name text not null,
  mime_type text,
  storage_path text,
  created_at timestamptz not null default now()
);

create index handover_documents_session_idx
  on public.handover_documents (handover_session_id, created_at desc);

-- ---------------------------------------------------------------------------
-- OAuth states (server-side only; PKCE verifier is encrypted)
-- ---------------------------------------------------------------------------

create table public.oauth_states (
  id uuid primary key default gen_random_uuid(),
  developer_id uuid references auth.users (id) on delete cascade,
  provider text not null check (provider in ('vercel', 'github', 'supabase')),
  state_hash text not null unique,
  encrypted_code_verifier text,
  redirect_to text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index oauth_states_expires_at_idx on public.oauth_states (expires_at);

-- ---------------------------------------------------------------------------
-- Rate limits (service-role only)
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  count integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Audit logs
-- ---------------------------------------------------------------------------

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_type text not null default 'system'
    check (actor_type in ('developer', 'client', 'system')),
  action text not null,
  resource_type text,
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
