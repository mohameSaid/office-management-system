-- =====================================================================
-- Payroll periods and entries
-- =====================================================================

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

-- RLS
alter table public.payroll_periods enable row level security;
alter table public.payroll_entries enable row level security;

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

-- Audit
do $$ declare t text;
begin
  foreach t in array array['payroll_periods','payroll_entries'] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;
