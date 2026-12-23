-- =====================================================================
-- Leave types, balances, leave requests, permission requests
-- =====================================================================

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

-- RLS
alter table public.leave_types enable row level security;
alter table public.leave_balances enable row level security;
alter table public.leave_requests enable row level security;
alter table public.permission_requests enable row level security;

create policy leave_types_select on public.leave_types for select to authenticated using (true);
create policy leave_types_write on public.leave_types for all to authenticated
  using (public.has_permission('leaves.manage_types'))
  with check (public.has_permission('leaves.manage_types'));

create policy leave_balances_own on public.leave_balances for select to authenticated
  using (employee_id = public.my_employee_id());
create policy leave_balances_team on public.leave_balances for select to authenticated
  using (public.has_permission('leaves.view_team') and public.is_in_my_team(employee_id));
create policy leave_balances_all on public.leave_balances for select to authenticated
  using (public.has_permission('leaves.view_all'));
create policy leave_balances_write on public.leave_balances for all to authenticated
  using (public.has_permission('leaves.manage_balances'))
  with check (public.has_permission('leaves.manage_balances'));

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

-- Audit
do $$ declare t text;
begin
  foreach t in array array['leave_types','leave_balances','leave_requests','permission_requests'] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- Seed default leave types
insert into public.leave_types (name_ar, name_en, annual_balance, is_paid) values
  ('إجازة سنوية', 'Annual Leave', 21, true),
  ('إجازة مرضية', 'Sick Leave', 14, true),
  ('إجازة طارئة', 'Emergency Leave', 5, true),
  ('إجازة بدون راتب', 'Unpaid Leave', 0, false)
on conflict do nothing;
