-- Core multi-church tenancy: churches, profiles, roles, memberships, departments.

create extension if not exists citext with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Churches
-- ---------------------------------------------------------------------------
create table public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 160),
  logo_url text,
  location text,
  address text,
  contact_email text,
  contact_phone text,
  currency char(3) not null default 'TZS' check (currency ~ '^[A-Z]{3}$'),
  default_contingency_pct numeric(5,2) not null default 10 check (default_contingency_pct between 0 and 100),
  default_reserve_pct numeric(5,2) not null default 5 check (default_reserve_pct between 0 and 100),
  timezone text not null default 'Africa/Dar_es_Salaam',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger churches_updated_at before update on public.churches
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext not null,
  full_name text not null default '',
  phone text,
  avatar_url text,
  active_church_id uuid references public.churches (id) on delete set null,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_active_church_idx on public.profiles (active_church_id);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Roles (per church, configurable permissions)
-- ---------------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  name text not null,
  description text,
  permissions text[] not null default '{}',
  is_system boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, key),
  unique (id, church_id)
);

create trigger roles_updated_at before update on public.roles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Departments
-- ---------------------------------------------------------------------------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text,
  leader_id uuid references public.profiles (id) on delete set null,
  color text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id)
);

create unique index departments_church_name_idx on public.departments (church_id, lower(name));
create index departments_leader_idx on public.departments (leader_id);

create trigger departments_updated_at before update on public.departments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Church members (also holds pending email invitations)
-- ---------------------------------------------------------------------------
create type public.member_status as enum ('invited', 'active', 'disabled');

create table public.church_members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  invited_email extensions.citext,
  role_id uuid not null,
  status public.member_status not null default 'active',
  title text,
  invited_by uuid references public.profiles (id) on delete set null,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (role_id, church_id) references public.roles (id, church_id),
  check (user_id is not null or (status = 'invited' and invited_email is not null))
);

create unique index church_members_church_user_idx on public.church_members (church_id, user_id) where user_id is not null;
create unique index church_members_pending_invite_idx on public.church_members (church_id, invited_email) where status = 'invited';
create index church_members_user_idx on public.church_members (user_id);
create index church_members_role_idx on public.church_members (role_id);

create trigger church_members_updated_at before update on public.church_members
  for each row execute function public.set_updated_at();

create table public.department_members (
  department_id uuid not null,
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (department_id, user_id),
  foreign key (department_id, church_id) references public.departments (id, church_id) on delete cascade
);

create index department_members_user_idx on public.department_members (user_id);

-- ---------------------------------------------------------------------------
-- Authorization helpers used by RLS policies
-- ---------------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_super_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

create or replace function public.is_church_member(p_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.church_members m
    where m.church_id = p_church_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  ) or public.is_super_admin();
$$;

create or replace function public.has_church_permission(p_church_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.church_members m
    join public.roles r on r.id = m.role_id
    where m.church_id = p_church_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and p_permission = any (r.permissions)
  ) or public.is_super_admin();
$$;

create or replace function public.shares_church_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.church_members mine
    join public.church_members theirs on theirs.church_id = mine.church_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = p_user_id
  );
$$;

-- Every church must keep at least one active Church Admin.
create or replace function public.ensure_church_has_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church_id uuid := coalesce(old.church_id, new.church_id);
begin
  if not exists (select 1 from public.churches where id = v_church_id) then
    return null;
  end if;
  if not exists (
    select 1
    from public.church_members m
    join public.roles r on r.id = m.role_id
    where m.church_id = v_church_id
      and m.status = 'active'
      and r.key = 'church_admin'
  ) then
    raise exception 'A church must keep at least one active Church Admin'
      using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create constraint trigger church_members_keep_admin
  after update or delete on public.church_members
  deferrable initially deferred
  for each row execute function public.ensure_church_has_admin();
