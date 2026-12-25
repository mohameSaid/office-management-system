-- =====================================================================
-- 0004 | Table privileges for the Data API roles
--
-- The tables below had no GRANT for authenticated or service_role on
-- the live project (Supabase did not add its default grants when they
-- were created). Every request on them failed before RLS ran, with
-- "42501 permission denied for table ...": department stats, check-in,
-- leaves, approvals, expenses, payroll, notifications, cron, etc.
--
-- * authenticated: what RLS allows (the policies in 0001-0003 still
--   decide which rows; tables without a write policy stay read-only).
-- * service_role: server actions and cron (bypasses RLS, not grants).
-- * anon: nothing. No policy is written for anon.
--
-- The tables are listed one by one on purpose: a blanket
-- "on all tables in schema public" would undo the column-level grants
-- on profiles (0002) and the append-only revoke on audit_logs (0001).
-- A table added by a later migration needs its own grant there.
--
-- Safe to re-run.
-- =====================================================================

grant select, insert, update, delete on table
  public.approval_workflows,
  public.approval_requests,
  public.approval_actions,
  public.approval_delegations,
  public.attendance_records,
  public.leave_types,
  public.leave_balances,
  public.leave_requests,
  public.permission_requests,
  public.clients,
  public.client_assignments,
  public.work_proof_entries,
  public.expense_types,
  public.expenses,
  public.payroll_periods,
  public.payroll_entries,
  public.notifications
to authenticated, service_role;
