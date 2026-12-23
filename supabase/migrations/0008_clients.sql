-- =====================================================================
-- Clients, assignments, work proof entries
-- =====================================================================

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

-- RLS
alter table public.clients enable row level security;
alter table public.client_assignments enable row level security;
alter table public.work_proof_entries enable row level security;

create policy clients_select on public.clients for select to authenticated
  using (public.has_permission('clients.view'));
create policy clients_write on public.clients for all to authenticated
  using (public.has_permission('clients.manage'))
  with check (public.has_permission('clients.manage'));

create policy assignments_select on public.client_assignments for select to authenticated
  using (employee_id = public.my_employee_id() or public.has_permission('clients.view'));
create policy assignments_write on public.client_assignments for all to authenticated
  using (public.has_permission('assignments.manage'))
  with check (public.has_permission('assignments.manage'));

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

-- Audit
do $$ declare t text;
begin
  foreach t in array array['clients','client_assignments','work_proof_entries'] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;
