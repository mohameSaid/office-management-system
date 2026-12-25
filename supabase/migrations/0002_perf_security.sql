-- =====================================================================
-- 0002 | Performance + security hardening
--
-- * RLS helper functions are evaluated ONCE per statement instead of once
--   per row: every call is wrapped in (select ...) and the recursive
--   "is in my team" check is replaced by a set (my_team_ids()).
-- * get_session_context(): profile + role + permissions + employee id +
--   unread count in a single round trip (used by the app layout).
-- * Closes direct-REST write paths that the app never uses (it writes via
--   server actions with the service role): role escalation through
--   profiles, forged attendance / leave / expense / approval rows.
-- * Missing FK indexes and the employee-documents storage bucket.
--
-- Safe to re-run: create or replace / drop ... if exists / if not exists.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Helper functions
-- ---------------------------------------------------------------------

-- All employees reporting (directly or indirectly) to the current user.
create or replace function public.my_team_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive team as (
    select e.id from employees e where e.manager_id = public.my_employee_id()
    union
    select e.id from employees e join team t on e.manager_id = t.id
  )
  select id from team;
$$;

-- Profile ids of the current user's team (avoids nested RLS on employees).
create or replace function public.my_team_profile_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.profile_id from employees e where e.id in (select public.my_team_ids());
$$;

-- Kept for compatibility; now a set lookup instead of a per-call recursive CTE.
create or replace function public.is_in_my_team(p_employee_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_employee_id in (select public.my_team_ids()), false);
$$;

-- Same semantics as has_permission(), computed for all keys in one pass.
create or replace function public.my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  with me as (
    select id, role_id from profiles where id = auth.uid() and is_active
  ),
  role_perms as (
    select rp.permission_id from me join role_permissions rp on rp.role_id = me.role_id
  ),
  overrides as (
    select o.permission_id, o.granted from user_permission_overrides o join me on o.user_id = me.id
  )
  select p.key
    from permissions p
   where exists (select 1 from me)
     and coalesce(
           (select ov.granted from overrides ov where ov.permission_id = p.id),
           exists (select 1 from role_perms r where r.permission_id = p.id))
   order by p.key;
$$;

-- Everything the app layout needs about the signed-in user, in one call.
-- auth.uid() comes from the JWT that PostgREST has already verified.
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
    'unread_notifications', (select count(*) from notifications n where n.user_id = p.id and not n.is_read)
  ) end
  from (select auth.uid() as uid) u
  left join profiles p on p.id = u.uid
  left join roles r on r.id = p.role_id;
$$;
revoke all on function public.get_session_context() from public;
-- anon gets NULL (auth.uid() is null); granting avoids noisy permission errors
grant execute on function public.get_session_context() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Indexes for foreign keys used in filters / RLS
-- ---------------------------------------------------------------------
create index if not exists payroll_entries_employee_id_idx on public.payroll_entries (employee_id);
create index if not exists employee_documents_employee_id_idx on public.employee_documents (employee_id);
create index if not exists expenses_expense_type_id_idx on public.expenses (expense_type_id);
create index if not exists leave_requests_leave_type_id_idx on public.leave_requests (leave_type_id);
create index if not exists approval_actions_actor_id_idx on public.approval_actions (actor_id);
create index if not exists approval_delegations_delegate_idx on public.approval_delegations (delegate_id, is_active);
create index if not exists approval_requests_workflow_id_idx on public.approval_requests (workflow_id);

-- ---------------------------------------------------------------------
-- 3. Profiles: users may only edit their own display fields
--    (previously any user could PATCH their own role_id / is_active)
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name_ar, full_name_en, preferred_locale, avatar_path) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- 4. Policies (recreated with per-statement evaluation)
-- ---------------------------------------------------------------------

-- Profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select public.has_permission('users.view'))
  or (select public.has_permission('employees.view_all'))
  or ((select public.has_permission('employees.view_team'))
      and id in (select public.my_team_profile_ids()))
);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using ((select public.has_permission('users.update')))
  with check ((select public.has_permission('users.update')));
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists overrides_select on public.user_permission_overrides;
create policy overrides_select on public.user_permission_overrides for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('roles.manage')));
drop policy if exists overrides_write on public.user_permission_overrides;
create policy overrides_write on public.user_permission_overrides for all to authenticated
  using ((select public.has_permission('roles.manage')))
  with check ((select public.has_permission('roles.manage')));

-- Departments
drop policy if exists departments_write on public.departments;
create policy departments_write on public.departments for all to authenticated
  using ((select public.has_permission('employees.update')))
  with check ((select public.has_permission('employees.update')));

-- Employees
drop policy if exists employees_select on public.employees;
create policy employees_select on public.employees for select to authenticated using (
  profile_id = (select auth.uid())
  or (select public.has_permission('employees.view_all'))
  or ((select public.has_permission('employees.view_team')) and id in (select public.my_team_ids()))
);
drop policy if exists employees_insert on public.employees;
create policy employees_insert on public.employees for insert to authenticated
  with check ((select public.has_permission('employees.create')));
drop policy if exists employees_update on public.employees;
create policy employees_update on public.employees for update to authenticated
  using ((select public.has_permission('employees.update')))
  with check ((select public.has_permission('employees.update')));

-- Salary history
drop policy if exists salary_select on public.salary_history;
create policy salary_select on public.salary_history for select to authenticated using (
  (select public.has_permission('employees.view_salary'))
  or employee_id = (select public.my_employee_id())
);
drop policy if exists salary_write on public.salary_history;
create policy salary_write on public.salary_history for all to authenticated
  using ((select public.has_permission('employees.manage_salary')))
  with check ((select public.has_permission('employees.manage_salary')));

-- Employee documents
drop policy if exists employee_documents_admin on public.employee_documents;
create policy employee_documents_admin on public.employee_documents for all to authenticated
  using ((select public.my_role_key()) = 'admin')
  with check ((select public.my_role_key()) = 'admin');
drop policy if exists employee_documents_hr_select on public.employee_documents;
create policy employee_documents_hr_select on public.employee_documents for select to authenticated
  using ((select public.has_permission('employees.view_all')));
drop policy if exists employee_documents_hr_insert on public.employee_documents;
create policy employee_documents_hr_insert on public.employee_documents for insert to authenticated
  with check ((select public.has_permission('employees.update')));
drop policy if exists employee_documents_hr_delete on public.employee_documents;
create policy employee_documents_hr_delete on public.employee_documents for delete to authenticated
  using ((select public.has_permission('employees.update')));
drop policy if exists employee_documents_team_select on public.employee_documents;
create policy employee_documents_team_select on public.employee_documents for select to authenticated
  using ((select public.has_permission('employees.view_team')) and employee_id in (select public.my_team_ids()));
drop policy if exists employee_documents_own_select on public.employee_documents;
create policy employee_documents_own_select on public.employee_documents for select to authenticated
  using (employee_id = (select public.my_employee_id()));

-- Settings
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select to authenticated
  using (not is_sensitive or (select public.has_permission('settings.view')));
drop policy if exists settings_write on public.settings;
create policy settings_write on public.settings for all to authenticated
  using ((select public.has_permission('settings.update')))
  with check ((select public.has_permission('settings.update')));
drop policy if exists setting_versions_select on public.setting_versions;
create policy setting_versions_select on public.setting_versions for select to authenticated
  using ((select public.has_permission('settings.view')));
drop policy if exists setting_versions_write on public.setting_versions;
create policy setting_versions_write on public.setting_versions for all to authenticated
  using ((select public.has_permission('settings.update')))
  with check ((select public.has_permission('settings.update')));

-- Audit
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated
  using ((select public.has_permission('audit.view')));

-- Approval workflows
drop policy if exists approval_workflows_write on public.approval_workflows;
create policy approval_workflows_write on public.approval_workflows for all to authenticated
  using ((select public.has_permission('approvals.configure')))
  with check ((select public.has_permission('approvals.configure')));

-- Approval requests / actions: read only through RLS; writes go through server actions
drop policy if exists approval_requests_select on public.approval_requests;
create policy approval_requests_select on public.approval_requests for select to authenticated using (
  requester_id = (select public.my_employee_id())
  or (select public.has_permission('approvals.act'))
);
drop policy if exists approval_requests_insert on public.approval_requests;
drop policy if exists approval_requests_update on public.approval_requests;

drop policy if exists approval_actions_select on public.approval_actions;
create policy approval_actions_select on public.approval_actions for select to authenticated using (
  (select public.has_permission('approvals.act'))
  or request_id in (select ar.id from public.approval_requests ar
                     where ar.requester_id = (select public.my_employee_id()))
);
drop policy if exists approval_actions_insert on public.approval_actions;

-- Approval delegations
drop policy if exists delegations_select on public.approval_delegations;
create policy delegations_select on public.approval_delegations for select to authenticated using (
  delegator_id = (select public.my_employee_id())
  or delegate_id = (select public.my_employee_id())
  or (select public.has_permission('approvals.configure'))
);
drop policy if exists delegations_write on public.approval_delegations;
create policy delegations_write on public.approval_delegations for all to authenticated
  using (delegator_id = (select public.my_employee_id()) or (select public.has_permission('approvals.delegate')))
  with check (delegator_id = (select public.my_employee_id()) or (select public.has_permission('approvals.delegate')));

-- Attendance (self check-in/out is done by the server; no direct self writes)
drop policy if exists attendance_own_select on public.attendance_records;
create policy attendance_own_select on public.attendance_records for select to authenticated
  using (employee_id = (select public.my_employee_id()) and (select public.has_permission('attendance.view_own')));
drop policy if exists attendance_team_select on public.attendance_records;
create policy attendance_team_select on public.attendance_records for select to authenticated
  using ((select public.has_permission('attendance.view_team')) and employee_id in (select public.my_team_ids()));
drop policy if exists attendance_all_select on public.attendance_records;
create policy attendance_all_select on public.attendance_records for select to authenticated
  using ((select public.has_permission('attendance.view_all')));
drop policy if exists attendance_self_insert on public.attendance_records;
drop policy if exists attendance_self_update on public.attendance_records;
drop policy if exists attendance_admin_write on public.attendance_records;
create policy attendance_admin_write on public.attendance_records for all to authenticated
  using ((select public.has_permission('attendance.edit')))
  with check ((select public.has_permission('attendance.edit')));

-- Leave types
drop policy if exists leave_types_write on public.leave_types;
create policy leave_types_write on public.leave_types for all to authenticated
  using ((select public.has_permission('leaves.manage_types')))
  with check ((select public.has_permission('leaves.manage_types')));

-- Leave balances
drop policy if exists leave_balances_own on public.leave_balances;
create policy leave_balances_own on public.leave_balances for select to authenticated
  using (employee_id = (select public.my_employee_id()));
drop policy if exists leave_balances_team on public.leave_balances;
create policy leave_balances_team on public.leave_balances for select to authenticated
  using ((select public.has_permission('leaves.view_team')) and employee_id in (select public.my_team_ids()));
drop policy if exists leave_balances_all on public.leave_balances;
create policy leave_balances_all on public.leave_balances for select to authenticated
  using ((select public.has_permission('leaves.view_all')));
drop policy if exists leave_balances_write on public.leave_balances;
create policy leave_balances_write on public.leave_balances for all to authenticated
  using ((select public.has_permission('leaves.manage_balances')))
  with check ((select public.has_permission('leaves.manage_balances')));

-- Leave requests (created / cancelled / decided by the server only)
drop policy if exists leave_requests_own on public.leave_requests;
create policy leave_requests_own on public.leave_requests for select to authenticated
  using (employee_id = (select public.my_employee_id()));
drop policy if exists leave_requests_team on public.leave_requests;
create policy leave_requests_team on public.leave_requests for select to authenticated
  using ((select public.has_permission('leaves.view_team')) and employee_id in (select public.my_team_ids()));
drop policy if exists leave_requests_all on public.leave_requests;
create policy leave_requests_all on public.leave_requests for select to authenticated
  using ((select public.has_permission('leaves.view_all')));
drop policy if exists leave_requests_insert on public.leave_requests;
drop policy if exists leave_requests_update on public.leave_requests;

-- Permission requests (server-only writes)
drop policy if exists perm_requests_own on public.permission_requests;
create policy perm_requests_own on public.permission_requests for select to authenticated
  using (employee_id = (select public.my_employee_id()));
drop policy if exists perm_requests_all on public.permission_requests;
create policy perm_requests_all on public.permission_requests for select to authenticated
  using ((select public.has_permission('permissions_requests.view_all')));
drop policy if exists perm_requests_insert on public.permission_requests;
drop policy if exists perm_requests_update on public.permission_requests;

-- Clients
drop policy if exists clients_select on public.clients;
create policy clients_select on public.clients for select to authenticated
  using ((select public.has_permission('clients.view')));
drop policy if exists clients_write on public.clients;
create policy clients_write on public.clients for all to authenticated
  using ((select public.has_permission('clients.manage')))
  with check ((select public.has_permission('clients.manage')));

-- Client assignments
drop policy if exists assignments_select on public.client_assignments;
create policy assignments_select on public.client_assignments for select to authenticated
  using (employee_id = (select public.my_employee_id()) or (select public.has_permission('clients.view')));
drop policy if exists assignments_write on public.client_assignments;
create policy assignments_write on public.client_assignments for all to authenticated
  using ((select public.has_permission('assignments.manage')))
  with check ((select public.has_permission('assignments.manage')));

-- Work proof
drop policy if exists workproof_own on public.work_proof_entries;
create policy workproof_own on public.work_proof_entries for select to authenticated
  using (employee_id = (select public.my_employee_id()));
drop policy if exists workproof_team on public.work_proof_entries;
create policy workproof_team on public.work_proof_entries for select to authenticated
  using ((select public.has_permission('workproof.view_team')) and employee_id in (select public.my_team_ids()));
drop policy if exists workproof_all on public.work_proof_entries;
create policy workproof_all on public.work_proof_entries for select to authenticated
  using ((select public.has_permission('workproof.view_all')));
drop policy if exists workproof_insert on public.work_proof_entries;
create policy workproof_insert on public.work_proof_entries for insert to authenticated
  with check (employee_id = (select public.my_employee_id()) and (select public.has_permission('workproof.submit')));
drop policy if exists workproof_update on public.work_proof_entries;
create policy workproof_update on public.work_proof_entries for update to authenticated
  using (employee_id = (select public.my_employee_id()) and (select public.has_permission('workproof.submit')))
  with check (employee_id = (select public.my_employee_id()));

-- Expense types
drop policy if exists expense_types_write on public.expense_types;
create policy expense_types_write on public.expense_types for all to authenticated
  using ((select public.has_permission('expenses.configure')))
  with check ((select public.has_permission('expenses.configure')));

-- Expenses (server-only writes: a direct insert could otherwise set status='approved')
drop policy if exists expenses_own on public.expenses;
create policy expenses_own on public.expenses for select to authenticated
  using (employee_id = (select public.my_employee_id()));
drop policy if exists expenses_all on public.expenses;
create policy expenses_all on public.expenses for select to authenticated
  using ((select public.has_permission('expenses.view_all')));
drop policy if exists expenses_insert on public.expenses;
drop policy if exists expenses_update on public.expenses;

-- Payroll
drop policy if exists payroll_periods_view on public.payroll_periods;
create policy payroll_periods_view on public.payroll_periods for select to authenticated
  using ((select public.has_permission('payroll.view')) or (select public.has_permission('payroll.run')));
drop policy if exists payroll_periods_write on public.payroll_periods;
create policy payroll_periods_write on public.payroll_periods for all to authenticated
  using ((select public.has_permission('payroll.run')))
  with check ((select public.has_permission('payroll.run')));
drop policy if exists payroll_entries_own on public.payroll_entries;
create policy payroll_entries_own on public.payroll_entries for select to authenticated
  using (employee_id = (select public.my_employee_id()));
drop policy if exists payroll_entries_all on public.payroll_entries;
create policy payroll_entries_all on public.payroll_entries for select to authenticated
  using ((select public.has_permission('payroll.view')));
drop policy if exists payroll_entries_write on public.payroll_entries;
create policy payroll_entries_write on public.payroll_entries for all to authenticated
  using ((select public.has_permission('payroll.run')))
  with check ((select public.has_permission('payroll.run')));

-- Notifications
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 5. Storage bucket for employee documents (private; accessed via signed URLs)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('employee-documents', 'employee-documents', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 6. Expenses can be withdrawn by the requester ('cancelled'), like leaves
--    and permission requests. The inline check constraint got the default
--    name expenses_status_check.
-- ---------------------------------------------------------------------
alter table public.expenses drop constraint if exists expenses_status_check;
alter table public.expenses add constraint expenses_status_check
  check (status in ('pending', 'approved', 'rejected', 'reimbursed', 'cancelled'));
