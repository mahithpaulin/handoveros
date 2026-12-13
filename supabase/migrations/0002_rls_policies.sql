-- Row Level Security policies for HandoverOS.
-- Developers only see their own data. Clients only see sessions tied to their
-- verified identity. Provider credentials are service-role only.

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.integrations enable row level security;
alter table public.integration_secrets enable row level security;
alter table public.handover_sessions enable row level security;
alter table public.transfer_tasks enable row level security;
alter table public.transfer_events enable row level security;
alter table public.handover_documents enable row level security;
alter table public.oauth_states enable row level security;
alter table public.rate_limits enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles ------------------------------------------------------------------

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Clients -------------------------------------------------------------------

create policy "clients_select_own"
  on public.clients for select
  to authenticated
  using (developer_id = (select auth.uid()));

create policy "clients_insert_own"
  on public.clients for insert
  to authenticated
  with check (developer_id = (select auth.uid()));

create policy "clients_update_own"
  on public.clients for update
  to authenticated
  using (developer_id = (select auth.uid()))
  with check (developer_id = (select auth.uid()));

create policy "clients_delete_own"
  on public.clients for delete
  to authenticated
  using (developer_id = (select auth.uid()));

-- Projects ------------------------------------------------------------------

create policy "projects_select_own"
  on public.projects for select
  to authenticated
  using (developer_id = (select auth.uid()));

create policy "projects_insert_own"
  on public.projects for insert
  to authenticated
  with check (developer_id = (select auth.uid()));

create policy "projects_update_own"
  on public.projects for update
  to authenticated
  using (developer_id = (select auth.uid()))
  with check (developer_id = (select auth.uid()));

create policy "projects_delete_own"
  on public.projects for delete
  to authenticated
  using (developer_id = (select auth.uid()));

-- Integrations --------------------------------------------------------------

create policy "integrations_select_own"
  on public.integrations for select
  to authenticated
  using (developer_id = (select auth.uid()));

create policy "integrations_insert_own"
  on public.integrations for insert
  to authenticated
  with check (developer_id = (select auth.uid()));

create policy "integrations_update_own"
  on public.integrations for update
  to authenticated
  using (developer_id = (select auth.uid()))
  with check (developer_id = (select auth.uid()));

create policy "integrations_delete_own"
  on public.integrations for delete
  to authenticated
  using (developer_id = (select auth.uid()));

-- Secrets / OAuth state / rate limits have no client policies. Revoke default
-- grants as a second layer of protection.
revoke all on public.integration_secrets from anon, authenticated;
revoke all on public.oauth_states from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;

-- Handover sessions ---------------------------------------------------------

create policy "handover_sessions_select_developer"
  on public.handover_sessions for select
  to authenticated
  using (developer_id = (select auth.uid()));

create policy "handover_sessions_select_client"
  on public.handover_sessions for select
  to authenticated
  using (client_identity_id = (select auth.uid()));

create policy "handover_sessions_insert_developer"
  on public.handover_sessions for insert
  to authenticated
  with check (developer_id = (select auth.uid()));

create policy "handover_sessions_update_developer"
  on public.handover_sessions for update
  to authenticated
  using (developer_id = (select auth.uid()))
  with check (developer_id = (select auth.uid()));

create policy "handover_sessions_delete_developer"
  on public.handover_sessions for delete
  to authenticated
  using (developer_id = (select auth.uid()));

-- Transfer tasks ------------------------------------------------------------

create policy "transfer_tasks_select_developer"
  on public.transfer_tasks for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.id = transfer_tasks.handover_session_id
        and s.developer_id = (select auth.uid())
    )
  );

create policy "transfer_tasks_select_client"
  on public.transfer_tasks for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.id = transfer_tasks.handover_session_id
        and s.client_identity_id = (select auth.uid())
    )
  );

-- Transfer events -----------------------------------------------------------

create policy "transfer_events_select_developer"
  on public.transfer_events for select
  to authenticated
  using (
    (project_id is not null and exists (
      select 1 from public.projects p
      where p.id = transfer_events.project_id
        and p.developer_id = (select auth.uid())
    ))
    or (handover_session_id is not null and exists (
      select 1 from public.handover_sessions s
      where s.id = transfer_events.handover_session_id
        and s.developer_id = (select auth.uid())
    ))
  );

create policy "transfer_events_select_client"
  on public.transfer_events for select
  to authenticated
  using (
    handover_session_id is not null and exists (
      select 1 from public.handover_sessions s
      where s.id = transfer_events.handover_session_id
        and s.client_identity_id = (select auth.uid())
    )
  );

-- Handover documents --------------------------------------------------------

create policy "handover_documents_select_developer"
  on public.handover_documents for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.id = handover_documents.handover_session_id
        and s.developer_id = (select auth.uid())
    )
  );

create policy "handover_documents_select_client"
  on public.handover_documents for select
  to authenticated
  using (
    exists (
      select 1 from public.handover_sessions s
      where s.id = handover_documents.handover_session_id
        and s.client_identity_id = (select auth.uid())
    )
  );

-- Audit logs ----------------------------------------------------------------

create policy "audit_logs_select_own"
  on public.audit_logs for select
  to authenticated
  using (actor_id = (select auth.uid()));
