-- Stage 2: events workspace. User-defined event types, requirement
-- calculation metadata, the atomic save_event RPC and the 12 system templates.

-- ---------------------------------------------------------------------------
-- Custom (user-defined) event types, offered in the event wizard
-- ---------------------------------------------------------------------------
create table public.custom_event_types (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 60),
  description text check (char_length(description) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index custom_event_types_church_name_idx on public.custom_event_types (church_id, lower(name));

create trigger custom_event_types_updated_at before update on public.custom_event_types
  for each row execute function public.set_updated_at();

alter table public.custom_event_types enable row level security;
revoke all on public.custom_event_types from anon;

create policy "members can read" on public.custom_event_types
  for select to authenticated using (public.is_church_member(church_id));
create policy "permitted members can insert" on public.custom_event_types
  for insert to authenticated with check (public.has_church_permission(church_id, 'events.manage'));
create policy "permitted members can update" on public.custom_event_types
  for update to authenticated
  using (public.has_church_permission(church_id, 'events.manage'))
  with check (public.has_church_permission(church_id, 'events.manage'));
create policy "permitted members can delete" on public.custom_event_types
  for delete to authenticated using (public.has_church_permission(church_id, 'events.manage'));

-- ---------------------------------------------------------------------------
-- Requirements: record whether a quantity was calculated from the event's
-- assumptions (and how) or entered by hand
-- ---------------------------------------------------------------------------
alter table public.event_requirements
  add column quantity_source text not null default 'manual' check (quantity_source in ('calculated', 'manual')),
  add column calculation text,
  add constraint event_requirements_key_format check (key ~ '^[a-z][a-z0-9_]{0,63}$'),
  add constraint event_requirements_label_length check (char_length(trim(label)) between 1 and 120);

create index events_church_end_idx on public.events (church_id, end_date);

-- ---------------------------------------------------------------------------
-- Templates: names are unique per church (and among system templates)
-- ---------------------------------------------------------------------------
alter table public.event_templates
  add constraint event_templates_name_length check (char_length(trim(name)) between 2 and 120),
  add constraint event_templates_config_object check (jsonb_typeof(config) = 'object');

create unique index event_templates_scope_name_idx
  on public.event_templates (coalesce(church_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

-- ---------------------------------------------------------------------------
-- save_event: creates or updates an event and replaces its requirements in a
-- single transaction. Runs as the caller, so RLS still applies to every row.
-- ---------------------------------------------------------------------------
create or replace function public.save_event(
  p_church_id uuid,
  p_event jsonb,
  p_requirements jsonb default '[]'::jsonb,
  p_event_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_type public.event_type := (p_event ->> 'event_type')::public.event_type;
  v_custom text := nullif(trim(p_event ->> 'custom_type_label'), '');
  v_organizer uuid := nullif(p_event ->> 'organizer_id', '')::uuid;
  v_template uuid := nullif(p_event ->> 'template_id', '')::uuid;
begin
  if not public.has_church_permission(p_church_id, 'events.manage') then
    raise exception 'You do not have permission to manage events' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_requirements, '[]'::jsonb)) <> 'array' then
    raise exception 'Requirements must be a list' using errcode = '22023';
  end if;
  if v_type <> 'custom' then
    v_custom := null;
  end if;
  if v_organizer is not null and not exists (
    select 1 from public.church_members m
    where m.church_id = p_church_id and m.user_id = v_organizer and m.status = 'active'
  ) then
    raise exception 'The organizer must be an active member of this church' using errcode = '22023';
  end if;
  -- RLS hides other churches' templates, so this also rejects cross-tenant ids.
  if v_template is not null and not exists (
    select 1 from public.event_templates t
    where t.id = v_template and (t.church_id is null or t.church_id = p_church_id)
  ) then
    raise exception 'Unknown template' using errcode = '22023';
  end if;

  if p_event_id is null then
    insert into public.events (
      church_id, name, event_type, custom_type_label, description, theme, location,
      start_date, end_date, start_time, end_time, organizer_id, department_id,
      expected_attendees, invited_guests, children_count, vip_count, speakers_count,
      priority, status, contingency_pct, assumptions, template_id, created_by
    ) values (
      p_church_id,
      trim(p_event ->> 'name'),
      v_type,
      v_custom,
      nullif(trim(p_event ->> 'description'), ''),
      nullif(trim(p_event ->> 'theme'), ''),
      nullif(trim(p_event ->> 'location'), ''),
      (p_event ->> 'start_date')::date,
      (p_event ->> 'end_date')::date,
      nullif(p_event ->> 'start_time', '')::time,
      nullif(p_event ->> 'end_time', '')::time,
      v_organizer,
      nullif(p_event ->> 'department_id', '')::uuid,
      coalesce((p_event ->> 'expected_attendees')::int, 0),
      coalesce((p_event ->> 'invited_guests')::int, 0),
      coalesce((p_event ->> 'children_count')::int, 0),
      coalesce((p_event ->> 'vip_count')::int, 0),
      coalesce((p_event ->> 'speakers_count')::int, 0),
      coalesce(nullif(p_event ->> 'priority', '')::public.priority_level, 'medium'),
      coalesce(nullif(p_event ->> 'status', '')::public.event_status, 'draft'),
      nullif(p_event ->> 'contingency_pct', '')::numeric,
      coalesce(p_event -> 'assumptions', '{}'::jsonb),
      v_template,
      (select auth.uid())
    )
    returning id into v_id;
  else
    update public.events set
      name = trim(p_event ->> 'name'),
      event_type = v_type,
      custom_type_label = v_custom,
      description = nullif(trim(p_event ->> 'description'), ''),
      theme = nullif(trim(p_event ->> 'theme'), ''),
      location = nullif(trim(p_event ->> 'location'), ''),
      start_date = (p_event ->> 'start_date')::date,
      end_date = (p_event ->> 'end_date')::date,
      start_time = nullif(p_event ->> 'start_time', '')::time,
      end_time = nullif(p_event ->> 'end_time', '')::time,
      organizer_id = v_organizer,
      department_id = nullif(p_event ->> 'department_id', '')::uuid,
      expected_attendees = coalesce((p_event ->> 'expected_attendees')::int, 0),
      invited_guests = coalesce((p_event ->> 'invited_guests')::int, 0),
      children_count = coalesce((p_event ->> 'children_count')::int, 0),
      vip_count = coalesce((p_event ->> 'vip_count')::int, 0),
      speakers_count = coalesce((p_event ->> 'speakers_count')::int, 0),
      priority = coalesce(nullif(p_event ->> 'priority', '')::public.priority_level, priority),
      contingency_pct = nullif(p_event ->> 'contingency_pct', '')::numeric,
      assumptions = coalesce(p_event -> 'assumptions', '{}'::jsonb)
    where id = p_event_id and church_id = p_church_id
    returning id into v_id;

    if v_id is null then
      raise exception 'Event not found' using errcode = 'P0002';
    end if;
    delete from public.event_requirements where event_id = v_id;
  end if;

  insert into public.event_requirements (
    church_id, event_id, key, label, is_custom, quantity, unit, notes, quantity_source, calculation, sort_order
  )
  select
    p_church_id,
    v_id,
    r ->> 'key',
    trim(r ->> 'label'),
    coalesce((r ->> 'is_custom')::boolean, false),
    nullif(r ->> 'quantity', '')::numeric,
    nullif(trim(r ->> 'unit'), ''),
    nullif(trim(r ->> 'notes'), ''),
    coalesce(nullif(r ->> 'quantity_source', ''), 'manual'),
    nullif(trim(r ->> 'calculation'), ''),
    ord::int
  from jsonb_array_elements(coalesce(p_requirements, '[]'::jsonb)) with ordinality as x(r, ord);

  if v_custom is not null then
    insert into public.custom_event_types (church_id, name, created_by)
    values (p_church_id, v_custom, (select auth.uid()))
    on conflict (church_id, lower(name)) do nothing;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.save_event(uuid, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.save_event(uuid, jsonb, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- System templates (church_id is null; readable by every signed-in user)
-- config: defaults, requirements (catalog keys), customRequirements,
-- assumptions (per-person rates), departments, budgetCategories and tasks
-- (title, offsetDays relative to the start date, department).
-- ---------------------------------------------------------------------------
do $$
declare
  v_major jsonb := '[
    {"title": "Form planning committee", "offsetDays": -60, "department": "Protocol"},
    {"title": "Draft and submit budget for approval", "offsetDays": -45, "department": "Finance"},
    {"title": "Send invitations to guests and partner churches", "offsetDays": -30, "department": "Protocol"},
    {"title": "Book venue and suppliers", "offsetDays": -21, "department": "Logistics"},
    {"title": "Start procurement of approved items", "offsetDays": -14, "department": "Logistics"},
    {"title": "Confirm speakers, suppliers and volunteers", "offsetDays": -7, "department": "Protocol"},
    {"title": "Final purchases", "offsetDays": -3, "department": "Logistics"},
    {"title": "Test venue, sound and equipment", "offsetDays": -1, "department": "Media"},
    {"title": "Event day coordination", "offsetDays": 0, "department": "Protocol"},
    {"title": "Reconcile expenses and write final report", "offsetDays": 1, "department": "Finance"}
  ]';
begin
  insert into public.event_templates (church_id, is_system, name, event_type, description, config)
  values
  (null, true, 'Sunday service', 'sunday_service',
   'A regular Sunday worship service with music, preaching, ushering and announcements.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "09:00", "endTime": "12:00", "priority": "medium"}'::jsonb,
     'requirements', '["sound", "projectors", "chairs", "water", "printing", "cleaning"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 0, "waterBottlesPerPerson": 0, "softDrinksPerPerson": 0, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Worship", "Choir", "Media", "Protocol", "Cleaning"]'::jsonb,
     'budgetCategories', '["equipment_sound", "printing", "water_beverages", "cleaning", "guest_minister"]'::jsonb,
     'tasks', '[
       {"title": "Confirm preacher and order of service", "offsetDays": -7, "department": "Worship"},
       {"title": "Prepare worship set list", "offsetDays": -5, "department": "Choir"},
       {"title": "Prepare slides and announcements", "offsetDays": -3, "department": "Media"},
       {"title": "Print bulletins", "offsetDays": -2, "department": "Media"},
       {"title": "Assign ushers and greeters", "offsetDays": -2, "department": "Protocol"},
       {"title": "Sound check and sanctuary set-up", "offsetDays": -1, "department": "Media"},
       {"title": "Record attendance and offering report", "offsetDays": 1, "department": "Finance"}
     ]'::jsonb)),

  (null, true, 'Youth conference', 'youth_event',
   'A multi-day youth gathering with sessions, worship, meals and guest speakers.',
   jsonb_build_object(
     'defaults', '{"durationDays": 3, "startTime": "09:00", "endTime": "17:00", "priority": "high"}'::jsonb,
     'requirements', '["food", "water", "soft_drinks", "chairs", "tables", "sound", "projectors", "decorations", "security", "medical", "printing", "communication", "internet", "cleaning"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 1, "waterBottlesPerPerson": 2, "softDrinksPerPerson": 1, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Worship", "Media", "Catering", "Hospitality", "Security", "Medical", "Protocol", "Finance"]'::jsonb,
     'budgetCategories', '["food_catering", "water_beverages", "venue", "equipment_sound", "decorations", "media_communication", "printing", "security", "medical", "guest_minister", "staff_volunteers", "contingency"]'::jsonb,
     'tasks', v_major)),

  (null, true, 'Annual conference', 'conference',
   'The church''s main annual conference, often with travelling guests and accommodation.',
   jsonb_build_object(
     'defaults', '{"durationDays": 3, "startTime": "08:30", "endTime": "17:00", "priority": "critical"}'::jsonb,
     'requirements', '["food", "water", "tea", "soft_drinks", "accommodation", "transport", "fuel", "chairs", "tables", "tents", "sound", "projectors", "generators", "decorations", "security", "medical", "printing", "gifts", "communication", "internet", "cleaning"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 2, "waterBottlesPerPerson": 2, "softDrinksPerPerson": 1, "teaServingsPerPerson": 1}'::jsonb,
     'departments', '["Finance", "Catering", "Transport", "Worship", "Choir", "Protocol", "Media", "Security", "Hospitality", "Logistics", "Medical", "Prayer"]'::jsonb,
     'budgetCategories', '["food_catering", "water_beverages", "transport", "accommodation", "venue", "equipment_sound", "decorations", "media_communication", "printing", "security", "medical", "cleaning", "staff_volunteers", "guest_minister", "fuel_logistics", "utilities", "contingency"]'::jsonb,
     'tasks', v_major)),

  (null, true, 'Church anniversary', 'anniversary',
   'A thanksgiving celebration of the church''s founding with guests, a meal and gifts.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "10:00", "endTime": "15:00", "priority": "high"}'::jsonb,
     'requirements', '["food", "water", "soft_drinks", "chairs", "tables", "tents", "sound", "decorations", "printing", "gifts", "security", "cleaning"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 1, "waterBottlesPerPerson": 1, "softDrinksPerPerson": 1, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Protocol", "Catering", "Choir", "Worship", "Media", "Hospitality", "Finance", "Cleaning"]'::jsonb,
     'budgetCategories', '["food_catering", "water_beverages", "venue", "equipment_sound", "decorations", "printing", "guest_minister", "cleaning", "contingency"]'::jsonb,
     'tasks', v_major)),

  (null, true, 'Community outreach', 'outreach',
   'An evangelism or service outreach in the community, usually outdoors.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "09:00", "endTime": "16:00", "priority": "medium"}'::jsonb,
     'requirements', '["transport", "fuel", "water", "food", "sound", "generators", "tents", "chairs", "printing", "medical", "security", "communication"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 1, "waterBottlesPerPerson": 2, "softDrinksPerPerson": 0, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Prayer", "Transport", "Media", "Security", "Medical", "Logistics", "Finance"]'::jsonb,
     'budgetCategories', '["transport", "fuel_logistics", "water_beverages", "food_catering", "equipment_sound", "printing", "medical", "security", "contingency"]'::jsonb,
     'tasks', '[
       {"title": "Get local government permit", "offsetDays": -30, "department": "Protocol"},
       {"title": "Draft and submit budget for approval", "offsetDays": -21, "department": "Finance"},
       {"title": "Recruit and brief volunteers", "offsetDays": -14, "department": "Prayer"},
       {"title": "Print tracts and flyers", "offsetDays": -7, "department": "Media"},
       {"title": "Arrange transport and generator", "offsetDays": -5, "department": "Transport"},
       {"title": "Final purchases", "offsetDays": -2, "department": "Logistics"},
       {"title": "Test sound and generator", "offsetDays": -1, "department": "Media"},
       {"title": "Reconcile expenses and follow-up contacts", "offsetDays": 1, "department": "Finance"}
     ]'::jsonb)),

  (null, true, 'Choir event', 'choir_event',
   'A choir concert, launch or competition.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "14:00", "endTime": "18:00", "priority": "medium"}'::jsonb,
     'requirements', '["sound", "projectors", "chairs", "decorations", "printing", "water", "soft_drinks"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 0, "waterBottlesPerPerson": 1, "softDrinksPerPerson": 1, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Choir", "Media", "Protocol", "Hospitality"]'::jsonb,
     'budgetCategories', '["equipment_sound", "decorations", "printing", "water_beverages", "media_communication", "contingency"]'::jsonb,
     'tasks', '[
       {"title": "Agree programme and song list", "offsetDays": -30, "department": "Choir"},
       {"title": "Draft and submit budget for approval", "offsetDays": -21, "department": "Finance"},
       {"title": "Publicise the event", "offsetDays": -14, "department": "Media"},
       {"title": "Print programmes", "offsetDays": -5, "department": "Media"},
       {"title": "Full rehearsal with sound", "offsetDays": -1, "department": "Choir"},
       {"title": "Reconcile expenses", "offsetDays": 1, "department": "Finance"}
     ]'::jsonb)),

  (null, true, 'Overnight prayer', 'overnight_prayer',
   'An all-night prayer meeting (kesha) running from evening until early morning.',
   jsonb_build_object(
     'defaults', '{"durationDays": 2, "startTime": "21:00", "endTime": "05:00", "priority": "medium"}'::jsonb,
     'requirements', '["tea", "water", "chairs", "sound", "electricity", "generators", "security", "cleaning"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 0, "waterBottlesPerPerson": 1, "softDrinksPerPerson": 0, "teaServingsPerPerson": 2}'::jsonb,
     'departments', '["Prayer", "Worship", "Security", "Hospitality", "Media"]'::jsonb,
     'budgetCategories', '["water_beverages", "equipment_sound", "security", "utilities", "cleaning"]'::jsonb,
     'tasks', '[
       {"title": "Confirm prayer leaders and schedule", "offsetDays": -7, "department": "Prayer"},
       {"title": "Arrange tea and snacks", "offsetDays": -3, "department": "Hospitality"},
       {"title": "Arrange night security", "offsetDays": -3, "department": "Security"},
       {"title": "Test sound, lighting and backup power", "offsetDays": -1, "department": "Media"},
       {"title": "Reconcile expenses", "offsetDays": 1, "department": "Finance"}
     ]'::jsonb)),

  (null, true, 'Retreat', 'retreat',
   'A residential retreat away from the church with transport, rooms and meals.',
   jsonb_build_object(
     'defaults', '{"durationDays": 3, "startTime": null, "endTime": null, "priority": "medium"}'::jsonb,
     'requirements', '["transport", "fuel", "accommodation", "food", "water", "tea", "medical", "printing"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 3, "waterBottlesPerPerson": 2, "softDrinksPerPerson": 0, "teaServingsPerPerson": 2}'::jsonb,
     'departments', '["Logistics", "Transport", "Catering", "Prayer", "Finance", "Medical"]'::jsonb,
     'budgetCategories', '["transport", "fuel_logistics", "accommodation", "food_catering", "water_beverages", "medical", "printing", "contingency"]'::jsonb,
     'tasks', v_major)),

  (null, true, 'Wedding', 'wedding',
   'A church wedding ceremony and reception.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "10:00", "endTime": "18:00", "priority": "high"}'::jsonb,
     'requirements', '["decorations", "sound", "chairs", "tables", "tents", "food", "water", "soft_drinks", "printing", "transport", "security", "cleaning"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 1, "waterBottlesPerPerson": 1, "softDrinksPerPerson": 2, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Protocol", "Choir", "Worship", "Catering", "Hospitality", "Media", "Security"]'::jsonb,
     'budgetCategories', '["venue", "decorations", "equipment_sound", "food_catering", "water_beverages", "printing", "transport", "security", "contingency"]'::jsonb,
     'tasks', '[
       {"title": "Pre-marriage counselling complete", "offsetDays": -60, "department": "Prayer"},
       {"title": "Publish banns / announcements", "offsetDays": -30, "department": "Protocol"},
       {"title": "Book caterer, decor and sound", "offsetDays": -21, "department": "Logistics"},
       {"title": "Confirm guest list and seating", "offsetDays": -7, "department": "Protocol"},
       {"title": "Ceremony rehearsal", "offsetDays": -1, "department": "Worship"},
       {"title": "Reconcile expenses", "offsetDays": 1, "department": "Finance"}
     ]'::jsonb)),

  (null, true, 'Funeral', 'funeral',
   'A funeral or memorial service, usually organised at short notice.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "10:00", "endTime": "15:00", "priority": "high"}'::jsonb,
     'requirements', '["tents", "chairs", "sound", "generators", "transport", "food", "water", "printing", "security"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 1, "waterBottlesPerPerson": 1, "softDrinksPerPerson": 0, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Protocol", "Choir", "Catering", "Transport", "Security", "Hospitality"]'::jsonb,
     'budgetCategories', '["venue", "equipment_sound", "transport", "food_catering", "water_beverages", "printing", "security", "contingency"]'::jsonb,
     'tasks', '[
       {"title": "Meet the family and agree the programme", "offsetDays": -5, "department": "Protocol"},
       {"title": "Print the order of service", "offsetDays": -2, "department": "Media"},
       {"title": "Arrange tents, chairs and transport", "offsetDays": -2, "department": "Logistics"},
       {"title": "Set up venue and test sound", "offsetDays": -1, "department": "Media"},
       {"title": "Reconcile expenses with the family", "offsetDays": 1, "department": "Finance"}
     ]'::jsonb)),

  (null, true, 'Baptism', 'baptism',
   'A baptism service, often at a river, beach or baptismal pool.',
   jsonb_build_object(
     'defaults', '{"durationDays": 1, "startTime": "09:00", "endTime": "13:00", "priority": "medium"}'::jsonb,
     'requirements', '["transport", "water", "sound", "medical", "printing", "security"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 0, "waterBottlesPerPerson": 1, "softDrinksPerPerson": 0, "teaServingsPerPerson": 0}'::jsonb,
     'departments', '["Prayer", "Worship", "Transport", "Medical", "Protocol"]'::jsonb,
     'budgetCategories', '["transport", "water_beverages", "equipment_sound", "medical", "printing"]'::jsonb,
     'tasks', '[
       {"title": "Run baptism classes for candidates", "offsetDays": -21, "department": "Prayer"},
       {"title": "Confirm baptism site", "offsetDays": -14, "department": "Protocol"},
       {"title": "Print baptism certificates", "offsetDays": -5, "department": "Media"},
       {"title": "Arrange transport and first aid", "offsetDays": -3, "department": "Transport"},
       {"title": "Record baptisms in the church register", "offsetDays": 1, "department": "Protocol"}
     ]'::jsonb)),

  (null, true, 'Mission trip', 'mission_trip',
   'A multi-day mission trip with travel, accommodation and ministry activities.',
   jsonb_build_object(
     'defaults', '{"durationDays": 5, "startTime": null, "endTime": null, "priority": "high"}'::jsonb,
     'requirements', '["transport", "fuel", "accommodation", "food", "water", "medical", "communication", "printing"]'::jsonb,
     'assumptions', '{"mealsPerPerson": 3, "waterBottlesPerPerson": 3, "softDrinksPerPerson": 0, "teaServingsPerPerson": 1}'::jsonb,
     'departments', '["Prayer", "Transport", "Logistics", "Finance", "Medical"]'::jsonb,
     'budgetCategories', '["transport", "fuel_logistics", "accommodation", "food_catering", "water_beverages", "medical", "media_communication", "printing", "contingency"]'::jsonb,
     'tasks', v_major));
end;
$$;

-- ---------------------------------------------------------------------------
-- Activity log for event edits, deletions and saved templates (status and
-- budget changes are already logged by log_activity)
-- ---------------------------------------------------------------------------
create or replace function public.log_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_summary text;
begin
  if tg_table_name = 'event_templates' then
    if new.church_id is null then
      return null;
    end if;
    insert into public.event_activities (church_id, actor_id, action, entity_type, entity_id, summary)
    values (new.church_id, (select auth.uid()), 'template.created', 'event_templates', new.id,
            format('saved template "%s"', new.name));
    return null;
  end if;

  if tg_op = 'DELETE' then
    insert into public.event_activities (church_id, actor_id, action, entity_type, entity_id, summary)
    select old.church_id, (select auth.uid()), 'event.deleted', 'events', old.id, format('deleted event "%s"', old.name)
    where exists (select 1 from public.churches c where c.id = old.church_id);
    return null;
  end if;

  if new.status is distinct from old.status or new.approved_budget is distinct from old.approved_budget then
    return null;
  end if;
  if (new.start_date, new.end_date, new.start_time, new.end_time)
     is distinct from (old.start_date, old.end_date, old.start_time, old.end_time) then
    v_action := 'event.rescheduled';
    v_summary := format('rescheduled "%s" to %s', new.name,
      case when new.start_date = new.end_date then to_char(new.start_date, 'FMDD Mon YYYY')
           else to_char(new.start_date, 'FMDD Mon') || ' – ' || to_char(new.end_date, 'FMDD Mon YYYY') end);
  elsif (new.name, new.event_type, new.custom_type_label, new.description, new.theme, new.location,
         new.organizer_id, new.department_id, new.expected_attendees, new.invited_guests, new.children_count,
         new.vip_count, new.speakers_count, new.priority, new.contingency_pct, new.assumptions)
     is distinct from
        (old.name, old.event_type, old.custom_type_label, old.description, old.theme, old.location,
         old.organizer_id, old.department_id, old.expected_attendees, old.invited_guests, old.children_count,
         old.vip_count, old.speakers_count, old.priority, old.contingency_pct, old.assumptions) then
    v_action := 'event.updated';
    v_summary := format('updated event "%s"', new.name);
  end if;

  if v_action is not null then
    insert into public.event_activities (church_id, event_id, actor_id, action, entity_type, entity_id, summary)
    values (new.church_id, new.id, (select auth.uid()), v_action, 'events', new.id, v_summary);
  end if;
  return null;
end;
$$;

create trigger events_log_change after update or delete on public.events
  for each row execute function public.log_event_change();
create trigger event_templates_log_change after insert on public.event_templates
  for each row execute function public.log_event_change();
