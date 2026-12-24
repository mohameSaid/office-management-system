-- =====================================================================
-- Office Management System | Full Schema
-- Core, identity, roles & permissions, employees, settings, audit,
-- employee documents, approvals, attendance, leaves, permission requests,
-- clients, work proof, expenses, payroll, notifications, RLS, seeds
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
-- Employee documents
-- ---------------------------------------------------------------------
create table public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  name text not null,
  file_path text not null,
  file_size bigint,
  mime_type text,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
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
-- Approval engine: workflows, requests, actions, delegations
-- ---------------------------------------------------------------------
create table public.approval_workflows (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null unique,
  name_ar text not null,
  name_en text not null,
  steps jsonb not null default '[]',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_approval_workflows_updated before update on public.approval_workflows
  for each row execute function public.set_updated_at();

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.approval_workflows(id),
  entity_type text not null,
  entity_id uuid not null,
  requester_id uuid not null references public.employees(id),
  current_step int not null default 1,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_approval_requests_updated before update on public.approval_requests
  for each row execute function public.set_updated_at();
create index on public.approval_requests (entity_type, entity_id);
create index on public.approval_requests (requester_id);
create index on public.approval_requests (status) where status = 'pending';

create table public.approval_actions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.approval_requests(id) on delete cascade,
  step int not null,
  actor_id uuid not null references public.employees(id),
  action text not null check (action in ('approve', 'reject', 'return', 'delegate')),
  comment text,
  delegated_to uuid references public.employees(id),
  created_at timestamptz not null default now()
);
create index on public.approval_actions (request_id);

create table public.approval_delegations (
  id uuid primary key default gen_random_uuid(),
  delegator_id uuid not null references public.employees(id),
  delegate_id uuid not null references public.employees(id),
  entity_type text,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Attendance records
-- ---------------------------------------------------------------------
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  date date not null,
  check_in timestamptz,
  check_out timestamptz,
  status text not null default 'present'
    check (status in ('present', 'absent', 'late', 'half_day', 'remote', 'holiday', 'weekend')),
  late_minutes int not null default 0,
  early_leave_minutes int not null default 0,
  overtime_minutes int not null default 0,
  notes text,
  source text not null default 'manual'
    check (source in ('manual', 'self', 'system', 'import')),
  photo_path text,
  gps_lat numeric(10,7),
  gps_lng numeric(10,7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, date)
);
create trigger trg_attendance_updated before update on public.attendance_records
  for each row execute function public.set_updated_at();
create index on public.attendance_records (employee_id, date desc);
create index on public.attendance_records (date);

-- ---------------------------------------------------------------------
-- Leave types, balances, leave requests, permission requests
-- ---------------------------------------------------------------------
create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text not null,
  annual_balance numeric(5,1) not null default 0,
  requires_approval boolean not null default true,
  is_paid boolean not null default true,
  max_consecutive_days int,
  is_active boolean not null default true,
  color text not null default '#3b82f6',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_leave_types_updated before update on public.leave_types
  for each row execute function public.set_updated_at();

create table public.leave_balances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  leave_type_id uuid not null references public.leave_types(id) on delete cascade,
  year int not null,
  total numeric(5,1) not null default 0,
  used numeric(5,1) not null default 0,
  adjustment numeric(5,1) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, leave_type_id, year)
);
create trigger trg_leave_balances_updated before update on public.leave_balances
  for each row execute function public.set_updated_at();

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  leave_type_id uuid not null references public.leave_types(id),
  start_date date not null,
  end_date date not null,
  days numeric(5,1) not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reason text,
  attachment_path text,
  approved_by uuid references public.employees(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_leave_requests_updated before update on public.leave_requests
  for each row execute function public.set_updated_at();
create index on public.leave_requests (employee_id, status);
create index on public.leave_requests (start_date, end_date);

create table public.permission_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  duration_minutes int not null,
  reason text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  approved_by uuid references public.employees(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_permission_requests_updated before update on public.permission_requests
  for each row execute function public.set_updated_at();
create index on public.permission_requests (employee_id, date);

-- ---------------------------------------------------------------------
-- Clients, assignments, work proof entries
-- ---------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text,
  contact_person text,
  phone text,
  email text,
  address text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_clients_updated before update on public.clients
  for each row execute function public.set_updated_at();

create table public.client_assignments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  role text not null default 'member' check (role in ('lead', 'member', 'support')),
  start_date date not null default current_date,
  end_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, employee_id, start_date)
);
create trigger trg_client_assignments_updated before update on public.client_assignments
  for each row execute function public.set_updated_at();
create index on public.client_assignments (employee_id);
create index on public.client_assignments (client_id);

create table public.work_proof_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  date date not null,
  client_id uuid references public.clients(id),
  hours numeric(4,1) not null check (hours > 0 and hours <= 24),
  description text not null,
  attachment_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_work_proof_updated before update on public.work_proof_entries
  for each row execute function public.set_updated_at();
create index on public.work_proof_entries (employee_id, date desc);
create index on public.work_proof_entries (client_id);

-- ---------------------------------------------------------------------
-- Expense types and expenses
-- ---------------------------------------------------------------------
create table public.expense_types (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text not null,
  requires_receipt boolean not null default true,
  max_amount numeric(14,2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_expense_types_updated before update on public.expense_types
  for each row execute function public.set_updated_at();

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  expense_type_id uuid not null references public.expense_types(id),
  amount numeric(14,2) not null check (amount > 0),
  date date not null,
  description text not null,
  receipt_path text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'reimbursed')),
  approved_by uuid references public.employees(id),
  approved_at timestamptz,
  reimbursed_in_period_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_expenses_updated before update on public.expenses
  for each row execute function public.set_updated_at();
create index on public.expenses (employee_id, status);
create index on public.expenses (date);

-- ---------------------------------------------------------------------
-- Payroll periods and entries
-- ---------------------------------------------------------------------
create table public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  month int not null check (month between 1 and 12),
  year int not null check (year between 2020 and 2099),
  status text not null default 'draft'
    check (status in ('draft', 'calculated', 'approved', 'closed')),
  run_by uuid references public.profiles(id),
  run_at timestamptz,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  closed_by uuid references public.profiles(id),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (month, year)
);
create trigger trg_payroll_periods_updated before update on public.payroll_periods
  for each row execute function public.set_updated_at();

create table public.payroll_entries (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.payroll_periods(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  base_salary numeric(14,2) not null default 0,
  working_days int not null default 0,
  present_days int not null default 0,
  absent_days int not null default 0,
  late_days int not null default 0,
  total_late_minutes int not null default 0,
  attendance_deductions numeric(14,2) not null default 0,
  leave_days_unpaid numeric(6,1) not null default 0,
  leave_deductions numeric(14,2) not null default 0,
  overtime_hours numeric(6,1) not null default 0,
  overtime_pay numeric(14,2) not null default 0,
  expense_reimbursements numeric(14,2) not null default 0,
  adjustments numeric(14,2) not null default 0,
  adjustment_notes text,
  gross numeric(14,2) not null default 0,
  deductions_total numeric(14,2) not null default 0,
  net numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (period_id, employee_id)
);
create trigger trg_payroll_entries_updated before update on public.payroll_entries
  for each row execute function public.set_updated_at();

-- FK from expenses to payroll_periods (reimbursed_in_period_id)
alter table public.expenses
  add constraint expenses_reimbursed_period_fk
  foreign key (reimbursed_in_period_id) references public.payroll_periods(id);

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title_ar text not null,
  title_en text not null,
  body_ar text,
  body_en text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, is_read, created_at desc);

-- =====================================================================
-- Helper functions used by RLS and the app
-- =====================================================================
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

create or replace function public.my_role_key() returns text
language sql stable security definer set search_path = public as $$
  select r.key from profiles p join roles r on r.id = p.role_id where p.id = auth.uid();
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

-- =====================================================================
-- Generic row-level audit trigger (old/new/diff)
-- =====================================================================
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

-- Audit triggers for all tables
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','employees','salary_history','roles','role_permissions',
    'user_permission_overrides','settings','setting_versions','departments',
    'employee_documents',
    'approval_workflows','approval_requests','approval_actions','approval_delegations',
    'attendance_records',
    'leave_types','leave_balances','leave_requests','permission_requests',
    'clients','client_assignments','work_proof_entries',
    'expense_types','expenses',
    'payroll_periods','payroll_entries'
  ] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- =====================================================================
-- Row Level Security (default deny)
-- =====================================================================
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_permission_overrides enable row level security;
alter table public.departments enable row level security;
alter table public.employees enable row level security;
alter table public.salary_history enable row level security;
alter table public.employee_documents enable row level security;
alter table public.settings enable row level security;
alter table public.setting_versions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.login_attempts enable row level security;
alter table public.approval_workflows enable row level security;
alter table public.approval_requests enable row level security;
alter table public.approval_actions enable row level security;
alter table public.approval_delegations enable row level security;
alter table public.attendance_records enable row level security;
alter table public.leave_types enable row level security;
alter table public.leave_balances enable row level security;
alter table public.leave_requests enable row level security;
alter table public.permission_requests enable row level security;
alter table public.clients enable row level security;
alter table public.client_assignments enable row level security;
alter table public.work_proof_entries enable row level security;
alter table public.expense_types enable row level security;
alter table public.expenses enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_entries enable row level security;
alter table public.notifications enable row level security;

-- ----- Roles / permissions: readable by any signed-in user -----
create policy roles_select on public.roles for select to authenticated using (true);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);

-- ----- Profiles -----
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
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy overrides_select on public.user_permission_overrides for select to authenticated
  using (user_id = auth.uid() or public.has_permission('roles.manage'));
create policy overrides_write on public.user_permission_overrides for all to authenticated
  using (public.has_permission('roles.manage')) with check (public.has_permission('roles.manage'));

-- ----- Departments -----
create policy departments_select on public.departments for select to authenticated using (true);
create policy departments_write on public.departments for all to authenticated
  using (public.has_permission('employees.update')) with check (public.has_permission('employees.update'));

-- ----- Employees -----
create policy employees_select on public.employees for select to authenticated using (
  profile_id = auth.uid()
  or public.has_permission('employees.view_all')
  or (public.has_permission('employees.view_team') and public.is_in_my_team(id))
);
create policy employees_insert on public.employees for insert to authenticated
  with check (public.has_permission('employees.create'));
create policy employees_update on public.employees for update to authenticated
  using (public.has_permission('employees.update')) with check (public.has_permission('employees.update'));

-- ----- Salary history (sensitive) -----
create policy salary_select on public.salary_history for select to authenticated using (
  public.has_permission('employees.view_salary')
  or employee_id = public.my_employee_id()
);
create policy salary_write on public.salary_history for all to authenticated
  using (public.has_permission('employees.manage_salary'))
  with check (public.has_permission('employees.manage_salary'));

-- ----- Employee documents -----
create policy employee_documents_admin on public.employee_documents
  for all using (public.my_role_key() = 'admin');
create policy employee_documents_hr_select on public.employee_documents
  for select using (public.has_permission('employees.view_all'));
create policy employee_documents_hr_insert on public.employee_documents
  for insert with check (public.has_permission('employees.update'));
create policy employee_documents_hr_delete on public.employee_documents
  for delete using (public.has_permission('employees.update'));
create policy employee_documents_team_select on public.employee_documents
  for select using (
    public.has_permission('employees.view_team')
    and employee_id in (select id from public.employees where public.is_in_my_team(id))
  );
create policy employee_documents_own_select on public.employee_documents
  for select using (employee_id = public.my_employee_id());

-- ----- Settings -----
create policy settings_select on public.settings for select to authenticated
  using (not is_sensitive or public.has_permission('settings.view'));
create policy settings_write on public.settings for all to authenticated
  using (public.has_permission('settings.update')) with check (public.has_permission('settings.update'));
create policy setting_versions_select on public.setting_versions for select to authenticated
  using (public.has_permission('settings.view'));
create policy setting_versions_write on public.setting_versions for all to authenticated
  using (public.has_permission('settings.update')) with check (public.has_permission('settings.update'));

-- ----- Audit logs -----
create policy audit_select on public.audit_logs for select to authenticated
  using (public.has_permission('audit.view'));

-- ----- Approval workflows -----
create policy approval_workflows_select on public.approval_workflows for select to authenticated using (true);
create policy approval_workflows_write on public.approval_workflows for all to authenticated
  using (public.has_permission('approvals.configure'))
  with check (public.has_permission('approvals.configure'));

-- ----- Approval requests -----
create policy approval_requests_select on public.approval_requests for select to authenticated using (
  requester_id = public.my_employee_id()
  or public.has_permission('approvals.act')
);
create policy approval_requests_insert on public.approval_requests for insert to authenticated
  with check (requester_id = public.my_employee_id());
create policy approval_requests_update on public.approval_requests for update to authenticated
  using (public.has_permission('approvals.act') or requester_id = public.my_employee_id());

-- ----- Approval actions -----
create policy approval_actions_select on public.approval_actions for select to authenticated using (
  exists (select 1 from public.approval_requests ar where ar.id = request_id
    and (ar.requester_id = public.my_employee_id() or public.has_permission('approvals.act')))
);
create policy approval_actions_insert on public.approval_actions for insert to authenticated
  with check (public.has_permission('approvals.act'));

-- ----- Approval delegations -----
create policy delegations_select on public.approval_delegations for select to authenticated using (
  delegator_id = public.my_employee_id() or delegate_id = public.my_employee_id()
  or public.has_permission('approvals.configure')
);
create policy delegations_write on public.approval_delegations for all to authenticated
  using (delegator_id = public.my_employee_id() or public.has_permission('approvals.delegate'))
  with check (delegator_id = public.my_employee_id() or public.has_permission('approvals.delegate'));

-- ----- Attendance -----
create policy attendance_own_select on public.attendance_records for select to authenticated
  using (employee_id = public.my_employee_id() and public.has_permission('attendance.view_own'));
create policy attendance_team_select on public.attendance_records for select to authenticated
  using (public.has_permission('attendance.view_team') and public.is_in_my_team(employee_id));
create policy attendance_all_select on public.attendance_records for select to authenticated
  using (public.has_permission('attendance.view_all'));
create policy attendance_self_insert on public.attendance_records for insert to authenticated
  with check (employee_id = public.my_employee_id() and public.has_permission('attendance.checkin'));
create policy attendance_self_update on public.attendance_records for update to authenticated
  using (employee_id = public.my_employee_id() and public.has_permission('attendance.checkin'))
  with check (employee_id = public.my_employee_id());
create policy attendance_admin_write on public.attendance_records for all to authenticated
  using (public.has_permission('attendance.edit'))
  with check (public.has_permission('attendance.edit'));

-- ----- Leave types -----
create policy leave_types_select on public.leave_types for select to authenticated using (true);
create policy leave_types_write on public.leave_types for all to authenticated
  using (public.has_permission('leaves.manage_types'))
  with check (public.has_permission('leaves.manage_types'));

-- ----- Leave balances -----
create policy leave_balances_own on public.leave_balances for select to authenticated
  using (employee_id = public.my_employee_id());
create policy leave_balances_team on public.leave_balances for select to authenticated
  using (public.has_permission('leaves.view_team') and public.is_in_my_team(employee_id));
create policy leave_balances_all on public.leave_balances for select to authenticated
  using (public.has_permission('leaves.view_all'));
create policy leave_balances_write on public.leave_balances for all to authenticated
  using (public.has_permission('leaves.manage_balances'))
  with check (public.has_permission('leaves.manage_balances'));

-- ----- Leave requests -----
create policy leave_requests_own on public.leave_requests for select to authenticated
  using (employee_id = public.my_employee_id());
create policy leave_requests_team on public.leave_requests for select to authenticated
  using (public.has_permission('leaves.view_team') and public.is_in_my_team(employee_id));
create policy leave_requests_all on public.leave_requests for select to authenticated
  using (public.has_permission('leaves.view_all'));
create policy leave_requests_insert on public.leave_requests for insert to authenticated
  with check (employee_id = public.my_employee_id() and public.has_permission('leaves.request'));
create policy leave_requests_update on public.leave_requests for update to authenticated
  using (
    (employee_id = public.my_employee_id() and status = 'pending')
    or public.has_permission('leaves.view_all')
  );

-- ----- Permission requests -----
create policy perm_requests_own on public.permission_requests for select to authenticated
  using (employee_id = public.my_employee_id());
create policy perm_requests_all on public.permission_requests for select to authenticated
  using (public.has_permission('permissions_requests.view_all'));
create policy perm_requests_insert on public.permission_requests for insert to authenticated
  with check (employee_id = public.my_employee_id() and public.has_permission('permissions_requests.request'));
create policy perm_requests_update on public.permission_requests for update to authenticated
  using (
    (employee_id = public.my_employee_id() and status = 'pending')
    or public.has_permission('permissions_requests.view_all')
  );

-- ----- Clients -----
create policy clients_select on public.clients for select to authenticated
  using (public.has_permission('clients.view'));
create policy clients_write on public.clients for all to authenticated
  using (public.has_permission('clients.manage'))
  with check (public.has_permission('clients.manage'));

-- ----- Client assignments -----
create policy assignments_select on public.client_assignments for select to authenticated
  using (employee_id = public.my_employee_id() or public.has_permission('clients.view'));
create policy assignments_write on public.client_assignments for all to authenticated
  using (public.has_permission('assignments.manage'))
  with check (public.has_permission('assignments.manage'));

-- ----- Work proof -----
create policy workproof_own on public.work_proof_entries for select to authenticated
  using (employee_id = public.my_employee_id());
create policy workproof_team on public.work_proof_entries for select to authenticated
  using (public.has_permission('workproof.view_team') and public.is_in_my_team(employee_id));
create policy workproof_all on public.work_proof_entries for select to authenticated
  using (public.has_permission('workproof.view_all'));
create policy workproof_insert on public.work_proof_entries for insert to authenticated
  with check (employee_id = public.my_employee_id() and public.has_permission('workproof.submit'));
create policy workproof_update on public.work_proof_entries for update to authenticated
  using (employee_id = public.my_employee_id() and public.has_permission('workproof.submit'));

-- ----- Expense types -----
create policy expense_types_select on public.expense_types for select to authenticated using (true);
create policy expense_types_write on public.expense_types for all to authenticated
  using (public.has_permission('expenses.configure'))
  with check (public.has_permission('expenses.configure'));

-- ----- Expenses -----
create policy expenses_own on public.expenses for select to authenticated
  using (employee_id = public.my_employee_id());
create policy expenses_all on public.expenses for select to authenticated
  using (public.has_permission('expenses.view_all'));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (employee_id = public.my_employee_id() and public.has_permission('expenses.submit'));
create policy expenses_update on public.expenses for update to authenticated
  using (
    (employee_id = public.my_employee_id() and status = 'pending')
    or public.has_permission('expenses.approve')
  );

-- ----- Payroll -----
create policy payroll_periods_view on public.payroll_periods for select to authenticated
  using (public.has_permission('payroll.view') or public.has_permission('payroll.run'));
create policy payroll_periods_write on public.payroll_periods for all to authenticated
  using (public.has_permission('payroll.run'))
  with check (public.has_permission('payroll.run'));

create policy payroll_entries_own on public.payroll_entries for select to authenticated
  using (employee_id = public.my_employee_id());
create policy payroll_entries_all on public.payroll_entries for select to authenticated
  using (public.has_permission('payroll.view'));
create policy payroll_entries_write on public.payroll_entries for all to authenticated
  using (public.has_permission('payroll.run'))
  with check (public.has_permission('payroll.run'));

-- ----- Notifications (no INSERT policy: service role only) -----
create policy notifications_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid());

-- =====================================================================
-- Seed data
-- =====================================================================

-- Roles
insert into public.roles (key, name_ar, name_en) values
  ('admin',    'مدير النظام',     'Admin'),
  ('manager',  'مدير',           'Manager'),
  ('hr',       'الموارد البشرية', 'HR'),
  ('employee', 'موظف',           'Employee')
on conflict (key) do nothing;

-- Permissions (49 total)
insert into public.permissions (key, module, description_en, description_ar, is_locked) values
  ('users.view','users','View users','عرض المستخدمين',true),
  ('users.create','users','Create users','إنشاء مستخدمين',false),
  ('users.update','users','Update users','تعديل المستخدمين',true),
  ('users.deactivate','users','Activate / deactivate users','تفعيل وتعطيل المستخدمين',false),
  ('users.reset_password','users','Reset user passwords','إعادة تعيين كلمات المرور',false),
  ('roles.manage','roles','Manage roles and permissions','إدارة الأدوار والصلاحيات',true),
  ('settings.view','settings','View system settings','عرض الإعدادات',true),
  ('settings.update','settings','Change system settings','تعديل الإعدادات',true),
  ('audit.view','audit','View the audit log','عرض سجل العمليات',true),
  ('employees.view_all','employees','View all employees','عرض كل الموظفين',false),
  ('employees.view_team','employees','View team employees','عرض موظفي الفريق',false),
  ('employees.create','employees','Create employees','إضافة موظفين',false),
  ('employees.update','employees','Update employees','تعديل بيانات الموظفين',false),
  ('employees.view_salary','employees','View salaries','عرض الرواتب',false),
  ('employees.manage_salary','employees','Manage salaries','إدارة الرواتب',false),
  ('attendance.checkin','attendance','Check in / out','تسجيل الحضور والانصراف',false),
  ('attendance.view_own','attendance','View own attendance','عرض حضوري',false),
  ('attendance.view_team','attendance','View team attendance','عرض حضور الفريق',false),
  ('attendance.view_all','attendance','View all attendance','عرض كل الحضور',false),
  ('attendance.edit','attendance','Edit attendance records','تعديل سجلات الحضور',false),
  ('leaves.request','leaves','Request leave','طلب إجازة',false),
  ('leaves.view_team','leaves','View team leaves','عرض إجازات الفريق',false),
  ('leaves.view_all','leaves','View all leaves','عرض كل الإجازات',false),
  ('leaves.manage_types','leaves','Manage leave types','إدارة أنواع الإجازات',false),
  ('leaves.manage_balances','leaves','Manage leave balances','إدارة أرصدة الإجازات',false),
  ('permissions_requests.request','leaves','Request short permission','طلب إذن',false),
  ('permissions_requests.view_all','leaves','View all permission requests','عرض كل الأذونات',false),
  ('approvals.act','approvals','Act on approvals','اتخاذ إجراء على الموافقات',false),
  ('approvals.configure','approvals','Configure approval workflows','إعداد دورات الموافقة',false),
  ('approvals.delegate','approvals','Delegate approvals','تفويض الموافقات',false),
  ('clients.view','clients','View clients','عرض العملاء',false),
  ('clients.manage','clients','Manage clients','إدارة العملاء',false),
  ('assignments.manage','clients','Manage assignments','إدارة التكليفات',false),
  ('workproof.submit','workproof','Submit daily work proof','تسجيل إثبات العمل اليومي',false),
  ('workproof.view_team','workproof','View team work proof','عرض إثبات عمل الفريق',false),
  ('workproof.view_all','workproof','View all work proof','عرض كل إثباتات العمل',false),
  ('expenses.submit','expenses','Submit expenses','تقديم مصروفات',false),
  ('expenses.view_all','expenses','View all expenses','عرض كل المصروفات',false),
  ('expenses.approve','expenses','Approve expenses','اعتماد المصروفات',false),
  ('expenses.configure','expenses','Configure expense types','إعداد أنواع المصروفات',false),
  ('payroll.view','payroll','View payroll','عرض المرتبات',false),
  ('payroll.run','payroll','Run payroll calculation','تشغيل احتساب المرتبات',false),
  ('payroll.approve','payroll','Approve payroll','اعتماد المرتبات',false),
  ('payroll.close','payroll','Close payroll month','إغلاق شهر المرتبات',false),
  ('payroll.adjust','payroll','Create payroll adjustments','إضافة تسويات المرتبات',false),
  ('payroll.configure','payroll','Configure payroll rules','إعداد قواعد المرتبات',false),
  ('reports.view','reports','View reports','عرض التقارير',false),
  ('reports.export','reports','Export reports','تصدير التقارير',false),
  ('notifications.configure','notifications','Configure notifications','إعداد الإشعارات',false)
on conflict (key) do nothing;

-- Admin: everything
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p where r.key = 'admin'
on conflict do nothing;

-- Manager (17 permissions)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'employees.view_team','attendance.checkin','attendance.view_own','attendance.view_team',
  'leaves.request','leaves.view_team','permissions_requests.request','approvals.act','approvals.delegate',
  'clients.view','clients.manage','assignments.manage','workproof.submit','workproof.view_team',
  'expenses.submit','reports.view','reports.export'
]) where r.key = 'manager' on conflict do nothing;

-- HR (29 permissions)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'users.view','employees.view_all','employees.create','employees.update','employees.view_salary',
  'employees.manage_salary','attendance.checkin','attendance.view_own','attendance.view_all','attendance.edit',
  'leaves.request','leaves.view_all','leaves.manage_types','leaves.manage_balances',
  'permissions_requests.request','permissions_requests.view_all','approvals.act','clients.view',
  'workproof.submit','workproof.view_all','expenses.submit','expenses.view_all',
  'payroll.view','payroll.run','payroll.approve','payroll.close','payroll.adjust',
  'reports.view','reports.export'
]) where r.key = 'hr' on conflict do nothing;

-- Employee (7 permissions)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'attendance.checkin','attendance.view_own','leaves.request','permissions_requests.request',
  'workproof.submit','expenses.submit','clients.view'
]) where r.key = 'employee' on conflict do nothing;

-- Default settings
insert into public.settings (key, group_name, value, description_en, description_ar) values
  ('general.office_name','general','{"ar":"","en":""}','Office name','اسم المكتب'),
  ('general.currency','general','"SAR"','Currency code','العملة'),
  ('general.timezone','general','"Asia/Riyadh"','Office timezone','المنطقة الزمنية'),
  ('general.default_locale','general','"ar"','Default language','اللغة الافتراضية'),
  ('general.date_format','general','"yyyy-MM-dd"','Date format','تنسيق التاريخ'),
  ('general.attachment_max_mb','general','10','Max attachment size (MB)','الحد الأقصى للمرفقات'),
  ('general.retention_months','general','84','Data retention (months)','مدة الاحتفاظ بالبيانات'),
  ('security.password_min_length','security','8','Minimum password length','الحد الأدنى لطول كلمة المرور'),
  ('security.max_failed_attempts','security','5','Failed logins before lockout','عدد محاولات الدخول الفاشلة'),
  ('security.lockout_minutes','security','15','Lockout duration (minutes)','مدة الإيقاف المؤقت'),
  ('attendance.working_days','attendance','[0,1,2,3,4]','Working weekdays (0=Sun)','أيام العمل'),
  ('attendance.start_time','attendance','"09:00"','Work start','بداية العمل'),
  ('attendance.end_time','attendance','"17:00"','Work end','نهاية العمل'),
  ('attendance.grace_minutes','attendance','15','Late grace period (min)','فترة السماح'),
  ('attendance.max_late_minutes','attendance','120','Max late (min)','الحد الأقصى للتأخير'),
  ('attendance.require_photo','attendance','true','Require photo proof','إثبات الحضور بالصورة'),
  ('attendance.require_gps','attendance','false','Require GPS','إثبات الموقع GPS'),
  ('attendance.allow_remote','attendance','false','Allow remote check-in','الحضور من خارج المكتب'),
  ('payroll.automatic_deductions_enabled','payroll','false','Automatic deductions (OFF until approved)','الخصومات التلقائية (معطلة حتى الاعتماد)')
on conflict (key) do nothing;

-- Default approval workflows
insert into public.approval_workflows (entity_type, name_ar, name_en, steps) values
  ('leave_request', 'دورة اعتماد الإجازات', 'Leave Approval', '[{"step":1,"type":"manager"},{"step":2,"type":"role","role_key":"hr"}]'),
  ('expense', 'دورة اعتماد المصروفات', 'Expense Approval', '[{"step":1,"type":"manager"},{"step":2,"type":"role","role_key":"admin"}]'),
  ('permission_request', 'دورة اعتماد الأذونات', 'Permission Request Approval', '[{"step":1,"type":"manager"}]')
on conflict do nothing;

-- Default leave types
insert into public.leave_types (name_ar, name_en, annual_balance, is_paid) values
  ('إجازة سنوية', 'Annual Leave', 21, true),
  ('إجازة مرضية', 'Sick Leave', 14, true),
  ('إجازة طارئة', 'Emergency Leave', 5, true),
  ('إجازة بدون راتب', 'Unpaid Leave', 0, false)
on conflict do nothing;

-- Default expense types
insert into public.expense_types (name_ar, name_en, requires_receipt) values
  ('مواصلات', 'Transportation', false),
  ('مطبوعات', 'Printing', true),
  ('مستلزمات مكتبية', 'Office Supplies', true),
  ('ضيافة', 'Hospitality', true),
  ('أخرى', 'Other', true)
on conflict do nothing;
