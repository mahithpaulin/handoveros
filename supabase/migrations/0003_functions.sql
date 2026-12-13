-- Database-backed job queue and rate limiting helpers.
-- Only the service role may execute these functions.

create or replace function public.claim_transfer_tasks(p_limit integer default 5)
returns setof public.transfer_tasks
language sql
security definer
set search_path = public
as $$
  with due as (
    select t.id
    from public.transfer_tasks t
    where t.attempt_count < t.max_attempts
      and (
        (t.status = 'prepared' and t.scheduled_at <= now())
        or (t.status = 'in_progress' and t.timeout_at is not null and t.timeout_at < now())
      )
    order by t.scheduled_at asc
    for update skip locked
    limit least(greatest(p_limit, 1), 25)
  )
  update public.transfer_tasks t
  set status = 'in_progress',
      attempt_count = t.attempt_count + 1,
      started_at = now(),
      timeout_at = now() + interval '5 minutes',
      updated_at = now()
  from due
  where t.id = due.id
  returning t.*;
$$;

revoke all on function public.claim_transfer_tasks(integer) from public, anon, authenticated;
grant execute on function public.claim_transfer_tasks(integer) to service_role;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.rate_limits (key, window_started_at, count)
  values (p_key, now(), 1)
  on conflict (key) do update
  set count = case
        when public.rate_limits.window_started_at
          < now() - make_interval(secs => p_window_seconds)
        then 1
        else public.rate_limits.count + 1
      end,
      window_started_at = case
        when public.rate_limits.window_started_at
          < now() - make_interval(secs => p_window_seconds)
        then now()
        else public.rate_limits.window_started_at
      end
  returning count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
