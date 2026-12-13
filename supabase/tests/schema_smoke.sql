\set ON_ERROR_STOP on

do $$
declare
  missing text;
  expected text[] := array[
    'profiles', 'clients', 'projects', 'integrations', 'integration_secrets',
    'handover_sessions', 'handover_accounts', 'transfer_tasks',
    'transfer_events', 'handover_documents', 'oauth_states', 'rate_limits',
    'audit_logs'
  ];
  table_name text;
begin
  foreach table_name in array expected loop
    if to_regclass('public.' || table_name) is null then
      missing := coalesce(missing || ', ', '') || table_name;
    end if;
  end loop;

  if missing is not null then
    raise exception 'Missing public tables: %', missing;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'handover_sessions'
      and column_name = 'receipt_confirmed_at'
  ) then
    raise exception 'handover_sessions.receipt_confirmed_at is missing';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'projects'
      and column_name = 'vercel_team_id'
  ) then
    raise exception 'projects.vercel_team_id is missing';
  end if;

  if to_regclass('public.handover_sessions_one_active_per_project') is null then
    raise exception 'Active handover unique index is missing';
  end if;

  if to_regprocedure('public.approve_handover(uuid)') is null then
    raise exception 'approve_handover(uuid) is missing';
  end if;

  if to_regprocedure('public.confirm_handover_receipt(uuid)') is null then
    raise exception 'confirm_handover_receipt(uuid) is missing';
  end if;

  if to_regprocedure('public.claim_transfer_tasks(integer)') is null then
    raise exception 'claim_transfer_tasks(integer) is missing';
  end if;

  if to_regprocedure('public.consume_rate_limit(text,integer,integer)') is null then
    raise exception 'consume_rate_limit(text,integer,integer) is missing';
  end if;

  if not exists (
    select 1 from storage.buckets where id = 'handover-documents'
  ) then
    raise exception 'handover-documents storage bucket is missing';
  end if;

  if (
    select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'handover_accounts'
  ) < 4 then
    raise exception 'handover_accounts policies are incomplete';
  end if;

  if not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'integration_secrets'
      and c.relrowsecurity
  ) then
    raise exception 'integration_secrets must have RLS enabled';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'integration_secrets'
  ) then
    raise exception 'integration_secrets must not expose policies';
  end if;
end $$;

select 'schema smoke tests passed' as result;
