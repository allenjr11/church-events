-- Row level security for every table, plus the RPCs that create churches and
-- manage memberships (the only way to insert churches / first admins).

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere and drop anonymous access
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'churches', 'profiles', 'roles', 'departments', 'church_members', 'department_members',
    'event_templates', 'events', 'event_requirements', 'suppliers', 'budget_categories',
    'price_catalog', 'budget_items', 'budget_approvals', 'tasks', 'task_assignments',
    'task_dependencies', 'procurement_items', 'expenses', 'event_attendance',
    'event_activities', 'notifications', 'attachments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Standard tenant policies: members read, a named permission writes
-- ---------------------------------------------------------------------------
do $$
declare
  spec text[];
begin
  foreach spec slice 1 in array array[
    array['departments', 'departments.manage'],
    array['department_members', 'departments.manage'],
    array['events', 'events.manage'],
    array['event_requirements', 'events.manage'],
    array['event_attendance', 'events.manage'],
    array['suppliers', 'catalog.manage'],
    array['price_catalog', 'catalog.manage'],
    array['budget_categories', 'budgets.manage'],
    array['budget_items', 'budgets.manage'],
    array['tasks', 'tasks.manage'],
    array['task_assignments', 'tasks.manage'],
    array['task_dependencies', 'tasks.manage'],
    array['procurement_items', 'procurement.manage']
  ] loop
    execute format(
      'create policy "members can read" on public.%I for select to authenticated using (public.is_church_member(church_id))',
      spec[1]);
    execute format(
      'create policy "permitted members can insert" on public.%I for insert to authenticated with check (public.has_church_permission(church_id, %L))',
      spec[1], spec[2]);
    execute format(
      'create policy "permitted members can update" on public.%I for update to authenticated using (public.has_church_permission(church_id, %L)) with check (public.has_church_permission(church_id, %L))',
      spec[1], spec[2], spec[2]);
    execute format(
      'create policy "permitted members can delete" on public.%I for delete to authenticated using (public.has_church_permission(church_id, %L))',
      spec[1], spec[2]);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Churches
-- ---------------------------------------------------------------------------
create policy "members can read their churches" on public.churches
  for select to authenticated using (public.is_church_member(id));

create policy "church managers can update" on public.churches
  for update to authenticated
  using (public.has_church_permission(id, 'church.manage'))
  with check (public.has_church_permission(id, 'church.manage'));

create policy "super admins can delete churches" on public.churches
  for delete to authenticated using (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create policy "users read own and fellow members' profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_church_with(id) or public.is_super_admin());

create policy "users update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (active_church_id is null or public.is_church_member(active_church_id))
  );

revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, avatar_url, active_church_id) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Roles and memberships
-- ---------------------------------------------------------------------------
create policy "members can read roles" on public.roles
  for select to authenticated using (public.is_church_member(church_id));

create policy "church managers can manage roles" on public.roles
  for all to authenticated
  using (public.has_church_permission(church_id, 'church.manage'))
  with check (public.has_church_permission(church_id, 'church.manage'));

create policy "members can read memberships" on public.church_members
  for select to authenticated using (public.is_church_member(church_id));

create policy "member managers can insert memberships" on public.church_members
  for insert to authenticated with check (public.has_church_permission(church_id, 'members.manage'));

create policy "member managers can update memberships" on public.church_members
  for update to authenticated
  using (public.has_church_permission(church_id, 'members.manage'))
  with check (public.has_church_permission(church_id, 'members.manage'));

create policy "member managers can remove memberships" on public.church_members
  for delete to authenticated using (public.has_church_permission(church_id, 'members.manage'));

-- ---------------------------------------------------------------------------
-- Templates: system templates are readable by everyone signed in
-- ---------------------------------------------------------------------------
create policy "read system and own church templates" on public.event_templates
  for select to authenticated
  using (church_id is null or public.is_church_member(church_id));

create policy "event managers can manage church templates" on public.event_templates
  for all to authenticated
  using (church_id is not null and public.has_church_permission(church_id, 'events.manage'))
  with check (church_id is not null and public.has_church_permission(church_id, 'events.manage'));

-- ---------------------------------------------------------------------------
-- Budget approvals: managers request, approvers decide
-- ---------------------------------------------------------------------------
create policy "members can read approvals" on public.budget_approvals
  for select to authenticated using (public.is_church_member(church_id));

create policy "budget managers can request approval" on public.budget_approvals
  for insert to authenticated
  with check (
    public.has_church_permission(church_id, 'budgets.manage')
    and status = 'pending'
    and requested_by = (select auth.uid())
  );

create policy "approvers can decide" on public.budget_approvals
  for update to authenticated
  using (public.has_church_permission(church_id, 'budgets.approve'))
  with check (public.has_church_permission(church_id, 'budgets.approve'));

create policy "approvers can delete approvals" on public.budget_approvals
  for delete to authenticated using (public.has_church_permission(church_id, 'budgets.approve'));

-- ---------------------------------------------------------------------------
-- Expenses: recorders submit pending expenses, approvers decide
-- ---------------------------------------------------------------------------
create policy "members can read expenses" on public.expenses
  for select to authenticated using (public.is_church_member(church_id));

create policy "recorders can submit expenses" on public.expenses
  for insert to authenticated
  with check (
    recorded_by = (select auth.uid())
    and (
      (public.has_church_permission(church_id, 'expenses.record') and approval_status = 'pending')
      or public.has_church_permission(church_id, 'expenses.approve')
    )
  );

create policy "approvers or the recorder of a pending expense can update" on public.expenses
  for update to authenticated
  using (
    public.has_church_permission(church_id, 'expenses.approve')
    or (recorded_by = (select auth.uid()) and approval_status = 'pending'
        and public.has_church_permission(church_id, 'expenses.record'))
  )
  with check (
    public.has_church_permission(church_id, 'expenses.approve')
    or (recorded_by = (select auth.uid()) and approval_status = 'pending'
        and public.has_church_permission(church_id, 'expenses.record'))
  );

create policy "approvers can delete expenses" on public.expenses
  for delete to authenticated using (public.has_church_permission(church_id, 'expenses.approve'));

-- ---------------------------------------------------------------------------
-- Activity log: read-only for members, written by triggers
-- ---------------------------------------------------------------------------
create policy "members can read activity" on public.event_activities
  for select to authenticated using (public.is_church_member(church_id));

revoke insert, update, delete on public.event_activities from authenticated;

-- ---------------------------------------------------------------------------
-- Notifications: each user sees and marks their own
-- ---------------------------------------------------------------------------
create policy "users read own notifications" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()) and public.is_church_member(church_id));

create policy "users mark own notifications" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "users delete own notifications" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

revoke insert, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Attachments
-- ---------------------------------------------------------------------------
create policy "members can read attachments" on public.attachments
  for select to authenticated using (public.is_church_member(church_id));

create policy "members can upload attachments" on public.attachments
  for insert to authenticated
  with check (public.is_church_member(church_id) and uploaded_by = (select auth.uid()));

create policy "uploader or church manager can delete attachments" on public.attachments
  for delete to authenticated
  using (uploaded_by = (select auth.uid()) or public.has_church_permission(church_id, 'church.manage'));

-- ---------------------------------------------------------------------------
-- Church RPCs
-- ---------------------------------------------------------------------------

-- Seeds a church with system roles, departments and budget categories, then
-- makes the caller its Church Admin and active church.
create or replace function public.create_church(
  p_name text,
  p_location text default null,
  p_currency text default 'TZS',
  p_contact_email text default null,
  p_contact_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_church_id uuid;
  v_admin_role_id uuid;
begin
  if v_user_id is null then
    raise exception 'You must be signed in to create a church' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Church name must be at least 2 characters' using errcode = '22023';
  end if;

  insert into public.churches (name, location, currency, contact_email, contact_phone, created_by)
  values (
    trim(p_name),
    nullif(trim(p_location), ''),
    upper(coalesce(nullif(trim(p_currency), ''), 'TZS')),
    nullif(trim(p_contact_email), ''),
    nullif(trim(p_contact_phone), ''),
    v_user_id
  )
  returning id into v_church_id;

  insert into public.roles (church_id, key, name, description, permissions, is_system, sort_order)
  values
    (v_church_id, 'church_admin', 'Church Admin', 'Full control of the church workspace, members and settings.',
      array['church.manage', 'members.manage', 'events.manage', 'budgets.manage', 'budgets.approve',
            'expenses.record', 'expenses.approve', 'procurement.manage', 'tasks.manage',
            'departments.manage', 'catalog.manage', 'reports.view'], true, 1),
    (v_church_id, 'pastor', 'Pastor / Leadership', 'Oversees events and approves budgets and spending.',
      array['events.manage', 'budgets.approve', 'expenses.approve', 'tasks.manage',
            'departments.manage', 'reports.view'], true, 2),
    (v_church_id, 'event_organizer', 'Event Organizer', 'Plans events, budgets, tasks and procurement.',
      array['events.manage', 'budgets.manage', 'tasks.manage', 'procurement.manage', 'reports.view'], true, 3),
    (v_church_id, 'finance_officer', 'Finance Officer', 'Manages budgets, prices, procurement and expenses.',
      array['budgets.manage', 'budgets.approve', 'expenses.record', 'expenses.approve',
            'procurement.manage', 'catalog.manage', 'reports.view'], true, 4),
    (v_church_id, 'department_leader', 'Department Leader', 'Runs department tasks and records department expenses.',
      array['tasks.manage', 'expenses.record', 'reports.view'], true, 5),
    (v_church_id, 'viewer', 'Viewer', 'Read-only access to events and reports.',
      array['reports.view'], true, 6);

  select id into v_admin_role_id from public.roles where church_id = v_church_id and key = 'church_admin';

  insert into public.church_members (church_id, user_id, role_id, status, joined_at)
  values (v_church_id, v_user_id, v_admin_role_id, 'active', now());

  insert into public.departments (church_id, name)
  select v_church_id, d
  from unnest(array['Finance', 'Catering', 'Transport', 'Worship', 'Choir', 'Protocol', 'Media',
                    'Security', 'Hospitality', 'Logistics', 'Cleaning', 'Medical', 'Prayer']) as d;

  insert into public.budget_categories (church_id, key, name, sort_order)
  select v_church_id, c.key, c.name, c.ord
  from (values
    ('food_catering', 'Food & Catering', 1), ('water_beverages', 'Water & Beverages', 2),
    ('transport', 'Transport', 3), ('accommodation', 'Accommodation', 4), ('venue', 'Venue', 5),
    ('equipment_sound', 'Equipment & Sound', 6), ('decorations', 'Decorations', 7),
    ('media_communication', 'Media & Communication', 8), ('printing', 'Printing', 9),
    ('security', 'Security', 10), ('medical', 'Medical', 11), ('cleaning', 'Cleaning', 12),
    ('staff_volunteers', 'Staff & Volunteers', 13), ('guest_minister', 'Guest & Minister', 14),
    ('fuel_logistics', 'Fuel & Logistics', 15), ('utilities', 'Utilities', 16),
    ('miscellaneous', 'Miscellaneous', 17), ('contingency', 'Contingency', 18)
  ) as c(key, name, ord);

  update public.profiles set active_church_id = v_church_id where id = v_user_id;

  return v_church_id;
end;
$$;

-- Accepts every pending invitation addressed to the caller's confirmed email.
create or replace function public.claim_invitations()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email text;
  v_count int;
begin
  if v_user_id is null then
    return 0;
  end if;

  select email into v_email from auth.users where id = v_user_id and email_confirmed_at is not null;
  if v_email is null then
    return 0;
  end if;

  update public.church_members m
  set user_id = v_user_id, status = 'active', joined_at = now(), invited_email = null
  where m.status = 'invited'
    and m.user_id is null
    and m.invited_email = v_email::extensions.citext
    and not exists (
      select 1 from public.church_members existing
      where existing.church_id = m.church_id and existing.user_id = v_user_id
    );
  get diagnostics v_count = row_count;

  update public.profiles p
  set active_church_id = (
    select m.church_id from public.church_members m
    where m.user_id = v_user_id and m.status = 'active'
    order by m.joined_at nulls last
    limit 1
  )
  where p.id = v_user_id and p.active_church_id is null;

  return v_count;
end;
$$;

-- Invites by email. If the person already has an account they are added
-- immediately; otherwise the invitation waits until they sign up.
create or replace function public.invite_member(p_church_id uuid, p_email text, p_role_key text)
returns public.church_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_id uuid;
  v_user_id uuid;
  v_row public.church_members;
  v_email extensions.citext := lower(trim(p_email));
begin
  if not public.has_church_permission(p_church_id, 'members.manage') then
    raise exception 'You do not have permission to invite members' using errcode = '42501';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;

  select id into v_role_id from public.roles where church_id = p_church_id and key = p_role_key;
  if v_role_id is null then
    raise exception 'Unknown role' using errcode = '22023';
  end if;

  select id into v_user_id from public.profiles where email = v_email;

  if v_user_id is not null then
    if exists (select 1 from public.church_members where church_id = p_church_id and user_id = v_user_id) then
      raise exception 'This person is already a member of the church' using errcode = '23505';
    end if;
    insert into public.church_members (church_id, user_id, role_id, status, invited_by, joined_at)
    values (p_church_id, v_user_id, v_role_id, 'active', (select auth.uid()), now())
    returning * into v_row;
  else
    if exists (
      select 1 from public.church_members
      where church_id = p_church_id and invited_email = v_email and status = 'invited'
    ) then
      raise exception 'An invitation is already pending for this email' using errcode = '23505';
    end if;
    insert into public.church_members (church_id, invited_email, role_id, status, invited_by)
    values (p_church_id, v_email, v_role_id, 'invited', (select auth.uid()))
    returning * into v_row;
  end if;

  return v_row;
end;
$$;

revoke execute on function public.create_church(text, text, text, text, text) from public, anon;
revoke execute on function public.claim_invitations() from public, anon;
revoke execute on function public.invite_member(uuid, text, text) from public, anon;
grant execute on function public.create_church(text, text, text, text, text) to authenticated;
grant execute on function public.claim_invitations() to authenticated;
grant execute on function public.invite_member(uuid, text, text) to authenticated;
