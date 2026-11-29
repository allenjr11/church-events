-- RLS smoke test against the local demo seed. Run with:
--   docker exec -i supabase_db_church-events psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/rls_smoke.sql
-- Every check raises an exception on failure; the transaction is rolled back.

begin;

create or replace function pg_temp.login(p_email text) returns void language plpgsql as $$
declare v_id uuid;
begin
  reset role;
  select id into v_id from auth.users where email = p_email;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

create or replace function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAILED: %', p_label; end if;
  raise notice 'ok: %', p_label;
end $$;

-- Anonymous users see nothing
set local role anon;
do $$ begin
  perform 1 from public.events;
  raise exception 'FAILED: anon could read events';
exception when insufficient_privilege then raise notice 'ok: anon cannot read events';
end $$;
reset role;

-- Grace admin sees only Grace data
select pg_temp.login('admin@demo.church-events.local');
select pg_temp.check((select count(*) from public.churches) = 1, 'admin sees exactly one church');
select pg_temp.check((select count(*) from public.events where name like 'Hope Chapel%') = 0, 'admin cannot see Hope Chapel events');
select pg_temp.check((select count(*) from public.events) = 6, 'admin sees 6 Grace events');
select pg_temp.check(
  (select (public.dashboard_summary((select id from public.churches limit 1), current_date - 30, current_date + 90)
    -> 'kpis' ->> 'overdue_tasks')::int) = 3, 'dashboard counts 3 overdue tasks');

-- Hope admin cannot read or write Grace data
select pg_temp.login('hope@demo.church-events.local');
select pg_temp.check((select count(*) from public.events) = 1, 'hope admin sees only their event');
select pg_temp.check((select count(*) from public.profiles) = 1, 'hope admin sees only own profile');
do $$
declare v_grace uuid;
begin
  reset role;
  select id into v_grace from public.churches where name like '%Grace%';
  set local role authenticated;
  begin
    insert into public.events (church_id, name, event_type, start_date, end_date)
    values (v_grace, 'Injected', 'seminar', current_date, current_date);
    raise exception 'FAILED: cross-tenant insert succeeded';
  exception when insufficient_privilege then raise notice 'ok: cross-tenant insert blocked';
  end;
  begin
    perform public.dashboard_summary(v_grace, current_date, current_date + 30);
    raise exception 'FAILED: cross-tenant dashboard succeeded';
  exception when insufficient_privilege then raise notice 'ok: cross-tenant dashboard blocked';
  end;
end $$;

-- Finance officer: can approve expenses but cannot manage events or members
select pg_temp.login('finance@demo.church-events.local');
do $$
declare v_church uuid; v_n int;
begin
  select id into v_church from public.churches limit 1;
  update public.events set name = name || ' (edited)' where church_id = v_church;
  get diagnostics v_n = row_count;
  perform pg_temp.check(v_n = 0, 'finance officer cannot edit events');
  update public.expenses set approval_status = 'approved' where approval_status = 'pending';
  get diagnostics v_n = row_count;
  perform pg_temp.check(v_n = 1, 'finance officer can approve pending expense');
  begin
    perform public.invite_member(v_church, 'someone@example.com', 'viewer');
    raise exception 'FAILED: finance officer invited a member';
  exception when insufficient_privilege then raise notice 'ok: finance officer cannot invite';
  end;
  begin
    update public.profiles set is_super_admin = true where id = (select auth.uid());
    raise exception 'FAILED: user escalated to super admin';
  exception when insufficient_privilege then raise notice 'ok: cannot self-promote to super admin';
  end;
end $$;

-- Admin cannot remove the last Church Admin
select pg_temp.login('admin@demo.church-events.local');
do $$
begin
  update public.church_members set role_id = (select id from public.roles where key = 'viewer' and church_id = church_members.church_id)
  where user_id = (select auth.uid());
  set constraints all immediate;
  raise exception 'FAILED: last admin was demoted';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok: last admin cannot be demoted (%)', sqlerrm;
end $$;

rollback;
