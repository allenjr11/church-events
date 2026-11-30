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
select pg_temp.check((select count(*) from public.events) = 8, 'admin sees 8 Grace events');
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

-- ---------------------------------------------------------------------------
-- Stage 2: events workspace
-- ---------------------------------------------------------------------------
select pg_temp.login('admin@demo.church-events.local');
select pg_temp.check((select count(*) from public.event_templates where is_system) = 12, 'admin sees the 12 system templates');
select pg_temp.check((select count(*) from public.custom_event_types) = 1, 'admin sees Grace''s custom event type');
do $$
declare v_church uuid; v_hope_template uuid; v_id uuid; v_n int;
begin
  select id into v_church from public.churches limit 1;

  v_id := public.save_event(v_church,
    jsonb_build_object('name', 'RLS test event', 'event_type', 'seminar', 'start_date', current_date + 3,
                       'end_date', current_date + 3, 'expected_attendees', 10),
    '[{"key": "chairs", "label": "Chairs", "quantity": 12, "unit": "chairs", "quantity_source": "calculated", "calculation": "10 + 2"}]');
  perform pg_temp.check((select count(*) from public.event_requirements where event_id = v_id) = 1, 'save_event creates event with requirements');

  perform public.save_event(v_church,
    jsonb_build_object('name', 'RLS test event (renamed)', 'event_type', 'seminar', 'start_date', current_date + 3,
                       'end_date', current_date + 4),
    '[{"key": "sound", "label": "Sound system"}, {"key": "custom_robes", "label": "Robes", "is_custom": true}]', v_id);
  perform pg_temp.check(
    (select string_agg(key, ',' order by sort_order) from public.event_requirements where event_id = v_id) = 'sound,custom_robes',
    'save_event replaces requirements on update');
  perform pg_temp.check((select duration_days from public.events where id = v_id) = 2, 'save_event updates dates');

  update public.event_templates set name = 'Hijacked' where is_system;
  get diagnostics v_n = row_count;
  perform pg_temp.check(v_n = 0, 'admin cannot edit system templates');

  reset role;
  select id into v_id from auth.users where email = 'hope@demo.church-events.local';
  set local role authenticated;
  begin
    perform public.save_event(v_church,
      jsonb_build_object('name', 'Bad organizer', 'event_type', 'seminar', 'start_date', current_date, 'end_date', current_date,
                         'organizer_id', v_id));
    raise exception 'FAILED: organizer from another church accepted';
  exception when sqlstate '22023' then raise notice 'ok: organizer must belong to the church';
  end;

  reset role;
  insert into public.event_templates (church_id, name, event_type, config)
  values ((select id from public.churches where name like '%Hope%'), 'Hope private template', 'crusade', '{}')
  returning id into v_hope_template;
  set local role authenticated;
  begin
    perform public.save_event(v_church,
      jsonb_build_object('name', 'Stolen template', 'event_type', 'crusade', 'start_date', current_date, 'end_date', current_date,
                         'template_id', v_hope_template));
    raise exception 'FAILED: another church''s template accepted';
  exception when sqlstate '22023' then raise notice 'ok: templates from other churches are rejected';
  end;
end $$;

select pg_temp.login('hope@demo.church-events.local');
select pg_temp.check((select count(*) from public.custom_event_types) = 0, 'hope admin cannot see Grace custom types');
select pg_temp.check((select count(*) from public.event_templates where not is_system) = 1, 'hope admin sees only own church templates');
do $$
declare v_grace uuid;
begin
  reset role;
  select id into v_grace from public.churches where name like '%Grace%';
  set local role authenticated;
  begin
    perform public.save_event(v_grace,
      jsonb_build_object('name', 'Injected', 'event_type', 'seminar', 'start_date', current_date, 'end_date', current_date));
    raise exception 'FAILED: cross-tenant save_event succeeded';
  exception when insufficient_privilege then raise notice 'ok: cross-tenant save_event blocked';
  end;
end $$;

select pg_temp.login('finance@demo.church-events.local');
do $$
declare v_church uuid;
begin
  select id into v_church from public.churches limit 1;
  begin
    perform public.save_event(v_church,
      jsonb_build_object('name', 'Finance event', 'event_type', 'seminar', 'start_date', current_date, 'end_date', current_date));
    raise exception 'FAILED: finance officer created an event';
  exception when insufficient_privilege then raise notice 'ok: finance officer cannot create events';
  end;
  begin
    insert into public.event_templates (church_id, name, event_type) values (v_church, 'Finance template', 'seminar');
    raise exception 'FAILED: finance officer created a template';
  exception when insufficient_privilege then raise notice 'ok: finance officer cannot create templates';
  end;
  begin
    insert into public.custom_event_types (church_id, name) values (v_church, 'Finance type');
    raise exception 'FAILED: finance officer created an event type';
  exception when insufficient_privilege then raise notice 'ok: finance officer cannot create event types';
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Stage 3: budget engine
-- ---------------------------------------------------------------------------
select pg_temp.login('admin@demo.church-events.local');
do $$
declare
  v_church uuid; v_youth uuid; v_thanks uuid; v_retreat_template uuid; v_new uuid; v_req uuid; v_cat uuid;
  v_n int; v_old timestamptz;
begin
  select id into v_church from public.churches limit 1;
  select id into v_youth from public.events where name = 'Youth Conference';
  select id into v_thanks from public.events where name = 'Annual Thanksgiving Service';

  -- Template budget categories are applied when an event is created from a template.
  select id into v_retreat_template from public.event_templates where is_system and name = 'Retreat';
  v_new := public.save_event(v_church,
    jsonb_build_object('name', 'RLS budget event', 'event_type', 'retreat', 'start_date', current_date + 50,
                       'end_date', current_date + 52, 'expected_attendees', 30, 'template_id', v_retreat_template));
  perform pg_temp.check(
    (select string_agg(c.key, ',' order by ec.sort_order) from public.event_budget_categories ec
       join public.budget_categories c on c.id = ec.category_id where ec.event_id = v_new)
      = 'transport,fuel_logistics,accommodation,food_catering,water_beverages,medical,printing',
    'template budget categories applied in order, without contingency');

  -- Adding an item in another category adds that category to the layout.
  select id into v_cat from public.budget_categories where church_id = v_church and key = 'security';
  insert into public.budget_items (church_id, event_id, category_id, name, quantity, unit)
  values (v_church, v_new, v_cat, 'Night guards', 2, 'guards');
  perform pg_temp.check(exists (select 1 from public.event_budget_categories where event_id = v_new and category_id = v_cat),
    'item category joins the event budget layout');

  -- Prices are never required, but approval needs every item priced.
  begin
    perform public.request_budget_approval(v_new);
    raise exception 'FAILED: unpriced budget submitted';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok: unpriced items block approval (%)', sqlerrm;
  end;
  begin
    insert into public.budget_items (church_id, event_id, name, quantity, price_source) values (v_church, v_new, 'Bad', 1, 'estimate');
    raise exception 'FAILED: estimate without a price accepted';
  exception when check_violation then raise notice 'ok: estimates must carry a price';
  end;

  -- The requester of the pending Youth budget cannot decide it.
  select id into v_req from public.budget_approvals where event_id = v_youth and status = 'pending';
  begin
    perform public.decide_budget_approval(v_req, 'approved');
    raise exception 'FAILED: requester approved own budget';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok: self-approval blocked';
  end;
  begin
    perform public.request_budget_approval(v_youth);
    raise exception 'FAILED: second pending request accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok: one pending request per event';
  end;

  -- Withdraw and resubmit: the event returns to planning, items to draft.
  delete from public.budget_approvals where id = v_req;
  get diagnostics v_n = row_count;
  perform pg_temp.check(v_n = 1, 'requester can withdraw a pending request');
  perform pg_temp.check((select status from public.events where id = v_youth) = 'planning', 'withdrawal moves event back to planning');
  perform pg_temp.check(not exists (select 1 from public.budget_items where event_id = v_youth and status <> 'draft'),
    'withdrawal returns items to draft');
  v_req := public.request_budget_approval(v_youth, 'Resubmitted');
  perform pg_temp.check(
    (select amount = round(subtotal * 1.10, 2) and item_count = 6 and jsonb_array_length(snapshot) = 6
       from public.budget_approvals where id = v_req),
    'request amount is computed from items plus 10% contingency');
  perform pg_temp.check((select status from public.events where id = v_youth) = 'awaiting_approval', 'request moves event to awaiting approval');
  begin
    update public.budget_items set quantity = quantity + 1 where event_id = v_youth;
    raise exception 'FAILED: item changed while awaiting approval';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok: budget is locked while awaiting approval';
  end;
  begin
    delete from public.budget_items where event_id = v_youth;
    raise exception 'FAILED: item deleted while awaiting approval';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok: items cannot be removed while awaiting approval';
  end;

  -- Catalog: changing a price re-dates it.
  update public.price_catalog set price_updated_at = now() - interval '300 days' where item_name = 'Diesel' returning price_updated_at into v_old;
  update public.price_catalog set unit_price = unit_price + 100 where item_name = 'Diesel';
  perform pg_temp.check((select price_updated_at > v_old from public.price_catalog where item_name = 'Diesel'),
    'price change re-dates the catalog item');

  -- Without budgets.approve, items cannot be marked approved.
  reset role;
  update public.roles set permissions = array_remove(permissions, 'budgets.approve') where church_id = v_church and key = 'church_admin';
  set local role authenticated;
  begin
    update public.budget_items set status = 'approved' where event_id = v_thanks;
    raise exception 'FAILED: item approved without permission';
  exception when insufficient_privilege then raise notice 'ok: item approval requires budgets.approve';
  end;
  reset role;
  update public.roles set permissions = permissions || 'budgets.approve'::text where church_id = v_church and key = 'church_admin';
  set local role authenticated;
end $$;

-- The finance officer decides the admin's request; decisions are final.
select pg_temp.login('finance@demo.church-events.local');
do $$
declare v_youth uuid; v_req uuid; v_n int;
begin
  select id into v_youth from public.events where name = 'Youth Conference';
  select id into v_req from public.budget_approvals where event_id = v_youth and status = 'pending';
  begin
    perform public.decide_budget_approval(v_req, 'rejected', '  ');
    raise exception 'FAILED: rejected without a reason';
  exception when sqlstate '22023' then raise notice 'ok: rejection needs a reason';
  end;
  perform public.decide_budget_approval(v_req, 'approved', 'Go ahead');
  perform pg_temp.check(
    (select e.status = 'approved' and e.approved_budget = a.amount and a.decided_by = (select auth.uid())
       from public.events e join public.budget_approvals a on a.event_id = e.id where a.id = v_req),
    'approval sets the approved budget, decider and event status');
  perform pg_temp.check(not exists (select 1 from public.budget_items where event_id = v_youth and status <> 'approved'),
    'approval approves the submitted items');
  perform pg_temp.check(
    (select count(*) from public.notifications n where n.entity_id = v_req and n.type = 'budget_decision') = 0,
    'decision notification is not visible to the decider');
  begin
    perform public.decide_budget_approval(v_req, 'rejected', 'Changed my mind');
    raise exception 'FAILED: decision changed';
  exception when sqlstate 'P0001' then raise notice 'ok: decisions are final';
  end;
  update public.budget_items set unit_price = unit_price + 1 where event_id = v_youth and name = 'Lunch';
  perform pg_temp.check((select status from public.budget_items where event_id = v_youth and name = 'Lunch') = 'draft',
    'editing an approved item sends it back to draft');
  insert into public.price_catalog (church_id, item_name, unit, unit_price)
  values ((select church_id from public.events where id = v_youth), 'Finance test item', 'pcs', 10);
  get diagnostics v_n = row_count;
  perform pg_temp.check(v_n = 1, 'finance officer can add catalog prices');
end $$;

select pg_temp.login('admin@demo.church-events.local');
select pg_temp.check(
  (select count(*) from public.notifications where type = 'budget_decision' and title = 'Budget approved') >= 1,
  'requester is notified of the decision');

-- Other tenants see none of it and cannot act on it.
select pg_temp.login('hope@demo.church-events.local');
select pg_temp.check((select count(*) from public.budget_items) = 0, 'hope admin sees no Grace budget items');
select pg_temp.check((select count(*) from public.price_catalog) = 0, 'hope admin sees no Grace catalog prices');
select pg_temp.check((select count(*) from public.event_budget_categories) = 0, 'hope admin sees no Grace budget layout');
do $$
declare v_thanks uuid; v_grace uuid;
begin
  reset role;
  select id into v_thanks from public.events where name = 'Annual Thanksgiving Service';
  select id into v_grace from public.churches where name like '%Grace%';
  set local role authenticated;
  begin
    perform public.set_event_budget_settings(v_thanks, 'USD', 5);
    raise exception 'FAILED: cross-tenant budget settings changed';
  exception when sqlstate 'P0002' then raise notice 'ok: cross-tenant budget settings blocked';
  end;
  begin
    perform public.request_budget_approval(v_thanks);
    raise exception 'FAILED: cross-tenant approval request';
  exception when sqlstate 'P0002' then raise notice 'ok: cross-tenant approval request blocked';
  end;
  begin
    insert into public.price_catalog (church_id, item_name, unit, unit_price) values (v_grace, 'Injected', 'pcs', 1);
    raise exception 'FAILED: cross-tenant catalog insert';
  exception when insufficient_privilege then raise notice 'ok: cross-tenant catalog insert blocked';
  end;
  begin
    perform public.reorder_budget_categories(v_grace, array[]::uuid[]);
    raise exception 'FAILED: cross-tenant category reorder';
  exception when insufficient_privilege then raise notice 'ok: cross-tenant category reorder blocked';
  end;
end $$;

rollback;
