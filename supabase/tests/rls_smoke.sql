\set ON_ERROR_STOP on

begin;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dev1@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Dev One"}', now(), now()),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dev2@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Dev Two"}', now(), now()),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'client1@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Client One"}', now(), now()),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'client2@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Client Two"}', now(), now());

insert into public.clients (id, developer_id, full_name, email)
values
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'Client One', 'client1@example.com'),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000002', 'Client Two', 'client2@example.com');

insert into public.projects (id, developer_id, client_id, name, website_url)
values
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000011', 'First Project', 'https://one.example.com'),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000012', 'Second Project', 'https://two.example.com');

insert into public.handover_sessions (
  id, project_id, developer_id, client_id, status, token_hash,
  token_expires_at, client_email, client_identity_id, client_verified_at
) values (
  '00000000-0000-0000-0000-000000000031',
  '00000000-0000-0000-0000-000000000021',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000011',
  'client_verified',
  'test-token-hash',
  now() + interval '7 days',
  'client1@example.com',
  '00000000-0000-0000-0000-000000000003',
  now()
);

insert into public.transfer_tasks (
  id, handover_session_id, provider, operation, status, idempotency_key
) values
  ('00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000031', 'vercel', 'verify_site_availability', 'completed', 'test-completed'),
  ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000031', 'vercel', 'verify_ownership', 'prepared', 'test-prepared');

insert into public.transfer_events (
  handover_session_id, project_id, actor_type, event_type, message
) values (
  '00000000-0000-0000-0000-000000000031',
  '00000000-0000-0000-0000-000000000021',
  'system',
  'handover.created',
  'Test event.'
);

insert into public.handover_documents (
  handover_session_id, kind, file_name
) values (
  '00000000-0000-0000-0000-000000000031',
  'delivery_package',
  'test.zip'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';

do $$
declare n integer;
begin
  select count(*) into n from public.clients;
  if n <> 1 then raise exception 'developer client RLS failed: %', n; end if;

  select count(*) into n from public.projects;
  if n <> 2 then raise exception 'developer project RLS failed: %', n; end if;

  select count(*) into n from public.handover_sessions;
  if n <> 1 then raise exception 'developer session RLS failed: %', n; end if;

  select count(*) into n from public.transfer_tasks;
  if n <> 2 then raise exception 'developer task RLS failed: %', n; end if;

  select count(*) into n from public.transfer_events;
  if n <> 1 then raise exception 'developer event RLS failed: %', n; end if;

  select count(*) into n from public.handover_documents;
  if n <> 1 then raise exception 'developer document RLS failed: %', n; end if;
end $$;

reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;

do $$
declare n integer;
begin
  select count(*) into n from public.projects;
  if n <> 1 then raise exception 'second developer project RLS failed: %', n; end if;

  select count(*) into n from public.handover_sessions;
  if n <> 0 then raise exception 'second developer session leak: %', n; end if;
end $$;

reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;

do $$
declare n integer;
begin
  select count(*) into n from public.projects;
  if n <> 1 then raise exception 'client project RLS failed: %', n; end if;

  select count(*) into n from public.handover_sessions;
  if n <> 1 then raise exception 'client session RLS failed: %', n; end if;

  select count(*) into n from public.transfer_tasks;
  if n <> 2 then raise exception 'client task RLS failed: %', n; end if;

  select count(*) into n from public.clients;
  if n <> 0 then raise exception 'client clients leak: %', n; end if;

  insert into public.handover_accounts (
    handover_session_id, provider, account_identifier
  ) values (
    '00000000-0000-0000-0000-000000000031', 'vercel', 'client-team'
  );

  select count(*) into n from public.handover_accounts;
  if n <> 1 then raise exception 'client account insert RLS failed: %', n; end if;

  begin
    perform public.approve_handover('00000000-0000-0000-0000-000000000031');
    raise exception 'client approval unexpectedly succeeded';
  exception
    when others then
      if sqlerrm = 'client approval unexpectedly succeeded' then raise; end if;
  end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}';

do $$
declare n integer;
begin
  select count(*) into n from public.projects;
  if n <> 0 then raise exception 'second client project leak: %', n; end if;

  select count(*) into n from public.handover_sessions;
  if n <> 0 then raise exception 'second client session leak: %', n; end if;

  begin
    insert into public.handover_accounts (
      handover_session_id, provider, account_identifier
    ) values (
      '00000000-0000-0000-0000-000000000031', 'vercel', 'stolen-team'
    );
    raise exception 'client account insert unexpectedly succeeded';
  exception
    when insufficient_privilege then null;
    when others then
      if sqlerrm = 'client account insert unexpectedly succeeded' then raise; end if;
  end;
end $$;

do $$
begin
  begin
    perform 1 from public.integration_secrets limit 1;
    raise exception 'authenticated secrets read unexpectedly succeeded';
  exception
    when insufficient_privilege then return;
    when others then
      if sqlerrm = 'authenticated secrets read unexpectedly succeeded' then raise; end if;
  end;
end $$;

reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;

do $$
begin
  if not public.approve_handover('00000000-0000-0000-0000-000000000031') then
    raise exception 'developer approval failed';
  end if;
end $$;

reset role;

update public.handover_sessions
set status = 'verifying'
where id = '00000000-0000-0000-0000-000000000031';

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;

do $$
begin
  begin
    perform public.confirm_handover_receipt('00000000-0000-0000-0000-000000000031');
    raise exception 'receipt unexpectedly accepted outstanding tasks';
  exception
    when others then
      if sqlerrm = 'receipt unexpectedly accepted outstanding tasks' then raise; end if;
  end;
end $$;

reset role;

update public.transfer_tasks
set status = 'completed', completed_at = now()
where id = '00000000-0000-0000-0000-000000000042';

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;

do $$
declare v_status text;
  v_project_status text;
begin
  if not public.confirm_handover_receipt('00000000-0000-0000-0000-000000000031') then
    raise exception 'client receipt confirmation failed';
  end if;

  select status into v_status from public.handover_sessions
  where id = '00000000-0000-0000-0000-000000000031';
  if v_status <> 'completed' then
    raise exception 'session did not complete: %', v_status;
  end if;

  select status into v_project_status from public.projects
  where id = '00000000-0000-0000-0000-000000000021';
  if v_project_status <> 'transferred' then
    raise exception 'project did not transfer: %', v_project_status;
  end if;
end $$;

reset role;

select 'rls and rpc smoke tests passed' as result;

rollback;
