-- Event planning modules: events, templates, requirements, budgets, tasks,
-- suppliers, price catalog, procurement, expenses, attendance, activity,
-- notifications and attachments. Child rows of an event use composite
-- foreign keys (event_id, church_id) so they can never cross tenants.

create type public.event_type as enum (
  'sunday_service', 'conference', 'seminar', 'crusade', 'youth_event', 'choir_event',
  'wedding', 'funeral', 'retreat', 'prayer_meeting', 'overnight_prayer', 'anniversary',
  'mission_trip', 'outreach', 'baptism', 'fundraising', 'custom'
);

create type public.event_status as enum (
  'draft', 'planning', 'awaiting_approval', 'approved', 'in_progress', 'completed', 'cancelled'
);

create type public.priority_level as enum ('low', 'medium', 'high', 'critical');

create type public.task_status as enum ('not_started', 'in_progress', 'waiting', 'completed', 'cancelled');

create type public.approval_status as enum ('pending', 'approved', 'rejected');

create type public.budget_item_status as enum ('draft', 'proposed', 'approved', 'rejected');

create type public.price_source as enum ('user_entered', 'catalog', 'estimate');

create type public.procurement_status as enum (
  'not_purchased', 'requested', 'awaiting_approval', 'approved', 'purchased', 'delivered', 'cancelled'
);

-- ---------------------------------------------------------------------------
-- Templates
-- ---------------------------------------------------------------------------
create table public.event_templates (
  id uuid primary key default gen_random_uuid(),
  church_id uuid references public.churches (id) on delete cascade,
  name text not null,
  event_type public.event_type not null,
  description text,
  config jsonb not null default '{}'::jsonb,
  is_system boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_system = (church_id is null))
);

create index event_templates_church_idx on public.event_templates (church_id);

create trigger event_templates_updated_at before update on public.event_templates
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 200),
  event_type public.event_type not null,
  custom_type_label text,
  description text,
  theme text,
  location text,
  start_date date not null,
  end_date date not null,
  start_time time,
  end_time time,
  duration_days int generated always as (end_date - start_date + 1) stored,
  organizer_id uuid references public.profiles (id) on delete set null,
  department_id uuid,
  expected_attendees int not null default 0 check (expected_attendees >= 0),
  invited_guests int not null default 0 check (invited_guests >= 0),
  children_count int not null default 0 check (children_count >= 0),
  vip_count int not null default 0 check (vip_count >= 0),
  speakers_count int not null default 0 check (speakers_count >= 0),
  priority public.priority_level not null default 'medium',
  status public.event_status not null default 'draft',
  currency char(3) check (currency ~ '^[A-Z]{3}$'),
  contingency_pct numeric(5,2) check (contingency_pct between 0 and 100),
  approved_budget numeric(14,2) check (approved_budget >= 0),
  assumptions jsonb not null default '{}'::jsonb,
  template_id uuid references public.event_templates (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  check (end_date >= start_date),
  check (event_type <> 'custom' or nullif(trim(custom_type_label), '') is not null),
  foreign key (department_id, church_id) references public.departments (id, church_id) on delete set null (department_id)
);

create index events_church_start_idx on public.events (church_id, start_date);
create index events_church_status_idx on public.events (church_id, status);
create index events_department_idx on public.events (department_id);
create index events_organizer_idx on public.events (organizer_id);

create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

create table public.event_requirements (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  key text not null,
  label text not null,
  is_custom boolean not null default false,
  quantity numeric(14,3) check (quantity >= 0),
  unit text,
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, key),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade
);

create index event_requirements_church_idx on public.event_requirements (church_id);

create trigger event_requirements_updated_at before update on public.event_requirements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Suppliers and price catalog
-- ---------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id)
);

create index suppliers_church_idx on public.suppliers (church_id);

create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

create table public.budget_categories (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  key text,
  name text not null,
  description text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id)
);

create unique index budget_categories_church_name_idx on public.budget_categories (church_id, lower(name));

create trigger budget_categories_updated_at before update on public.budget_categories
  for each row execute function public.set_updated_at();

create table public.price_catalog (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  item_name text not null,
  category_id uuid,
  unit text not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  currency char(3) check (currency ~ '^[A-Z]{3}$'),
  supplier_id uuid,
  notes text,
  price_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  foreign key (category_id, church_id) references public.budget_categories (id, church_id) on delete set null (category_id),
  foreign key (supplier_id, church_id) references public.suppliers (id, church_id) on delete set null (supplier_id)
);

create index price_catalog_church_idx on public.price_catalog (church_id, lower(item_name));

create trigger price_catalog_updated_at before update on public.price_catalog
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Budgets
-- ---------------------------------------------------------------------------
create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  category_id uuid,
  name text not null,
  description text,
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  unit text,
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  total numeric(16,2) generated always as (round(quantity * unit_price, 2)) stored,
  supplier_id uuid,
  price_source public.price_source not null default 'user_entered',
  catalog_item_id uuid,
  assumption_note text,
  status public.budget_item_status not null default 'draft',
  notes text,
  sort_order int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade,
  foreign key (category_id, church_id) references public.budget_categories (id, church_id) on delete set null (category_id),
  foreign key (supplier_id, church_id) references public.suppliers (id, church_id) on delete set null (supplier_id),
  foreign key (catalog_item_id, church_id) references public.price_catalog (id, church_id) on delete set null (catalog_item_id)
);

create index budget_items_event_idx on public.budget_items (event_id);
create index budget_items_church_idx on public.budget_items (church_id);
create index budget_items_category_idx on public.budget_items (category_id);

create trigger budget_items_updated_at before update on public.budget_items
  for each row execute function public.set_updated_at();

create table public.budget_approvals (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  amount numeric(14,2) not null check (amount >= 0),
  status public.approval_status not null default 'pending',
  requested_by uuid references public.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade
);

create index budget_approvals_event_idx on public.budget_approvals (event_id);
create index budget_approvals_church_status_idx on public.budget_approvals (church_id, status);

create trigger budget_approvals_updated_at before update on public.budget_approvals
  for each row execute function public.set_updated_at();

-- An approved request becomes the event's approved budget.
create or replace function public.apply_budget_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'pending' and old.status = 'pending' then
    new.decided_by := coalesce(new.decided_by, (select auth.uid()));
    new.decided_at := coalesce(new.decided_at, now());
  end if;
  if new.status = 'approved' and old.status is distinct from 'approved' then
    update public.events set approved_budget = new.amount where id = new.event_id;
  end if;
  return new;
end;
$$;

create trigger budget_approvals_apply before update on public.budget_approvals
  for each row execute function public.apply_budget_approval();

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  event_id uuid,
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  status public.task_status not null default 'not_started',
  priority public.priority_level not null default 'medium',
  start_date date,
  due_date date,
  offset_days int,
  owner_id uuid references public.profiles (id) on delete set null,
  department_id uuid,
  notes text,
  completed_at timestamptz,
  sort_order int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  check (start_date is null or due_date is null or due_date >= start_date),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade,
  foreign key (department_id, church_id) references public.departments (id, church_id) on delete set null (department_id)
);

create index tasks_church_due_idx on public.tasks (church_id, due_date) where status not in ('completed', 'cancelled');
create index tasks_event_idx on public.tasks (event_id);
create index tasks_owner_idx on public.tasks (owner_id);
create index tasks_department_idx on public.tasks (department_id);

create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create or replace function public.set_task_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_completed_at before insert or update of status on public.tasks
  for each row execute function public.set_task_completed_at();

create table public.task_assignments (
  task_id uuid not null,
  church_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id),
  foreign key (task_id, church_id) references public.tasks (id, church_id) on delete cascade
);

create index task_assignments_user_idx on public.task_assignments (user_id);

create table public.task_dependencies (
  task_id uuid not null,
  depends_on_task_id uuid not null,
  church_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (task_id, depends_on_task_id),
  check (task_id <> depends_on_task_id),
  foreign key (task_id, church_id) references public.tasks (id, church_id) on delete cascade,
  foreign key (depends_on_task_id, church_id) references public.tasks (id, church_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Procurement and expenses
-- ---------------------------------------------------------------------------
create table public.procurement_items (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  budget_item_id uuid,
  name text not null,
  unit text,
  quantity_required numeric(14,3) not null default 0 check (quantity_required >= 0),
  quantity_purchased numeric(14,3) not null default 0 check (quantity_purchased >= 0),
  planned_unit_price numeric(14,2) check (planned_unit_price >= 0),
  actual_unit_price numeric(14,2) check (actual_unit_price >= 0),
  supplier_id uuid,
  purchase_date date,
  status public.procurement_status not null default 'not_purchased',
  owner_id uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade,
  foreign key (budget_item_id, church_id) references public.budget_items (id, church_id) on delete set null (budget_item_id),
  foreign key (supplier_id, church_id) references public.suppliers (id, church_id) on delete set null (supplier_id)
);

create index procurement_items_event_idx on public.procurement_items (event_id);
create index procurement_items_church_status_idx on public.procurement_items (church_id, status);

create trigger procurement_items_updated_at before update on public.procurement_items
  for each row execute function public.set_updated_at();

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  event_id uuid,
  category_id uuid,
  budget_item_id uuid,
  procurement_item_id uuid,
  item text not null,
  amount numeric(14,2) not null check (amount > 0),
  currency char(3) check (currency ~ '^[A-Z]{3}$'),
  expense_date date not null default current_date,
  payment_method text not null default 'cash'
    check (payment_method in ('cash', 'mobile_money', 'bank_transfer', 'cheque', 'card', 'other')),
  paid_by text,
  receipt_number text,
  description text,
  approval_status public.approval_status not null default 'pending',
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Financial records must be removed deliberately before their event can be deleted.
  foreign key (event_id, church_id) references public.events (id, church_id) on delete restrict,
  foreign key (category_id, church_id) references public.budget_categories (id, church_id) on delete set null (category_id),
  foreign key (budget_item_id, church_id) references public.budget_items (id, church_id) on delete set null (budget_item_id),
  foreign key (procurement_item_id, church_id) references public.procurement_items (id, church_id) on delete set null (procurement_item_id)
);

create index expenses_church_date_idx on public.expenses (church_id, expense_date);
create index expenses_event_idx on public.expenses (event_id);
create index expenses_church_status_idx on public.expenses (church_id, approval_status);

create trigger expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

create or replace function public.stamp_expense_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.approval_status <> 'pending' and old.approval_status = 'pending' then
    new.approved_by := coalesce(new.approved_by, (select auth.uid()));
    new.approved_at := coalesce(new.approved_at, now());
  end if;
  return new;
end;
$$;

create trigger expenses_stamp_approval before update of approval_status on public.expenses
  for each row execute function public.stamp_expense_approval();

-- ---------------------------------------------------------------------------
-- Attendance, activity, notifications, attachments
-- ---------------------------------------------------------------------------
create table public.event_attendance (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  session_date date not null,
  adults int not null default 0 check (adults >= 0),
  children int not null default 0 check (children >= 0),
  vips int not null default 0 check (vips >= 0),
  guests int not null default 0 check (guests >= 0),
  notes text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, session_date),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade
);

create trigger event_attendance_updated_at before update on public.event_attendance
  for each row execute function public.set_updated_at();

create table public.event_activities (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index event_activities_church_created_idx on public.event_activities (church_id, created_at desc);
create index event_activities_event_idx on public.event_activities (event_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  event_id uuid,
  entity_type text not null,
  entity_id uuid not null,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade
);

create index attachments_entity_idx on public.attachments (entity_type, entity_id);
create index attachments_church_idx on public.attachments (church_id);
