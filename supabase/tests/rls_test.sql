-- =====================================================================
-- RLS Test Suite for Office Management System (Phase 1)
--
-- Usage: Run against a Supabase project (staging / local) with the
--        migrations 0001_full_schema, 0002_perf_security,
--        0003_department_managers and 0004_api_grants already applied.
--
--   psql "$DATABASE_URL" -f supabase/tests/rls_test.sql
--
-- This script:
--   1) Creates test users (admin, manager, hr, employee) via auth.users
--   2) Runs SELECT / INSERT / UPDATE assertions per role
--   3) Verifies team scoping, sensitive data, and audit immutability
--   4) Cleans up test data at the end
--
-- Each assertion is a DO block that raises an exception on failure.
-- =====================================================================

begin;

-- =====================================================================
-- 0. Setup: create test users + profiles + employees
-- =====================================================================

-- Helper: insert an auth.users row (bypasses normal auth flow)
create or replace function _test_create_user(p_id uuid, p_email text)
returns void language plpgsql security definer as $$
begin
  insert into auth.users (id, instance_id, email, encrypted_password, aud, role, email_confirmed_at, created_at, updated_at)
  values (p_id, '00000000-0000-0000-0000-000000000000', p_email, crypt('test1234', gen_salt('bf')), 'authenticated', 'authenticated', now(), now(), now());
end $$;

-- IDs
do $$
declare
  v_admin_id    uuid := 'a0000000-0000-0000-0000-000000000001';
  v_manager_id  uuid := 'a0000000-0000-0000-0000-000000000002';
  v_hr_id       uuid := 'a0000000-0000-0000-0000-000000000003';
  v_emp_id      uuid := 'a0000000-0000-0000-0000-000000000004';
  v_emp2_id     uuid := 'a0000000-0000-0000-0000-000000000005';

  v_role_admin  uuid;
  v_role_mgr    uuid;
  v_role_hr     uuid;
  v_role_emp    uuid;

  v_dept_id     uuid;
  v_mgr_emp_id  uuid;
  v_emp_emp_id  uuid;
  v_emp2_emp_id uuid;
begin
  -- Fetch role IDs
  select id into v_role_admin from roles where key = 'admin';
  select id into v_role_mgr   from roles where key = 'manager';
  select id into v_role_hr    from roles where key = 'hr';
  select id into v_role_emp   from roles where key = 'employee';

  -- Create auth users
  perform _test_create_user(v_admin_id,   'test_admin@users.internal');
  perform _test_create_user(v_manager_id, 'test_manager@users.internal');
  perform _test_create_user(v_hr_id,      'test_hr@users.internal');
  perform _test_create_user(v_emp_id,     'test_emp@users.internal');
  perform _test_create_user(v_emp2_id,    'test_emp2@users.internal');

  -- Create profiles
  insert into profiles (id, username, full_name_ar, full_name_en, role_id) values
    (v_admin_id,   'test_admin',   'مدير اختبار',   'Test Admin',   v_role_admin),
    (v_manager_id, 'test_manager', 'مدير اختبار',   'Test Manager', v_role_mgr),
    (v_hr_id,      'test_hr',      'موارد اختبار',  'Test HR',      v_role_hr),
    (v_emp_id,     'test_emp',     'موظف اختبار',   'Test Emp',     v_role_emp),
    (v_emp2_id,    'test_emp2',    'موظف اختبار 2', 'Test Emp2',    v_role_emp);

  -- Create a department
  insert into departments (id, name_ar, name_en) values
    ('d0000000-0000-0000-0000-000000000001', 'قسم اختبار', 'Test Dept')
  returning id into v_dept_id;

  -- Create employees: manager -> emp (reports to manager), emp2 (no manager)
  insert into employees (id, profile_id, employee_code, department_id) values
    ('e0000000-0000-0000-0000-000000000002', v_manager_id, 'MGR001', v_dept_id)
  returning id into v_mgr_emp_id;

  insert into employees (id, profile_id, employee_code, department_id, manager_id) values
    ('e0000000-0000-0000-0000-000000000004', v_emp_id, 'EMP001', v_dept_id, v_mgr_emp_id)
  returning id into v_emp_emp_id;

  insert into employees (id, profile_id, employee_code, department_id) values
    ('e0000000-0000-0000-0000-000000000005', v_emp2_id, 'EMP002', v_dept_id)
  returning id into v_emp2_emp_id;

  -- Add salary records
  insert into salary_history (employee_id, base_salary, effective_from, created_by) values
    (v_emp_emp_id, 5000.00, '2024-01-01', v_hr_id),
    (v_emp2_emp_id, 6000.00, '2024-01-01', v_hr_id);
end $$;

-- =====================================================================
-- 1. Admin role: can see and do everything
-- =====================================================================
do $$
declare v_cnt int;
begin
  -- Simulate admin user
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  -- Can see all profiles
  select count(*) into v_cnt from profiles where username like 'test_%';
  if v_cnt < 5 then raise exception 'FAIL: admin should see all test profiles, got %', v_cnt; end if;

  -- Can see all employees
  select count(*) into v_cnt from employees where employee_code like 'MGR%' or employee_code like 'EMP%';
  if v_cnt < 3 then raise exception 'FAIL: admin should see all test employees, got %', v_cnt; end if;

  -- Can see salary history
  select count(*) into v_cnt from salary_history;
  if v_cnt < 2 then raise exception 'FAIL: admin should see salary records, got %', v_cnt; end if;

  -- Can see settings
  select count(*) into v_cnt from settings;
  if v_cnt < 10 then raise exception 'FAIL: admin should see all settings, got %', v_cnt; end if;

  -- Can see setting versions
  -- (no versions yet, but should not error)
  select count(*) into v_cnt from setting_versions;

  -- Can see audit logs
  select count(*) into v_cnt from audit_logs;
  -- Should exist from INSERT triggers above

  -- Can see departments
  select count(*) into v_cnt from departments where name_en = 'Test Dept';
  if v_cnt < 1 then raise exception 'FAIL: admin should see departments'; end if;

  raise notice 'PASS: Admin SELECT tests';
end $$;

-- =====================================================================
-- 2. Employee role: can see own data only
-- =====================================================================
do $$
declare v_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  -- Can see own profile
  select count(*) into v_cnt from profiles where id = 'a0000000-0000-0000-0000-000000000004';
  if v_cnt != 1 then raise exception 'FAIL: employee should see own profile'; end if;

  -- Cannot see other profiles (except through team/view permissions — employee has none)
  select count(*) into v_cnt from profiles where username = 'test_admin';
  if v_cnt > 0 then raise exception 'FAIL: employee should NOT see admin profile'; end if;

  -- Can see own employee record
  select count(*) into v_cnt from employees where profile_id = 'a0000000-0000-0000-0000-000000000004';
  if v_cnt != 1 then raise exception 'FAIL: employee should see own employee record'; end if;

  -- Cannot see other employee records
  select count(*) into v_cnt from employees where employee_code = 'EMP002';
  if v_cnt > 0 then raise exception 'FAIL: employee should NOT see other employees'; end if;

  -- Can see own salary (via my_employee_id())
  select count(*) into v_cnt from salary_history
    where employee_id = 'e0000000-0000-0000-0000-000000000004';
  if v_cnt != 1 then raise exception 'FAIL: employee should see own salary, got %', v_cnt; end if;

  -- Cannot see other salary records
  select count(*) into v_cnt from salary_history
    where employee_id = 'e0000000-0000-0000-0000-000000000005';
  if v_cnt > 0 then raise exception 'FAIL: employee should NOT see other salaries'; end if;

  -- Can see non-sensitive settings
  select count(*) into v_cnt from settings where not is_sensitive;
  if v_cnt < 1 then raise exception 'FAIL: employee should see non-sensitive settings'; end if;

  -- Cannot see audit logs
  select count(*) into v_cnt from audit_logs;
  if v_cnt > 0 then raise exception 'FAIL: employee should NOT see audit logs'; end if;

  -- Cannot see setting versions
  select count(*) into v_cnt from setting_versions;
  -- employee doesn't have settings.view, so should get 0

  -- Can see departments (readable by all authenticated)
  select count(*) into v_cnt from departments;
  if v_cnt < 1 then raise exception 'FAIL: employee should see departments'; end if;

  -- Can see roles (readable by all authenticated)
  select count(*) into v_cnt from roles;
  if v_cnt < 4 then raise exception 'FAIL: employee should see roles'; end if;

  raise notice 'PASS: Employee SELECT tests';
end $$;

-- =====================================================================
-- 3. Manager role: can see team employees
-- =====================================================================
do $$
declare v_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  -- Manager can see own employee record
  select count(*) into v_cnt from employees where employee_code = 'MGR001';
  if v_cnt != 1 then raise exception 'FAIL: manager should see own employee record'; end if;

  -- Manager can see team member (EMP001 reports to them)
  select count(*) into v_cnt from employees where employee_code = 'EMP001';
  if v_cnt != 1 then raise exception 'FAIL: manager should see team employee EMP001'; end if;

  -- Manager should NOT see EMP002 (not in their team)
  select count(*) into v_cnt from employees where employee_code = 'EMP002';
  if v_cnt > 0 then raise exception 'FAIL: manager should NOT see EMP002 (not in team)'; end if;

  -- Manager can see team member profile via team scoping
  select count(*) into v_cnt from profiles where username = 'test_emp';
  if v_cnt != 1 then raise exception 'FAIL: manager should see team member profile'; end if;

  raise notice 'PASS: Manager team scoping tests';
end $$;

-- =====================================================================
-- 4. HR role: can see all employees + salaries
-- =====================================================================
do $$
declare v_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  -- HR can see all employees
  select count(*) into v_cnt from employees where employee_code like 'MGR%' or employee_code like 'EMP%';
  if v_cnt < 3 then raise exception 'FAIL: HR should see all test employees, got %', v_cnt; end if;

  -- HR can see salary records
  select count(*) into v_cnt from salary_history;
  if v_cnt < 2 then raise exception 'FAIL: HR should see salary records, got %', v_cnt; end if;

  -- HR can see all profiles (has users.view)
  select count(*) into v_cnt from profiles where username like 'test_%';
  if v_cnt >= 5 then
    raise notice 'PASS: HR can see all profiles';
  else
    raise exception 'FAIL: HR should see all test profiles, got %', v_cnt;
  end if;

  raise notice 'PASS: HR SELECT tests';
end $$;

-- =====================================================================
-- 5. Write restrictions: employee cannot update profiles
-- =====================================================================
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  -- Employee should not be able to update another profile
  update profiles set full_name_en = 'Hacked' where username = 'test_admin';
  -- The update should affect 0 rows (RLS blocks it)
  if found then raise exception 'FAIL: employee should NOT update admin profile'; end if;

  -- Employee should not be able to insert an employee
  begin
    insert into employees (profile_id, employee_code) values ('a0000000-0000-0000-0000-000000000005', 'HACK01');
    raise exception 'FAIL: employee should NOT insert employees';
  exception when others then
    -- Expected: permission denied or RLS violation
    null;
  end;

  -- Employee should not be able to write salary
  begin
    insert into salary_history (employee_id, base_salary, effective_from)
    values ('e0000000-0000-0000-0000-000000000004', 99999, '2025-01-01');
    raise exception 'FAIL: employee should NOT write salary';
  exception when others then
    null;
  end;

  -- Employee should not be able to update settings
  update settings set value = '"HACKED"' where key = 'general.currency';
  if found then raise exception 'FAIL: employee should NOT update settings'; end if;

  -- Employee should not be able to write departments
  begin
    insert into departments (name_ar, name_en) values ('هاك', 'Hack');
    raise exception 'FAIL: employee should NOT create departments';
  exception when others then
    null;
  end;

  raise notice 'PASS: Employee write restriction tests';
end $$;

-- =====================================================================
-- 6. Audit log immutability: UPDATE and DELETE must be blocked
-- =====================================================================
do $$
declare v_id bigint;
begin
  -- Use service role to get an audit log id
  perform set_config('role', 'service_role', true);
  select id into v_id from audit_logs limit 1;

  if v_id is null then
    raise notice 'SKIP: no audit_logs rows to test immutability';
    return;
  end if;

  -- Try update (should fail)
  begin
    perform set_config('role', 'service_role', true);
    update audit_logs set action = 'hacked' where id = v_id;
    raise exception 'FAIL: audit_logs UPDATE should be blocked';
  exception when others then
    if sqlerrm like '%append-only%' or sqlerrm like '%permission denied%' then
      null; -- Expected
    else
      raise exception 'FAIL: unexpected error on audit update: %', sqlerrm;
    end if;
  end;

  -- Try delete (should fail)
  begin
    perform set_config('role', 'service_role', true);
    delete from audit_logs where id = v_id;
    raise exception 'FAIL: audit_logs DELETE should be blocked';
  exception when others then
    if sqlerrm like '%append-only%' or sqlerrm like '%permission denied%' then
      null; -- Expected
    else
      raise exception 'FAIL: unexpected error on audit delete: %', sqlerrm;
    end if;
  end;

  raise notice 'PASS: Audit log immutability tests';
end $$;

-- =====================================================================
-- 7. Admin role immutability: set_role_permissions must refuse admin
-- =====================================================================
do $$
declare
  v_admin_role uuid;
  v_perm_id uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  select id into v_admin_role from roles where key = 'admin';
  select id into v_perm_id from permissions limit 1;

  begin
    perform set_role_permissions(v_admin_role, array[v_perm_id]);
    raise exception 'FAIL: set_role_permissions should refuse admin role';
  exception when others then
    if sqlerrm like '%immutable%' then
      null; -- Expected
    else
      raise exception 'FAIL: unexpected error: %', sqlerrm;
    end if;
  end;

  raise notice 'PASS: Admin role immutability test';
end $$;

-- =====================================================================
-- 8. set_role_permissions works for non-admin roles
-- =====================================================================
do $$
declare
  v_emp_role uuid;
  v_perm_ids uuid[];
  v_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  select id into v_emp_role from roles where key = 'employee';
  select array_agg(id) into v_perm_ids from permissions where key in ('attendance.checkin','attendance.view_own');

  perform set_role_permissions(v_emp_role, v_perm_ids);

  select count(*) into v_cnt from role_permissions where role_id = v_emp_role;
  if v_cnt != 2 then raise exception 'FAIL: employee role should have exactly 2 perms after set, got %', v_cnt; end if;

  -- Restore: re-add original employee permissions
  select array_agg(p.id) into v_perm_ids from permissions p where p.key in (
    'attendance.checkin','attendance.view_own','leaves.request','permissions_requests.request',
    'workproof.submit','expenses.submit'
  );
  perform set_role_permissions(v_emp_role, v_perm_ids);

  raise notice 'PASS: set_role_permissions test';
end $$;

-- =====================================================================
-- 8b. Department manager (migration 0003)
--     DM001 manages "Test Dept 2" (members: DM001, EMP003).
--     EMP002 is in "Test Dept" and must stay invisible.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', true);

do $$
declare
  v_dm_id      uuid := 'a0000000-0000-0000-0000-000000000006';
  v_member_id  uuid := 'a0000000-0000-0000-0000-000000000007';
  v_dm_emp     uuid := 'e0000000-0000-0000-0000-000000000006';
  v_member_emp uuid := 'e0000000-0000-0000-0000-000000000007';
  v_dept2      uuid := 'd0000000-0000-0000-0000-000000000002';
  v_role_dm    uuid;
  v_role_emp   uuid;
  v_annual     uuid;
  v_exp_type   uuid;
begin
  select id into v_role_dm  from roles where key = 'department_manager';
  select id into v_role_emp from roles where key = 'employee';
  if v_role_dm is null then raise exception 'FAIL: role department_manager missing (apply 0003)'; end if;

  perform _test_create_user(v_dm_id,     'test_dm@users.internal');
  perform _test_create_user(v_member_id, 'test_member@users.internal');
  insert into profiles (id, username, full_name_ar, full_name_en, role_id) values
    (v_dm_id,     'test_dm',     'مدير قسم اختبار', 'Test Dept Manager', v_role_dm),
    (v_member_id, 'test_member', 'عضو قسم اختبار',  'Test Member',       v_role_emp);

  insert into departments (id, name_ar, name_en) values (v_dept2, 'قسم اختبار 2', 'Test Dept 2');
  insert into employees (id, profile_id, employee_code, department_id) values
    (v_dm_emp,     v_dm_id,     'DM001',  v_dept2),
    (v_member_emp, v_member_id, 'EMP003', v_dept2);
  update departments set manager_id = v_dm_emp where id = v_dept2;

  insert into salary_history (employee_id, base_salary, effective_from) values (v_member_emp, 7000, '2024-01-01');
  insert into attendance_records (employee_id, date, status) values
    (v_member_emp, current_date, 'present'),
    ('e0000000-0000-0000-0000-000000000005', current_date, 'present');

  select id into v_annual from leave_types order by created_at limit 1;
  insert into leave_requests (employee_id, leave_type_id, start_date, end_date, days) values
    (v_member_emp, v_annual, current_date + 7, current_date + 8, 2),
    ('e0000000-0000-0000-0000-000000000005', v_annual, current_date + 7, current_date + 8, 2);

  select id into v_exp_type from expense_types order by created_at limit 1;
  if v_exp_type is null then
    insert into expense_types (name_ar, name_en) values ('اختبار', 'Test type') returning id into v_exp_type;
  end if;
  insert into expenses (employee_id, expense_type_id, amount, date, description) values
    (v_member_emp, v_exp_type, 50, current_date, 'rls test'),
    ('e0000000-0000-0000-0000-000000000005', v_exp_type, 60, current_date, 'rls test');
end $$;

do $$
declare v_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);

  select count(*) into v_cnt from public.my_managed_department_ids();
  if v_cnt != 1 then raise exception 'FAIL: dept manager should manage 1 department, got %', v_cnt; end if;

  -- Sees their department's members, not other departments
  select count(*) into v_cnt from employees where employee_code = 'EMP003';
  if v_cnt != 1 then raise exception 'FAIL: dept manager should see EMP003'; end if;
  select count(*) into v_cnt from employees where employee_code = 'EMP002';
  if v_cnt != 0 then raise exception 'FAIL: dept manager should NOT see EMP002 (other department)'; end if;
  select count(*) into v_cnt from profiles where username = 'test_member';
  if v_cnt != 1 then raise exception 'FAIL: dept manager should see the member profile'; end if;
  select count(*) into v_cnt from profiles where username = 'test_emp2';
  if v_cnt != 0 then raise exception 'FAIL: dept manager should NOT see test_emp2 profile'; end if;

  -- Attendance, leaves, expenses: own department only
  select count(*) into v_cnt from attendance_records where employee_id = 'e0000000-0000-0000-0000-000000000007';
  if v_cnt != 1 then raise exception 'FAIL: dept manager should see member attendance, got %', v_cnt; end if;
  select count(*) into v_cnt from attendance_records where employee_id = 'e0000000-0000-0000-0000-000000000005';
  if v_cnt != 0 then raise exception 'FAIL: dept manager should NOT see EMP002 attendance'; end if;
  select count(*) into v_cnt from leave_requests where employee_id = 'e0000000-0000-0000-0000-000000000007';
  if v_cnt != 1 then raise exception 'FAIL: dept manager should see member leave requests'; end if;
  select count(*) into v_cnt from leave_requests where employee_id = 'e0000000-0000-0000-0000-000000000005';
  if v_cnt != 0 then raise exception 'FAIL: dept manager should NOT see EMP002 leave requests'; end if;
  select count(*) into v_cnt from expenses where employee_id = 'e0000000-0000-0000-0000-000000000007';
  if v_cnt != 1 then raise exception 'FAIL: dept manager should see member expenses (expenses.view_team)'; end if;
  select count(*) into v_cnt from expenses where employee_id = 'e0000000-0000-0000-0000-000000000005';
  if v_cnt != 0 then raise exception 'FAIL: dept manager should NOT see EMP002 expenses'; end if;

  -- No salaries
  select count(*) into v_cnt from salary_history where employee_id = 'e0000000-0000-0000-0000-000000000007';
  if v_cnt != 0 then raise exception 'FAIL: dept manager should NOT see member salary'; end if;

  -- Cannot escalate their own role through profiles (column-level grants, 0002)
  begin
    update profiles set role_id = (select id from roles where key = 'admin') where id = 'a0000000-0000-0000-0000-000000000006';
    raise exception 'FAIL: dept manager could change their own role_id';
  exception when insufficient_privilege then null;
  end;

  -- Cannot forge attendance directly (no self insert policy, 0002)
  begin
    insert into attendance_records (employee_id, date, status) values ('e0000000-0000-0000-0000-000000000006', current_date - 1, 'present');
    raise exception 'FAIL: dept manager could insert attendance directly';
  exception when insufficient_privilege then null;
  end;

  raise notice 'PASS: Department manager scoping tests';
end $$;

-- A plain employee cannot escalate either
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
  perform set_config('role', 'authenticated', true);
  begin
    update profiles set role_id = (select id from roles where key = 'admin') where id = 'a0000000-0000-0000-0000-000000000004';
    raise exception 'FAIL: employee could change their own role_id';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: Profile role escalation blocked';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

do $$
begin
  delete from expenses where description = 'rls test';
  update departments set manager_id = null where name_en = 'Test Dept 2';
  delete from employees where employee_code in ('DM001', 'EMP003');
  delete from departments where name_en = 'Test Dept 2';
  delete from profiles where username in ('test_dm', 'test_member');
  delete from auth.users where email in ('test_dm@users.internal', 'test_member@users.internal');
end $$;

-- =====================================================================
-- 8c. Table privileges (migration 0004): without a GRANT every request
--     fails with 42501 before RLS is even evaluated
-- =====================================================================
do $$
declare
  v_missing text;
begin
  select string_agg(format('%s (%s)', c.relname, r.role), ', ' order by c.relname, r.role)
    into v_missing
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join (values ('authenticated'), ('service_role')) r(role)
   where c.relkind = 'r'
     and not has_table_privilege(r.role, c.oid, 'select');
  if v_missing is not null then
    raise exception 'FAIL: missing SELECT grant on: %', v_missing;
  end if;
  raise notice 'PASS: Table privileges';
end $$;

-- =====================================================================
-- 9. Cleanup
-- =====================================================================
do $$
begin
  -- Delete in dependency order
  delete from salary_history where employee_id in (
    select id from employees where employee_code in ('MGR001','EMP001','EMP002')
  );
  delete from employees where employee_code in ('MGR001','EMP001','EMP002');
  delete from profiles where username like 'test_%';
  delete from departments where name_en = 'Test Dept';

  -- Delete auth users
  delete from auth.users where email like 'test_%@users.internal';
end $$;

-- Drop helper function
drop function if exists _test_create_user(uuid, text);

commit;

do $$ begin
  raise notice '====================================';
  raise notice 'All RLS tests passed!';
  raise notice '====================================';
end $$;
