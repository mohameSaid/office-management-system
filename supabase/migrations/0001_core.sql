-- =====================================================================
-- Office Management System | Phase 1 core schema
-- Identity, roles & permissions, employees, settings, audit, RLS
-- =====================================================================
create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Roles & permissions
-- ---------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  name_ar text not null,
  name_en text not null,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  module text not null,
  description_ar text,
  description_en text,
  is_locked boolean not null default false
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

-- ---------------------------------------------------------------------
-- Profiles (1:1 with auth.users). Login is by username.
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._-]{3,32}$'),
  full_name_ar text not null,
  full_name_en text,
  role_id uuid not null references public.roles(id),
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar','en')),
  avatar_path text,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create index on public.profiles (role_id);

create table public.user_permission_overrides (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  granted boolean not null,
  primary key (user_id, permission_id)
);

-- ---------------------------------------------------------------------
-- Organization
-- ---------------------------------------------------------------------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Every employee is a system user (profile_id NOT NULL).
-- Salary is intentionally NOT here: see salary_history (permission-gated).
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete restrict,
  employee_code text unique not null,
  national_id text,
  phone text,
  address text,
  birth_date date,
  hire_date date,
  termination_date date,
  job_title text,
  department_id uuid references public.departments(id),
  manager_id uuid references public.employees(id),
  employment_type text not null default 'full_time'
    check (employment_type in ('full_time','part_time','contract','intern')),
  status text not null default 'active' check (status in ('active','on_leave','terminated')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_employees_updated before update on public.employees
  for each row execute function public.set_updated_at();
create index on public.employees (manager_id);
create index on public.employees (department_id);

create table public.salary_history (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  base_salary numeric(14,2) not null check (base_salary >= 0),
  effective_from date not null,
  reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (employee_id, effective_from)
);

-- ---------------------------------------------------------------------
-- Dynamic settings (effective-dated)
-- ---------------------------------------------------------------------
create table public.settings (
  key text primary key,
  group_name text not null,
  value jsonb not null,
  description_ar text,
  description_en text,
  is_sensitive boolean not null default false,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table public.setting_versions (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null references public.settings(key) on delete cascade,
  value jsonb not null,
  effective_from timestamptz not null,
  effective_to timestamptz,
  reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.setting_versions (setting_key, effective_from desc);

-- ---------------------------------------------------------------------
-- Audit log (append-only) and login attempts
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_username text,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_values jsonb,
  new_values jsonb,
  diff jsonb,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);
create index on public.audit_logs (entity_type, entity_id);

create or replace function public.audit_block_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
create trigger trg_audit_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_block_mutation();
revoke update, delete, truncate on public.audit_logs from anon, authenticated, service_role;

create table public.login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  success boolean not null,
  ip text,
  created_at timestamptz not null default now()
);
create index on public.login_attempts (username, created_at desc);

-- ---------------------------------------------------------------------
-- Helper functions used by RLS and the app
-- ---------------------------------------------------------------------
create or replace function public.has_permission(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from profiles where id = auth.uid() and is_active) then false
    else coalesce(
      (select o.granted from user_permission_overrides o
         join permissions p on p.id = o.permission_id
        where o.user_id = auth.uid() and p.key = p_key),
      exists (select 1 from profiles pr
                join role_permissions rp on rp.role_id = pr.role_id
                join permissions p on p.id = rp.permission_id
               where pr.id = auth.uid() and p.key = p_key)
    )
  end;
$$;

create or replace function public.my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select p.key from permissions p where public.has_permission(p.key) order by p.key;
$$;

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from employees where profile_id = auth.uid();
$$;

create or replace function public.is_in_my_team(p_employee_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive team as (
    select id from employees where manager_id = public.my_employee_id()
    union
    select e.id from employees e join team t on e.manager_id = t.id
  )
  select exists (select 1 from team where id = p_employee_id);
$$;

-- Atomically replace a role's permissions (admin role is immutable)
create or replace function public.set_role_permissions(p_role_id uuid, p_permission_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare v_key text;
begin
  if not public.has_permission('roles.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select key into v_key from roles where id = p_role_id;
  if v_key is null then raise exception 'role not found'; end if;
  if v_key = 'admin' then raise exception 'admin role permissions are immutable'; end if;
  delete from role_permissions
   where role_id = p_role_id and permission_id <> all (p_permission_ids);
  insert into role_permissions (role_id, permission_id)
    select p_role_id, unnest(p_permission_ids) on conflict do nothing;
end $$;
revoke all on function public.set_role_permissions(uuid, uuid[]) from public, anon;
grant execute on function public.set_role_permissions(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Generic row-level audit trigger (old/new/diff)
-- ---------------------------------------------------------------------
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb; v_new jsonb; v_diff jsonb; v_id text;
  v_actor uuid := auth.uid(); v_user text;
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;

  v_id := coalesce(
    v_new->>'id', v_old->>'id', v_new->>'key', v_old->>'key',
    coalesce(v_new->>'role_id', v_old->>'role_id', v_new->>'user_id', v_old->>'user_id')
      || ':' || coalesce(v_new->>'permission_id', v_old->>'permission_id'));

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(o.key, jsonb_build_object('old', o.value, 'new', n.value))
      into v_diff
      from jsonb_each(v_old) o join jsonb_each(v_new) n on n.key = o.key
     where o.value is distinct from n.value
       and o.key not in ('updated_at', 'last_login_at');
    if v_diff is null then return new; end if;
  end if;

  if v_actor is not null then
    select username into v_user from profiles where id = v_actor;
  end if;

  insert into audit_logs (actor_id, actor_username, action, entity_type, entity_id, old_values, new_values, diff)
  values (v_actor, v_user, lower(tg_op), tg_table_name, v_id, v_old, v_new, v_diff);

  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','employees','salary_history','roles','role_permissions',
    'user_permission_overrides','settings','setting_versions','departments'
  ] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security (default deny)
-- ---------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_permission_overrides enable row level security;
alter table public.departments enable row level security;
alter table public.employees enable row level security;
alter table public.salary_history enable row level security;
alter table public.settings enable row level security;
alter table public.setting_versions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.login_attempts enable row level security;   -- no policies: service role only

-- roles / permissions: readable by any signed-in user; changes only via set_role_permissions()
create policy roles_select on public.roles for select to authenticated using (true);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.has_permission('users.view')
  or public.has_permission('employees.view_all')
  or (public.has_permission('employees.view_team') and exists (
        select 1 from public.employees e
         where e.profile_id = profiles.id and public.is_in_my_team(e.id)))
);
create policy profiles_update on public.profiles for update to authenticated
  using (public.has_permission('users.update')) with check (public.has_permission('users.update'));
-- inserts are performed server-side with the service role (user creation flow)

create policy overrides_select on public.user_permission_overrides for select to authenticated
  using (user_id = auth.uid() or public.has_permission('roles.manage'));
create policy overrides_write on public.user_permission_overrides for all to authenticated
  using (public.has_permission('roles.manage')) with check (public.has_permission('roles.manage'));

-- departments
create policy departments_select on public.departments for select to authenticated using (true);
create policy departments_write on public.departments for all to authenticated
  using (public.has_permission('employees.update')) with check (public.has_permission('employees.update'));

-- employees
create policy employees_select on public.employees for select to authenticated using (
  profile_id = auth.uid()
  or public.has_permission('employees.view_all')
  or (public.has_permission('employees.view_team') and public.is_in_my_team(id))
);
create policy employees_insert on public.employees for insert to authenticated
  with check (public.has_permission('employees.create'));
create policy employees_update on public.employees for update to authenticated
  using (public.has_permission('employees.update')) with check (public.has_permission('employees.update'));

-- salary history (sensitive)
create policy salary_select on public.salary_history for select to authenticated using (
  public.has_permission('employees.view_salary')
  or employee_id = public.my_employee_id()
);
create policy salary_write on public.salary_history for all to authenticated
  using (public.has_permission('employees.manage_salary'))
  with check (public.has_permission('employees.manage_salary'));

-- settings
create policy settings_select on public.settings for select to authenticated
  using (not is_sensitive or public.has_permission('settings.view'));
create policy settings_write on public.settings for all to authenticated
  using (public.has_permission('settings.update')) with check (public.has_permission('settings.update'));
create policy setting_versions_select on public.setting_versions for select to authenticated
  using (public.has_permission('settings.view'));
create policy setting_versions_write on public.setting_versions for all to authenticated
  using (public.has_permission('settings.update')) with check (public.has_permission('settings.update'));

-- audit logs: read-only for audit.view (inserts happen via triggers / service role)
create policy audit_select on public.audit_logs for select to authenticated
  using (public.has_permission('audit.view'));
