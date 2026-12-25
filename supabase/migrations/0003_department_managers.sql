-- =====================================================================
-- 0003 | Department managers
--
-- * departments.manager_id: each department can have one manager
--   (an employee). The app assigns it from the Departments page.
-- * my_team_ids() now also covers the members of the departments the
--   current user manages, so every existing *.view_team policy
--   (employees, profiles, attendance, leaves, balances, work proof,
--   documents) works for department managers without new policies.
-- * New permissions permissions_requests.view_team and expenses.view_team
--   (+ policies), and a new role "department_manager".
-- * Default approval workflows: step 1 goes to the department manager
--   (falls back to Admin when the department has none). Only rows still
--   matching the seeded value are changed, so custom workflows are kept.
-- * Employees can read their own payslip once payroll is approved.
--
-- Requires 0002. Safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------
alter table public.departments
  add column if not exists manager_id uuid references public.employees(id) on delete set null;
create index if not exists departments_manager_id_idx on public.departments (manager_id);

-- ---------------------------------------------------------------------
-- 2. Helpers
-- ---------------------------------------------------------------------

-- Active departments managed by the current user.
create or replace function public.my_managed_department_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select d.id from departments d
   where d.is_active
     and d.manager_id is not null
     and d.manager_id = public.my_employee_id();
$$;
revoke all on function public.my_managed_department_ids() from public;
grant execute on function public.my_managed_department_ids() to authenticated;

-- Direct and indirect reports, plus members of the departments I manage (never me).
create or replace function public.my_team_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive team as (
    select e.id from employees e where e.manager_id = public.my_employee_id()
    union
    select e.id from employees e join team t on e.manager_id = t.id
  )
  select id from team
  union
  select e.id from employees e
   where e.department_id in (select public.my_managed_department_ids())
     and e.id is distinct from public.my_employee_id();
$$;

-- Payroll periods in which I have a payslip that has been released (approved / closed).
-- Security definer so the periods <-> entries policies don't reference each other.
create or replace function public.my_released_payroll_period_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct pe.period_id
    from payroll_entries pe
    join payroll_periods pp on pp.id = pe.period_id
   where pe.employee_id = public.my_employee_id()
     and pp.status in ('approved', 'closed');
$$;

-- Session context now also returns the departments the user manages.
create or replace function public.get_session_context() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p.id is null then null else jsonb_build_object(
    'profile', jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'full_name_ar', p.full_name_ar,
      'full_name_en', p.full_name_en,
      'is_active', p.is_active,
      'must_change_password', p.must_change_password,
      'preferred_locale', p.preferred_locale),
    'role', case when r.id is null then null
                 else jsonb_build_object('key', r.key, 'name_ar', r.name_ar, 'name_en', r.name_en) end,
    'permissions', coalesce((select jsonb_agg(k order by k) from public.my_permissions() k), '[]'::jsonb),
    'employee_id', (select e.id from employees e where e.profile_id = p.id),
    'managed_department_ids', coalesce((select jsonb_agg(d) from public.my_managed_department_ids() d), '[]'::jsonb),
    'unread_notifications', (select count(*) from notifications n where n.user_id = p.id and not n.is_read)
  ) end
  from (select auth.uid() as uid) u
  left join profiles p on p.id = u.uid
  left join roles r on r.id = p.role_id;
$$;
revoke all on function public.get_session_context() from public;
grant execute on function public.get_session_context() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Permissions and the Department Manager role
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description_en, description_ar, is_locked) values
  ('permissions_requests.view_team', 'leaves', 'View team permission requests', 'عرض طلبات الأذونات للفريق', false),
  ('expenses.view_team', 'expenses', 'View team expenses', 'عرض مصروفات الفريق', false)
on conflict (key) do nothing;

insert into public.roles (key, name_ar, name_en) values
  ('department_manager', 'مدير القسم', 'Department Manager')
on conflict (key) do nothing;

-- Monitor and approve within their department(s). No HR records, salaries or payroll.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'employees.view_team',
  'attendance.checkin', 'attendance.view_own', 'attendance.view_team',
  'leaves.request', 'leaves.view_team',
  'permissions_requests.request', 'permissions_requests.view_team',
  'approvals.act', 'approvals.delegate',
  'workproof.submit', 'workproof.view_team',
  'expenses.submit', 'expenses.view_team',
  'clients.view',
  'reports.view', 'reports.export'
]) where r.key = 'department_manager'
on conflict do nothing;

-- Admin holds every permission (the 0001 cross join ran only once);
-- Manager gets the same team visibility for its direct reports.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p
  on p.key in ('permissions_requests.view_team', 'expenses.view_team')
 where r.key in ('admin', 'manager')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 4. Policies
-- ---------------------------------------------------------------------
drop policy if exists perm_requests_team on public.permission_requests;
create policy perm_requests_team on public.permission_requests for select to authenticated
  using ((select public.has_permission('permissions_requests.view_team'))
         and employee_id in (select public.my_team_ids()));

drop policy if exists expenses_team on public.expenses;
create policy expenses_team on public.expenses for select to authenticated
  using ((select public.has_permission('expenses.view_team'))
         and employee_id in (select public.my_team_ids()));

-- Employees see their own payslip only once the payroll is approved
drop policy if exists payroll_entries_own on public.payroll_entries;
create policy payroll_entries_own on public.payroll_entries for select to authenticated
  using (employee_id = (select public.my_employee_id())
         and period_id in (select public.my_released_payroll_period_ids()));
drop policy if exists payroll_periods_own on public.payroll_periods;
create policy payroll_periods_own on public.payroll_periods for select to authenticated
  using (id in (select public.my_released_payroll_period_ids()));

-- ---------------------------------------------------------------------
-- 5. Default workflows: department manager first
-- ---------------------------------------------------------------------
update public.approval_workflows
   set steps = jsonb_set(steps, '{0}', '{"step":1,"type":"department_manager"}'::jsonb)
 where entity_type in ('leave_request', 'expense', 'permission_request')
   and steps -> 0 = '{"step":1,"type":"manager"}'::jsonb;

-- ---------------------------------------------------------------------
-- 6. Storage bucket for check-in photos (private; read via signed URLs)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('attendance-photos', 'attendance-photos', false)
on conflict (id) do nothing;
