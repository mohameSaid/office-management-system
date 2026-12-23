-- =====================================================================
-- Expense types and expenses
-- =====================================================================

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

-- RLS
alter table public.expense_types enable row level security;
alter table public.expenses enable row level security;

create policy expense_types_select on public.expense_types for select to authenticated using (true);
create policy expense_types_write on public.expense_types for all to authenticated
  using (public.has_permission('expenses.configure'))
  with check (public.has_permission('expenses.configure'));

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

-- Audit
do $$ declare t text;
begin
  foreach t in array array['expense_types','expenses'] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- Seed default expense types
insert into public.expense_types (name_ar, name_en, requires_receipt) values
  ('مواصلات', 'Transportation', false),
  ('مطبوعات', 'Printing', true),
  ('مستلزمات مكتبية', 'Office Supplies', true),
  ('ضيافة', 'Hospitality', true),
  ('أخرى', 'Other', true)
on conflict do nothing;
