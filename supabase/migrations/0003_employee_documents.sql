-- =====================================================================
-- Employee documents table + RLS
-- =====================================================================

-- Helper: returns the current user's role key (used by admin policy below)
create or replace function public.my_role_key() returns text
language sql stable security definer set search_path = public as $$
  select r.key from profiles p join roles r on r.id = p.role_id where p.id = auth.uid();
$$;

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

alter table public.employee_documents enable row level security;

-- Admin: full access
create policy employee_documents_admin on public.employee_documents
  for all using (public.my_role_key() = 'admin');

-- HR: view + insert + delete for all employees
create policy employee_documents_hr_select on public.employee_documents
  for select using (public.has_permission('employees.view_all'));

create policy employee_documents_hr_insert on public.employee_documents
  for insert with check (public.has_permission('employees.update'));

create policy employee_documents_hr_delete on public.employee_documents
  for delete using (public.has_permission('employees.update'));

-- Manager: view team documents
create policy employee_documents_team_select on public.employee_documents
  for select using (
    public.has_permission('employees.view_team')
    and employee_id in (
      select id from public.employees where public.is_in_my_team(id)
    )
  );

-- Employee: view own documents
create policy employee_documents_own_select on public.employee_documents
  for select using (employee_id = public.my_employee_id());

-- Audit trigger
create trigger audit_employee_documents
  after insert or update or delete on public.employee_documents
  for each row execute function public.audit_row_change();

-- Supabase Storage buckets (run via Dashboard or supabase CLI)
-- insert into storage.buckets (id, name, public) values
--   ('employee-documents', 'employee-documents', false),
--   ('avatars', 'avatars', false);
