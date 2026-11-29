-- Activity log triggers and the dashboard aggregate.

create or replace function public.format_amount(p_amount numeric, p_church_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.currency from public.churches c where c.id = p_church_id), '') || ' '
    || to_char(p_amount, 'FM999,999,999,999,990');
$$;

create or replace function public.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_church uuid;
  v_event uuid;
  v_action text;
  v_summary text;
  v_entity uuid;
  v_event_name text;
begin
  if tg_table_name = 'events' then
    v_church := new.church_id; v_event := new.id; v_entity := new.id;
    if tg_op = 'INSERT' then
      v_action := 'event.created';
      v_summary := format('created event "%s"', new.name);
    elsif new.status is distinct from old.status then
      v_action := 'event.status_changed';
      v_summary := format('moved "%s" to %s', new.name, replace(new.status::text, '_', ' '));
    elsif new.approved_budget is distinct from old.approved_budget and new.approved_budget is not null then
      v_action := 'event.budget_approved';
      v_summary := format('set the approved budget of "%s" to %s', new.name,
        public.format_amount(new.approved_budget, new.church_id));
    end if;

  elsif tg_table_name = 'tasks' then
    v_church := new.church_id; v_event := new.event_id; v_entity := new.id;
    if tg_op = 'INSERT' then
      v_action := 'task.created';
      v_summary := format('added task "%s"', new.title);
    elsif new.status is distinct from old.status then
      v_action := 'task.status_changed';
      v_summary := case new.status
        when 'completed' then format('completed task "%s"', new.title)
        else format('marked task "%s" as %s', new.title, replace(new.status::text, '_', ' '))
      end;
    end if;

  elsif tg_table_name = 'expenses' then
    v_church := new.church_id; v_event := new.event_id; v_entity := new.id;
    if tg_op = 'INSERT' then
      v_action := 'expense.recorded';
      v_summary := format('recorded expense "%s" (%s)', new.item, public.format_amount(new.amount, new.church_id));
    elsif new.approval_status is distinct from old.approval_status and new.approval_status <> 'pending' then
      v_action := 'expense.' || new.approval_status::text;
      v_summary := format('%s expense "%s" (%s)', new.approval_status::text, new.item,
        public.format_amount(new.amount, new.church_id));
    end if;

  elsif tg_table_name = 'budget_approvals' then
    v_church := new.church_id; v_event := new.event_id; v_entity := new.id;
    select e.name into v_event_name from public.events e where e.id = new.event_id;
    if tg_op = 'INSERT' then
      v_action := 'budget.approval_requested';
      v_summary := format('requested budget approval of %s for "%s"',
        public.format_amount(new.amount, new.church_id), v_event_name);
    elsif new.status is distinct from old.status and new.status <> 'pending' then
      v_action := 'budget.' || new.status::text;
      v_summary := format('%s the budget of %s for "%s"', new.status::text,
        public.format_amount(new.amount, new.church_id), v_event_name);
    end if;

  elsif tg_table_name = 'church_members' then
    v_church := new.church_id; v_entity := new.id;
    if new.status = 'active' and new.user_id is not null
       and (tg_op = 'INSERT' or old.status is distinct from 'active') then
      v_action := 'member.joined';
      v_summary := format('added %s to the church',
        coalesce((select nullif(p.full_name, '') from public.profiles p where p.id = new.user_id), 'a member'));
      v_actor := coalesce(v_actor, new.user_id);
    elsif tg_op = 'INSERT' and new.status = 'invited' then
      v_action := 'member.invited';
      v_summary := format('invited %s', new.invited_email);
    end if;
  end if;

  if v_action is not null then
    insert into public.event_activities (church_id, event_id, actor_id, action, entity_type, entity_id, summary)
    values (v_church, v_event, v_actor, v_action, tg_table_name, v_entity, v_summary);
  end if;

  return new;
end;
$$;

create trigger events_log_activity after insert or update on public.events
  for each row execute function public.log_activity();
create trigger tasks_log_activity after insert or update on public.tasks
  for each row execute function public.log_activity();
create trigger expenses_log_activity after insert or update on public.expenses
  for each row execute function public.log_activity();
create trigger budget_approvals_log_activity after insert or update on public.budget_approvals
  for each row execute function public.log_activity();
create trigger church_members_log_activity after insert or update on public.church_members
  for each row execute function public.log_activity();

-- ---------------------------------------------------------------------------
-- Dashboard aggregate. Runs as the caller so RLS still filters every row.
-- Event-based figures cover events whose start date falls in [p_from, p_to].
-- Task deadlines and overdue counts are always relative to today.
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_summary(p_church_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date;
  v_month_start date;
  v_month_end date;
  v_result jsonb;
begin
  if not public.is_church_member(p_church_id) then
    raise exception 'Not a member of this church' using errcode = '42501';
  end if;
  select (now() at time zone c.timezone)::date into v_today from public.churches c where c.id = p_church_id;
  if p_to < p_from then
    raise exception 'The end date must be on or after the start date' using errcode = '22023';
  end if;

  v_month_end := date_trunc('month', p_to)::date;
  v_month_start := least(date_trunc('month', p_from)::date, (v_month_end - interval '5 months')::date);
  if v_month_start < (v_month_end - interval '23 months')::date then
    v_month_start := (v_month_end - interval '23 months')::date;
  end if;

  with
  window_events as (
    select e.*
    from public.events e
    where e.church_id = p_church_id
      and e.start_date between p_from and p_to
  ),
  live_events as (
    select * from window_events where status <> 'cancelled'
  ),
  planned as (
    select bi.event_id,
           sum(bi.total) as items_total
    from public.budget_items bi
    join live_events le on le.id = bi.event_id
    where bi.status <> 'rejected'
    group by bi.event_id
  ),
  spent as (
    select x.event_id,
           sum(x.amount) filter (where x.approval_status = 'approved') as approved_spend,
           sum(x.amount) filter (where x.approval_status = 'pending') as pending_spend
    from public.expenses x
    join live_events le on le.id = x.event_id
    group by x.event_id
  ),
  event_tasks as (
    select t.event_id,
           count(*) filter (where t.status <> 'cancelled') as total,
           count(*) filter (where t.status = 'completed') as completed,
           count(*) filter (where t.status not in ('completed', 'cancelled') and t.due_date < v_today) as overdue
    from public.tasks t
    join live_events le on le.id = t.event_id
    group by t.event_id
  ),
  per_event as (
    select le.id, le.name, le.event_type, le.custom_type_label, le.status, le.priority,
           le.start_date, le.end_date, le.location, le.expected_attendees,
           le.approved_budget,
           round(coalesce(p.items_total, 0) * (1 + coalesce(le.contingency_pct, c.default_contingency_pct) / 100), 2) as planned_budget,
           coalesce(s.approved_spend, 0) as actual_spend,
           coalesce(s.pending_spend, 0) as pending_spend,
           coalesce(et.total, 0) as tasks_total,
           coalesce(et.completed, 0) as tasks_completed,
           coalesce(et.overdue, 0) as tasks_overdue
    from live_events le
    join public.churches c on c.id = le.church_id
    left join planned p on p.event_id = le.id
    left join spent s on s.event_id = le.id
    left join event_tasks et on et.event_id = le.id
  ),
  open_tasks as (
    select t.id, t.title, t.due_date, t.status, t.priority, t.event_id, e.name as event_name,
           pr.full_name as owner_name
    from public.tasks t
    left join public.events e on e.id = t.event_id
    left join public.profiles pr on pr.id = t.owner_id
    where t.church_id = p_church_id
      and t.status not in ('completed', 'cancelled')
      and t.due_date is not null
      and (e.id is null or e.status <> 'cancelled')
  ),
  months as (
    select generate_series(v_month_start, v_month_end, interval '1 month')::date as month
  ),
  monthly as (
    select m.month,
           (select count(*) from public.events e
             where e.church_id = p_church_id and e.status <> 'cancelled'
               and date_trunc('month', e.start_date) = m.month) as events,
           (select coalesce(sum(x.amount), 0) from public.expenses x
             where x.church_id = p_church_id and x.approval_status = 'approved'
               and date_trunc('month', x.expense_date) = m.month) as expenses
    from months m
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'today', v_today),
    'kpis', jsonb_build_object(
      'events_total', (select count(*) from live_events),
      'upcoming_events', (select count(*) from live_events
                            where end_date >= v_today and status not in ('completed')),
      'events_in_planning', (select count(*) from live_events
                               where status in ('draft', 'planning', 'awaiting_approval')),
      'approved_budget', (select coalesce(sum(approved_budget), 0) from per_event),
      'planned_budget', (select coalesce(sum(planned_budget), 0) from per_event),
      'actual_expenses', (select coalesce(sum(actual_spend), 0) from per_event),
      'pending_expenses', (select coalesce(sum(pending_spend), 0) from per_event),
      'remaining_budget', (select coalesce(sum(approved_budget), 0) - coalesce(sum(actual_spend) filter (where approved_budget is not null), 0) from per_event),
      'events_with_approved_budget', (select count(*) from per_event where approved_budget is not null),
      'tasks_total', (select coalesce(sum(tasks_total), 0) from per_event),
      'tasks_completed', (select coalesce(sum(tasks_completed), 0) from per_event),
      'overdue_tasks', (select count(*) from open_tasks where due_date < v_today),
      'due_next_14_days', (select count(*) from open_tasks where due_date between v_today and v_today + 14),
      'pending_budget_approvals', (select count(*) from public.budget_approvals ba
                                     where ba.church_id = p_church_id and ba.status = 'pending')
    ),
    'status_breakdown', coalesce((
      select jsonb_object_agg(status, n) from (
        select status::text as status, count(*) as n from window_events group by status
      ) s), '{}'::jsonb),
    'upcoming_events', coalesce((
      select jsonb_agg(to_jsonb(pe) order by pe.start_date, pe.name)
      from (select * from per_event where end_date >= v_today and status <> 'completed'
            order by start_date, name limit 6) pe), '[]'::jsonb),
    'budget_by_event', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pe.id, 'name', pe.name, 'planned', pe.planned_budget,
        'approved', coalesce(pe.approved_budget, 0), 'actual', pe.actual_spend) order by pe.start_date)
      from (select * from per_event
            where planned_budget > 0 or approved_budget is not null or actual_spend > 0
            order by start_date limit 8) pe), '[]'::jsonb),
    'deadlines', coalesce((
      select jsonb_agg(to_jsonb(ot) order by ot.due_date, ot.title)
      from (select * from open_tasks where due_date between v_today and v_today + 14
            order by due_date, title limit 8) ot), '[]'::jsonb),
    'overdue', coalesce((
      select jsonb_agg(to_jsonb(ot) order by ot.due_date, ot.title)
      from (select * from open_tasks where due_date < v_today
            order by due_date, title limit 8) ot), '[]'::jsonb),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('month', month, 'events', events, 'expenses', expenses) order by month)
      from monthly), '[]'::jsonb),
    'recent_activity', coalesce((
      select jsonb_agg(a order by a.created_at desc)
      from (
        select ea.id, ea.action, ea.summary, ea.entity_type, ea.event_id, ea.created_at,
               coalesce(nullif(pr.full_name, ''), 'System') as actor_name
        from public.event_activities ea
        left join public.profiles pr on pr.id = ea.actor_id
        where ea.church_id = p_church_id
        order by ea.created_at desc
        limit 10
      ) a), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.dashboard_summary(uuid, date, date) from public, anon;
grant execute on function public.dashboard_summary(uuid, date, date) to authenticated;
