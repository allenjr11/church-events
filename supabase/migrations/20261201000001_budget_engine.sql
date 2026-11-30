-- Stage 3: budget engine. Per-event budget categories (applied from templates
-- and kept in sync with items), calculated and priced budget items, price
-- catalog freshness, and the budget approval workflow with notifications.

-- ---------------------------------------------------------------------------
-- Church budget settings
-- ---------------------------------------------------------------------------
alter table public.churches
  add column price_stale_days int not null default 90 check (price_stale_days between 7 and 730),
  add column allow_budget_self_approval boolean not null default false;

comment on column public.churches.price_stale_days is
  'Catalog prices not confirmed within this many days are flagged as stale.';
comment on column public.churches.allow_budget_self_approval is
  'When false, the member who requested a budget approval cannot decide it.';

-- ---------------------------------------------------------------------------
-- Church budget categories
-- ---------------------------------------------------------------------------
alter table public.budget_categories
  add constraint budget_categories_name_length check (char_length(trim(name)) between 2 and 80),
  add constraint budget_categories_description_length check (char_length(description) <= 300);

create index budget_categories_church_order_idx on public.budget_categories (church_id, sort_order);

-- ---------------------------------------------------------------------------
-- Categories used by an event's budget, in the order the event shows them
-- ---------------------------------------------------------------------------
create table public.event_budget_categories (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  category_id uuid not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, category_id),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade,
  foreign key (category_id, church_id) references public.budget_categories (id, church_id) on delete cascade
);

create index event_budget_categories_church_idx on public.event_budget_categories (church_id);
create index event_budget_categories_category_idx on public.event_budget_categories (category_id);

alter table public.event_budget_categories enable row level security;
revoke all on public.event_budget_categories from anon;

create policy "members can read" on public.event_budget_categories
  for select to authenticated using (public.is_church_member(church_id));
create policy "permitted members can insert" on public.event_budget_categories
  for insert to authenticated with check (public.has_church_permission(church_id, 'budgets.manage'));
create policy "permitted members can update" on public.event_budget_categories
  for update to authenticated
  using (public.has_church_permission(church_id, 'budgets.manage'))
  with check (public.has_church_permission(church_id, 'budgets.manage'));
create policy "permitted members can delete" on public.event_budget_categories
  for delete to authenticated using (public.has_church_permission(church_id, 'budgets.manage'));

-- ---------------------------------------------------------------------------
-- Budget items: prices may be unknown (never invented), quantities record
-- whether and how they were calculated
-- ---------------------------------------------------------------------------
alter table public.budget_items
  alter column unit_price drop not null,
  alter column unit_price drop default,
  add column quantity_source text not null default 'manual' check (quantity_source in ('calculated', 'manual')),
  add column calculator text check (calculator ~ '^[a-z][a-z_]{1,30}$'),
  add column calc_inputs jsonb check (calc_inputs is null or jsonb_typeof(calc_inputs) = 'object'),
  add column requirement_key text check (requirement_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  add column priced_at timestamptz,
  add constraint budget_items_name_length check (char_length(trim(name)) between 1 and 200),
  add constraint budget_items_unit_length check (char_length(unit) <= 40),
  add constraint budget_items_text_lengths check (
    coalesce(char_length(description), 0) <= 1000
    and coalesce(char_length(notes), 0) <= 1000
    and coalesce(char_length(assumption_note), 0) <= 1000
  ),
  add constraint budget_items_estimate_has_price check (price_source = 'user_entered' or unit_price is not null);

create index budget_items_event_order_idx on public.budget_items (event_id, category_id, sort_order);
create index budget_items_catalog_idx on public.budget_items (catalog_item_id);

update public.budget_items set priced_at = updated_at where unit_price is not null;

create or replace function public.budget_is_locked(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.budget_approvals where event_id = p_event_id and status = 'pending');
$$;

-- Stamps when a price was set, sends edited approved items back to draft and
-- keeps approval decisions (approved / rejected) to members who may approve.
create or replace function public.prepare_budget_item()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.unit_price is not null then
      new.priced_at := coalesce(new.priced_at, now());
    end if;
  else
    if new.unit_price is distinct from old.unit_price then
      new.priced_at := case when new.unit_price is null then null else now() end;
    end if;
    if old.status = 'approved' and new.status = 'approved'
       and (new.quantity, new.unit_price, new.category_id) is distinct from (old.quantity, old.unit_price, old.category_id) then
      new.status := 'draft';
    end if;
  end if;

  if new.status in ('approved', 'rejected')
     and (tg_op = 'INSERT' or new.status is distinct from old.status)
     and not public.has_church_permission(new.church_id, 'budgets.approve') then
    raise exception 'Only members who can approve budgets can approve or reject items' using errcode = '42501';
  end if;

  if (tg_op = 'INSERT'
      or (new.name, new.quantity, new.unit_price, new.category_id, new.event_id)
         is distinct from (old.name, old.quantity, old.unit_price, old.category_id, old.event_id))
     and public.budget_is_locked(new.event_id) then
    raise exception 'This budget is awaiting approval. Withdraw the request before changing items' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger budget_items_prepare before insert or update on public.budget_items
  for each row execute function public.prepare_budget_item();

create or replace function public.prevent_locked_item_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if public.budget_is_locked(old.event_id) and exists (select 1 from public.events where id = old.event_id) then
    raise exception 'This budget is awaiting approval. Withdraw the request before removing items' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger budget_items_prevent_locked_delete before delete on public.budget_items
  for each row execute function public.prevent_locked_item_delete();

-- An item's category is always part of the event's budget layout.
create or replace function public.sync_event_budget_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category_id is not null then
    insert into public.event_budget_categories (church_id, event_id, category_id, sort_order)
    select new.church_id, new.event_id, new.category_id,
           coalesce((select max(sort_order) + 1 from public.event_budget_categories where event_id = new.event_id), 1)
    on conflict (event_id, category_id) do nothing;
  end if;
  return null;
end;
$$;

create trigger budget_items_sync_category after insert or update of category_id on public.budget_items
  for each row execute function public.sync_event_budget_category();

-- ---------------------------------------------------------------------------
-- Price catalog: one price per item and unit; changing a price re-dates it
-- ---------------------------------------------------------------------------
alter table public.price_catalog
  add constraint price_catalog_item_length check (char_length(trim(item_name)) between 2 and 200),
  add constraint price_catalog_unit_length check (char_length(trim(unit)) between 1 and 40),
  add constraint price_catalog_notes_length check (char_length(notes) <= 1000);

create unique index price_catalog_item_unit_idx on public.price_catalog (church_id, lower(item_name), lower(unit));
create index price_catalog_updated_idx on public.price_catalog (church_id, price_updated_at);

create or replace function public.redate_catalog_price()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.unit_price is distinct from old.unit_price and new.price_updated_at is not distinct from old.price_updated_at then
    new.price_updated_at := now();
  end if;
  if new.price_updated_at > now() then
    new.price_updated_at := now();
  end if;
  return new;
end;
$$;

create trigger price_catalog_redate before update on public.price_catalog
  for each row execute function public.redate_catalog_price();

alter table public.suppliers
  add constraint suppliers_name_length check (char_length(trim(name)) between 2 and 160);

create unique index suppliers_church_name_idx on public.suppliers (church_id, lower(name));

-- ---------------------------------------------------------------------------
-- Template budget categories
-- ---------------------------------------------------------------------------

-- Adds the template's budget categories (by key) to the event, after any it
-- already has. The computed contingency line replaces a "Contingency" section.
create or replace function public.apply_template_categories_internal(p_event_id uuid, p_template_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
  v_count int;
begin
  select e.church_id into v_church from public.events e where e.id = p_event_id;
  if v_church is null then
    return 0;
  end if;

  with keys as (
    select k.key, k.ord
    from public.event_templates t,
         jsonb_array_elements_text(
           case when jsonb_typeof(t.config -> 'budgetCategories') = 'array' then t.config -> 'budgetCategories' else '[]'::jsonb end
         ) with ordinality as k(key, ord)
    where t.id = p_template_id and (t.church_id is null or t.church_id = v_church)
  ),
  base as (
    select coalesce(max(sort_order), 0) as top from public.event_budget_categories where event_id = p_event_id
  )
  insert into public.event_budget_categories (church_id, event_id, category_id, sort_order)
  select v_church, p_event_id, c.id, base.top + row_number() over (order by keys.ord)
  from keys
  join public.budget_categories c on c.church_id = v_church and c.key = keys.key and c.is_active
  cross join base
  where keys.key <> 'contingency'
  on conflict (event_id, category_id) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.apply_template_categories_internal(uuid, uuid) from public, anon, authenticated;

create or replace function public.apply_template_categories_on_create()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.apply_template_categories_internal(new.id, new.template_id);
  return null;
end;
$$;

create trigger events_apply_template_categories after insert on public.events
  for each row when (new.template_id is not null)
  execute function public.apply_template_categories_on_create();

create or replace function public.apply_template_budget_categories(p_event_id uuid, p_template_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.events where id = p_event_id;
  if v_church is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if not public.has_church_permission(v_church, 'budgets.manage') then
    raise exception 'You do not have permission to manage budgets' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.event_templates t
    where t.id = p_template_id and (t.church_id is null or t.church_id = v_church)
  ) then
    raise exception 'Unknown template' using errcode = '22023';
  end if;
  return public.apply_template_categories_internal(p_event_id, p_template_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Ordering
-- ---------------------------------------------------------------------------
create or replace function public.reorder_budget_categories(p_church_id uuid, p_category_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.has_church_permission(p_church_id, 'budgets.manage') then
    raise exception 'You do not have permission to manage budget categories' using errcode = '42501';
  end if;
  update public.budget_categories c
  set sort_order = x.ord
  from unnest(p_category_ids) with ordinality as x(id, ord)
  where c.id = x.id and c.church_id = p_church_id;
end;
$$;

create or replace function public.reorder_event_budget_categories(p_event_id uuid, p_category_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.events where id = p_event_id;
  if v_church is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if not public.has_church_permission(v_church, 'budgets.manage') then
    raise exception 'You do not have permission to manage budgets' using errcode = '42501';
  end if;
  update public.event_budget_categories ec
  set sort_order = x.ord
  from unnest(p_category_ids) with ordinality as x(id, ord)
  where ec.event_id = p_event_id and ec.category_id = x.id;
end;
$$;

create or replace function public.reorder_budget_items(p_event_id uuid, p_item_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.events where id = p_event_id;
  if v_church is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if not public.has_church_permission(v_church, 'budgets.manage') then
    raise exception 'You do not have permission to manage budgets' using errcode = '42501';
  end if;
  update public.budget_items bi
  set sort_order = x.ord
  from unnest(p_item_ids) with ordinality as x(id, ord)
  where bi.event_id = p_event_id and bi.id = x.id and bi.sort_order is distinct from x.ord::int;
end;
$$;

-- ---------------------------------------------------------------------------
-- Event budget settings (currency and contingency) for budget managers, who
-- may not be allowed to edit the rest of the event
-- ---------------------------------------------------------------------------
create or replace function public.set_event_budget_settings(p_event_id uuid, p_currency text, p_contingency_pct numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.events where id = p_event_id;
  if v_church is null or not public.is_church_member(v_church) then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if not public.has_church_permission(v_church, 'budgets.manage') then
    raise exception 'You do not have permission to manage budgets' using errcode = '42501';
  end if;
  if p_currency is not null and upper(p_currency) !~ '^[A-Z]{3}$' then
    raise exception 'Use a three-letter currency code' using errcode = '22023';
  end if;
  if p_contingency_pct is not null and (p_contingency_pct < 0 or p_contingency_pct > 100) then
    raise exception 'Contingency must be between 0 and 100%%' using errcode = '22023';
  end if;
  if exists (select 1 from public.budget_approvals where event_id = p_event_id and status = 'pending') then
    raise exception 'A budget approval is pending. Withdraw it before changing currency or contingency' using errcode = 'P0001';
  end if;

  update public.events
  set currency = upper(nullif(trim(p_currency), '')),
      contingency_pct = p_contingency_pct
  where id = p_event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Budget approvals
-- ---------------------------------------------------------------------------
alter table public.budget_approvals
  add column subtotal numeric(16,2) check (subtotal >= 0),
  add column contingency_pct numeric(5,2) check (contingency_pct between 0 and 100),
  add column currency char(3) check (currency ~ '^[A-Z]{3}$'),
  add column item_count int check (item_count >= 0),
  add column snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(snapshot) = 'array'),
  add column decision_notes text check (char_length(decision_notes) <= 1000),
  add constraint budget_approvals_notes_length check (char_length(notes) <= 1000);

create unique index budget_approvals_one_pending_idx on public.budget_approvals (event_id) where status = 'pending';

-- Requested figures are immutable, decisions are final and (unless the church
-- allows it) nobody decides their own request. On approval the event gets its
-- approved budget and the proposed items are approved.
create or replace function public.apply_budget_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.event_id, new.church_id, new.amount, new.subtotal, new.contingency_pct, new.currency, new.snapshot,
      new.requested_by, new.requested_at, new.notes)
     is distinct from
     (old.event_id, old.church_id, old.amount, old.subtotal, old.contingency_pct, old.currency, old.snapshot,
      old.requested_by, old.requested_at, old.notes) then
    raise exception 'A budget request cannot be changed after it is submitted' using errcode = 'P0001';
  end if;
  if old.status <> 'pending' then
    raise exception 'This budget request has already been decided' using errcode = 'P0001';
  end if;
  if new.status = 'pending' then
    return new;
  end if;
  if old.requested_by = (select auth.uid())
     and not (select c.allow_budget_self_approval from public.churches c where c.id = new.church_id) then
    raise exception 'You cannot decide your own budget request. Another member who can approve budgets must decide it'
      using errcode = 'P0001';
  end if;

  new.decided_by := (select auth.uid());
  new.decided_at := now();

  if new.status = 'approved' then
    update public.events
    set approved_budget = new.amount,
        currency = coalesce(currency, new.currency),
        status = case when status in ('draft', 'planning', 'awaiting_approval') then 'approved'::public.event_status else status end
    where id = new.event_id;
    update public.budget_items
    set status = 'approved'
    where event_id = new.event_id and status = 'proposed';
  else
    update public.events set status = 'planning' where id = new.event_id and status = 'awaiting_approval';
    update public.budget_items set status = 'draft' where event_id = new.event_id and status = 'proposed';
  end if;
  return new;
end;
$$;

-- On request, the event moves to awaiting approval and its items are proposed.
create or replace function public.on_budget_approval_requested()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events set status = 'awaiting_approval'
  where id = new.event_id and status in ('draft', 'planning');
  update public.budget_items set status = 'proposed'
  where event_id = new.event_id and status = 'draft';
  return null;
end;
$$;

create trigger budget_approvals_requested after insert on public.budget_approvals
  for each row execute function public.on_budget_approval_requested();

-- Requesters may withdraw a pending request; the event goes back to planning.
create policy "requesters can withdraw pending approvals" on public.budget_approvals
  for delete to authenticated
  using (
    status = 'pending'
    and requested_by = (select auth.uid())
    and public.has_church_permission(church_id, 'budgets.manage')
  );

create or replace function public.on_budget_approval_withdrawn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'pending' or not exists (select 1 from public.events where id = old.event_id) then
    return null;
  end if;
  update public.events set status = 'planning' where id = old.event_id and status = 'awaiting_approval';
  update public.budget_items set status = 'draft' where event_id = old.event_id and status = 'proposed';
  insert into public.event_activities (church_id, event_id, actor_id, action, entity_type, entity_id, summary)
  select old.church_id, old.event_id, (select auth.uid()), 'budget.approval_withdrawn', 'budget_approvals', old.id,
         format('withdrew the budget request of %s for "%s"', public.format_amount(old.amount, old.church_id), e.name)
  from public.events e where e.id = old.event_id;
  return null;
end;
$$;

create trigger budget_approvals_withdrawn after delete on public.budget_approvals
  for each row execute function public.on_budget_approval_withdrawn();

-- Approvers hear about new requests; requesters hear about decisions.
create or replace function public.notify_budget_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
  v_link text := '/events/' || new.event_id || '/budget';
  v_amount text := public.format_amount(new.amount, new.church_id);
begin
  select name into v_event from public.events where id = new.event_id;

  if tg_op = 'INSERT' then
    insert into public.notifications (church_id, user_id, type, title, body, link, entity_type, entity_id)
    select distinct new.church_id, m.user_id, 'budget_approval', 'Budget approval requested',
           format('%s requests an approved budget of %s.', v_event, v_amount), v_link, 'budget_approvals', new.id
    from public.church_members m
    join public.roles r on r.id = m.role_id
    where m.church_id = new.church_id
      and m.status = 'active'
      and m.user_id is not null
      and m.user_id is distinct from new.requested_by
      and 'budgets.approve' = any (r.permissions);
  elsif new.status <> 'pending' and old.status = 'pending' and new.requested_by is not null
        and new.requested_by is distinct from new.decided_by then
    insert into public.notifications (church_id, user_id, type, title, body, link, entity_type, entity_id)
    values (new.church_id, new.requested_by, 'budget_decision',
            case when new.status = 'approved' then 'Budget approved' else 'Budget rejected' end,
            format('The budget of %s for %s was %s%s', v_amount, v_event, new.status::text,
                   coalesce(': ' || nullif(trim(new.decision_notes), ''), '.')),
            v_link, 'budget_approvals', new.id);
  end if;
  return null;
end;
$$;

create trigger budget_approvals_notify after insert or update on public.budget_approvals
  for each row execute function public.notify_budget_approval();

-- Totals are computed here from the stored items, never taken from the client.
create or replace function public.request_budget_approval(p_event_id uuid, p_notes text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event public.events;
  v_default_contingency numeric;
  v_church_currency text;
  v_count int;
  v_unpriced int;
  v_subtotal numeric;
  v_contingency numeric;
  v_snapshot jsonb;
  v_id uuid;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if not public.has_church_permission(v_event.church_id, 'budgets.manage') then
    raise exception 'You do not have permission to request budget approval' using errcode = '42501';
  end if;
  if v_event.status in ('completed', 'cancelled') then
    raise exception 'Budgets of completed or cancelled events cannot be submitted' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.budget_approvals where event_id = p_event_id and status = 'pending') then
    raise exception 'A budget approval request is already pending for this event' using errcode = 'P0001';
  end if;

  select count(*), count(*) filter (where unit_price is null), coalesce(sum(total), 0)
  into v_count, v_unpriced, v_subtotal
  from public.budget_items where event_id = p_event_id and status <> 'rejected';

  if v_count = 0 then
    raise exception 'Add budget items before requesting approval' using errcode = 'P0001';
  end if;
  if v_unpriced > 0 then
    raise exception '% item(s) have no price yet. Price every item before requesting approval', v_unpriced
      using errcode = 'P0001';
  end if;

  select default_contingency_pct, currency into v_default_contingency, v_church_currency
  from public.churches where id = v_event.church_id;
  v_contingency := coalesce(v_event.contingency_pct, v_default_contingency);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', bi.id, 'name', bi.name, 'category', c.name, 'quantity', bi.quantity, 'unit', bi.unit,
           'unit_price', bi.unit_price, 'total', bi.total, 'price_source', bi.price_source)
         order by ec.sort_order nulls last, bi.sort_order, bi.created_at), '[]'::jsonb)
  into v_snapshot
  from public.budget_items bi
  left join public.budget_categories c on c.id = bi.category_id
  left join public.event_budget_categories ec on ec.event_id = bi.event_id and ec.category_id = bi.category_id
  where bi.event_id = p_event_id and bi.status <> 'rejected';

  insert into public.budget_approvals (
    church_id, event_id, amount, subtotal, contingency_pct, currency, item_count, snapshot, notes, requested_by
  ) values (
    v_event.church_id, p_event_id, round(v_subtotal * (1 + v_contingency / 100), 2), v_subtotal, v_contingency,
    coalesce(v_event.currency, v_church_currency), v_count, v_snapshot, nullif(trim(p_notes), ''), (select auth.uid())
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.decide_budget_approval(p_approval_id uuid, p_status text, p_notes text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_church uuid;
  v_status public.approval_status;
begin
  if p_status not in ('approved', 'rejected') then
    raise exception 'Choose approve or reject' using errcode = '22023';
  end if;
  select church_id, status into v_church, v_status from public.budget_approvals where id = p_approval_id;
  if v_church is null then
    raise exception 'Budget request not found' using errcode = 'P0002';
  end if;
  if not public.has_church_permission(v_church, 'budgets.approve') then
    raise exception 'You do not have permission to approve budgets' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'This budget request has already been decided' using errcode = 'P0001';
  end if;
  if p_status = 'rejected' and nullif(trim(p_notes), '') is null then
    raise exception 'Give a reason when rejecting a budget' using errcode = '22023';
  end if;

  update public.budget_approvals
  set status = p_status::public.approval_status,
      decision_notes = nullif(trim(p_notes), '')
  where id = p_approval_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.apply_template_budget_categories(uuid, uuid)',
    'public.reorder_budget_categories(uuid, uuid[])',
    'public.reorder_event_budget_categories(uuid, uuid[])',
    'public.reorder_budget_items(uuid, uuid[])',
    'public.set_event_budget_settings(uuid, text, numeric)',
    'public.request_budget_approval(uuid, text)',
    'public.decide_budget_approval(uuid, text, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Backfill the budget layout of existing events
-- ---------------------------------------------------------------------------
insert into public.event_budget_categories (church_id, event_id, category_id, sort_order)
select distinct on (bi.event_id, bi.category_id) bi.church_id, bi.event_id, bi.category_id, c.sort_order
from public.budget_items bi
join public.budget_categories c on c.id = bi.category_id
order by bi.event_id, bi.category_id
on conflict (event_id, category_id) do nothing;

select public.apply_template_categories_internal(e.id, e.template_id)
from public.events e where e.template_id is not null;
