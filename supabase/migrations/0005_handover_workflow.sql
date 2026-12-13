-- Handover workflow: client claim, destination accounts, approval and receipt.
-- Applies after 0001-0004.

-- ---------------------------------------------------------------------------
-- Session lifecycle additions
-- ---------------------------------------------------------------------------

alter table public.handover_sessions
  drop constraint if exists handover_sessions_status_check;

alter table public.handover_sessions
  add constraint handover_sessions_status_check
  check (status in (
    'draft',
    'invited',
    'client_verified',
    'approved',
    'in_progress',
    'verifying',
    'needs_attention',
    'completed',
    'cancelled'
  ));

alter table public.handover_sessions
  add column if not exists receipt_confirmed_at timestamptz,
  add column if not exists cancelled_at timestamptz;

-- Only one active handover per project. Completed and cancelled sessions are
-- retained for history and do not block a new handover.
create unique index if not exists handover_sessions_one_active_per_project
  on public.handover_sessions (project_id)
  where status not in ('completed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Destination accounts supplied by the client
-- ---------------------------------------------------------------------------

create table if not exists public.handover_accounts (
  id uuid primary key default gen_random_uuid(),
  handover_session_id uuid not null
    references public.handover_sessions (id) on delete cascade,
  provider text not null
    check (provider in ('vercel', 'github', 'supabase', 'domain')),
  account_identifier text not null
    check (char_length(account_identifier) between 1 and 300),
  account_label text check (char_length(account_label) <= 200),
  verification_method text check (char_length(verification_method) <= 80),
  verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint handover_accounts_session_provider_unique
    unique (handover_session_id, provider)
);

create index if not exists handover_accounts_session_idx
  on public.handover_accounts (handover_session_id);

drop trigger if exists handover_accounts_set_updated_at on public.handover_accounts;
create trigger handover_accounts_set_updated_at
  before update on public.handover_accounts
  for each row execute function public.set_updated_at();

alter table public.handover_accounts enable row level security;

create policy "handover_accounts_select_developer"
  on public.handover_accounts for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.id = handover_accounts.handover_session_id
        and s.developer_id = (select auth.uid())
    )
  );

create policy "handover_accounts_select_client"
  on public.handover_accounts for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.id = handover_accounts.handover_session_id
        and s.client_identity_id = (select auth.uid())
    )
  );

create policy "handover_accounts_insert_client"
  on public.handover_accounts for insert
  to authenticated
  with check (
    exists (
      select 1 from public.handover_sessions s
      where s.id = handover_accounts.handover_session_id
        and s.client_identity_id = (select auth.uid())
        and s.status in (
          'client_verified',
          'approved',
          'in_progress',
          'verifying',
          'needs_attention'
        )
    )
  );

create policy "handover_accounts_update_client"
  on public.handover_accounts for update
  to authenticated
  using (
    verified_at is null
    and exists (
      select 1 from public.handover_sessions s
      where s.id = handover_accounts.handover_session_id
        and s.client_identity_id = (select auth.uid())
        and s.status in (
          'client_verified',
          'approved',
          'in_progress',
          'verifying',
          'needs_attention'
        )
    )
  )
  with check (
    verified_at is null
    and exists (
      select 1 from public.handover_sessions s
      where s.id = handover_accounts.handover_session_id
        and s.client_identity_id = (select auth.uid())
        and s.status in (
          'client_verified',
          'approved',
          'in_progress',
          'verifying',
          'needs_attention'
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Clients may read projects they have a verified handover session for
-- ---------------------------------------------------------------------------

create policy "projects_select_client"
  on public.projects for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.project_id = projects.id
        and s.client_identity_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Approval (developer) and receipt (client)
-- ---------------------------------------------------------------------------

create or replace function public.approve_handover(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.handover_sessions;
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated.';
  end if;

  select * into v_session
  from public.handover_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Handover not found.';
  end if;

  if v_session.developer_id <> (select auth.uid()) then
    raise exception 'Not authorized.';
  end if;

  if v_session.status <> 'client_verified' then
    raise exception 'The client must verify their identity before approval.';
  end if;

  update public.handover_sessions
  set status = 'approved',
      approved_at = now(),
      updated_at = now()
  where id = p_session_id;

  insert into public.transfer_events (
    handover_session_id,
    project_id,
    actor_type,
    actor_id,
    event_type,
    message
  )
  values (
    p_session_id,
    v_session.project_id,
    'developer',
    (select auth.uid()),
    'handover.approved',
    'Developer approved the handover plan.'
  );

  return true;
end;
$$;

revoke all on function public.approve_handover(uuid) from public, anon;
grant execute on function public.approve_handover(uuid) to authenticated, service_role;

create or replace function public.confirm_handover_receipt(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.handover_sessions;
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated.';
  end if;

  select * into v_session
  from public.handover_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Handover not found.';
  end if;

  if v_session.client_identity_id is null
    or v_session.client_identity_id <> (select auth.uid()) then
    raise exception 'Not authorized.';
  end if;

  if v_session.status <> 'verifying' then
    raise exception 'The handover is not ready for receipt confirmation.';
  end if;

  if exists (
    select 1 from public.transfer_tasks
    where handover_session_id = p_session_id
      and status not in ('completed', 'expired')
  ) then
    raise exception 'Outstanding transfer steps remain.';
  end if;

  if not exists (
    select 1 from public.transfer_tasks
    where handover_session_id = p_session_id
      and status = 'completed'
  ) then
    raise exception 'No verified transfer steps are recorded.';
  end if;

  update public.handover_sessions
  set status = 'completed',
      completed_at = now(),
      receipt_confirmed_at = now(),
      updated_at = now()
  where id = p_session_id;

  update public.projects
  set status = 'transferred',
      updated_at = now()
  where id = v_session.project_id;

  insert into public.transfer_events (
    handover_session_id,
    project_id,
    actor_type,
    actor_id,
    event_type,
    message
  )
  values (
    p_session_id,
    v_session.project_id,
    'client',
    (select auth.uid()),
    'handover.receipt_confirmed',
    'Client confirmed receipt and took ownership of the handover.'
  );

  return true;
end;
$$;

revoke all on function public.confirm_handover_receipt(uuid) from public, anon;
grant execute on function public.confirm_handover_receipt(uuid)
  to authenticated, service_role;
