# MASTER BUILD PROMPT: Office Management System (Next.js + Supabase)

You are a senior full-stack engineer and system architect. Build a complete, production-grade **Office Management System** as a responsive web application using **Next.js (App Router, TypeScript)** and **Supabase (Postgres, Auth, Storage, RLS)**.

Work in phases (see Section 17). Before writing code for each phase, briefly state your plan. After each phase, list what was built, how to run and test it, and any assumptions you made. Do not skip ahead. Do not invent features outside this spec; if something is ambiguous, pick the most conservative default, record it in `docs/ASSUMPTIONS.md`, and keep it configurable.

---

## 1. Project Overview

An internal system for a service office (about 27 users) to manage employees, attendance, leaves, short permissions, approvals, clients and employee assignments, daily work proof, expenses and transport, payroll, and reports.

**Core philosophy: Configuration-Driven.** Business rules (leave balances, grace periods, permission limits, deduction percentages, approval chains, expense limits) must NEVER be hard-coded. They live in the database, are editable from an Admin Settings area, are versioned with effective dates, and every change is audited.

### Decisions already made (do not revisit)

| Topic | Decision |
|---|---|
| Authentication | Username + Password (no email shown to users) |
| Employee email accounts | Not required |
| Client portal | None. Clients never log in |
| Clients | Managed only by office staff, as data records |
| System roles | Admin, Manager, HR, Employee |
| Platform | Responsive web app. No native mobile app (mobile browser use) |
| Notifications | In-app now; design so Email/WhatsApp can be added later |
| Configuration | Most rules are dynamic from the Admin panel |
| Languages | Arabic (RTL) + English (LTR), Arabic default, switchable per user |

### Items pending client approval (ship with safe defaults, all editable)

Work hours and working days; attendance proof policy (photo vs GPS); base leave rules; the "20% deduction" details; payroll scope (settlement sheet vs full payroll); default approval chain; base expense types; legacy Excel import.

**Critical rule:** Automatic deductions must be **disabled by default** and must never affect payroll until an Admin explicitly enables them. Deduction rules need legal review before activation. Show a clear warning banner in the UI where deductions are configured.

---

## 2. Tech Stack and Conventions

- **Next.js** (latest stable, App Router), **TypeScript strict**, Server Components by default, Server Actions for mutations, Route Handlers only where needed (PDF generation, exports, cron endpoints).
- **Supabase**: Postgres, Auth, Storage, RLS, SQL migrations via Supabase CLI (`supabase/migrations/*.sql`), generated types (`supabase gen types`).
- **UI**: Tailwind CSS + shadcn/ui, lucide-react icons. Full RTL support (use logical properties: `ms-`, `me-`, `ps-`, `pe-`, `text-start`). Mobile-first.
- **Forms/validation**: react-hook-form + zod. Share zod schemas between client and server action.
- **Data fetching**: server-side fetching with Supabase SSR client (`@supabase/ssr`); TanStack Query only for interactive client tables where needed.
- **Tables**: TanStack Table with server-side pagination, sorting, filtering.
- **i18n**: `next-intl` with `ar` and `en` message files. No hard-coded UI strings.
- **Dates**: `date-fns` + `date-fns-tz`. Store timestamps as `timestamptz` in UTC; render in the office timezone from settings. Support Hijri display as an optional setting only if trivial; Gregorian is the default.
- **PDF**: server-side payslip PDF (e.g. `@react-pdf/renderer`) with Arabic font support (Cairo or Noto Naskh Arabic) and correct RTL shaping.
- **Exports**: CSV and XLSX (`exceljs`) for reports.
- **Testing**: Vitest for unit tests (payroll, leave, attendance calculators), Playwright for E2E, pgTAP or SQL test scripts for RLS.
- **Code quality**: ESLint, Prettier, Husky pre-commit, absolute imports, feature-based folder structure (Section 16).
- Never expose the Supabase **service role key** to the client. Use it only in server-only modules (`import "server-only"`).

---

## 3. Architecture Principles (non-negotiable)

1. **Configuration-driven**: rules read from `settings` tables at runtime. Business logic functions take a resolved config object as an argument, which keeps them pure and testable.
2. **Effective dating**: any financial or policy setting has `effective_from` (and optional `effective_to`). A calculation for a date uses the setting version active on that date.
3. **Immutable history**: closed payroll months are never recalculated by changing rules. Each payroll run stores a **snapshot** of the rules and inputs it used. Post-closing corrections are done via recorded **Adjustments** that apply to a later period or a correction entry.
4. **Audit everything sensitive**: settings changes, role/permission changes, user creation/deactivation, approvals, payroll state changes, manual attendance edits, financial entries. Store old and new values.
5. **Defense in depth for authorization**: enforce permissions in (a) Postgres RLS, (b) server actions / route handlers via a central `requirePermission()` helper, and (c) UI hiding as cosmetic only. Never rely on hidden buttons.
6. **Soft delete / deactivate** instead of hard delete for employees, clients, leave types, expense types, and anything referenced by history.
7. **Separation of concerns**: payroll/deduction logic is isolated in its own module and does not live inside attendance or leave code. It consumes their outputs.
8. **Idempotent, transactional operations**: approvals, balance changes, and payroll runs happen in a database transaction (Postgres functions/RPC) to avoid partial updates and race conditions.

---

## 4. Authentication: Username + Password on Supabase

Supabase Auth requires an email identifier, so implement username login as follows:

- Each user has a unique, lowercase `username` (3-32 chars, `[a-z0-9._-]`).
- Internally create the auth user with a synthetic email: `{username}@users.internal` (a reserved non-routable domain). Set `email_confirm: true`. Users never see or use this email.
- Login form takes `username` + `password`; the server action maps it to the synthetic email and calls `signInWithPassword`. Show generic error messages (no username enumeration).
- **User creation is Admin-only** (no public sign-up). Done in a server action using the service role: create the auth user, then insert the `profiles` row, in one flow with rollback on failure.
- Admin can: reset a user's password (set a temporary password and set `must_change_password = true`), deactivate/reactivate a user (also ban the auth user), and force logout.
- First login with a temporary password forces a password change screen.
- Password policy configurable in settings (min length default 8, require mixed characters optional).
- Rate limiting / lockout: after N failed attempts (configurable, default 5) lock for M minutes. Implement via a `login_attempts` table checked in the login server action, and log events.
- Session handled by `@supabase/ssr` cookies with a `middleware.ts` that refreshes the session and redirects unauthenticated users to `/login`. Also block deactivated users at the middleware/profile check.
- Seed script creates the initial Admin from environment variables (`INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_PASSWORD`) and forces a password change on first login.

---

## 5. Authorization: Roles and Granular Permissions

Roles: `admin`, `manager`, `hr`, `employee`. Permissions must be **editable per role** from the Admin UI, while some permissions are **locked system permissions** that cannot be removed from Admin (so Admin can never lock themselves out).

Tables:
- `roles` (id, key, name_ar, name_en, is_system)
- `permissions` (id, key, module, description_ar, description_en, is_locked)
- `role_permissions` (role_id, permission_id)
- `profiles.role_id`
- Optional `user_permission_overrides` (user_id, permission_id, granted boolean) for exceptions.

Permission keys follow `module.action`, for example:
`users.view`, `users.create`, `users.update`, `users.deactivate`, `users.reset_password`,
`roles.manage`, `settings.view`, `settings.update`, `audit.view`,
`employees.view_all`, `employees.view_team`, `employees.update`, `employees.view_salary`,
`attendance.view_own`, `attendance.view_all`, `attendance.edit`, `attendance.checkin`,
`leaves.request`, `leaves.view_all`, `leaves.manage_types`, `leaves.manage_balances`,
`permissions_requests.request`, `permissions_requests.view_all`,
`approvals.act`, `approvals.configure`, `approvals.delegate`,
`clients.view`, `clients.manage`, `assignments.manage`,
`workproof.submit`, `workproof.view_all`,
`expenses.submit`, `expenses.view_all`, `expenses.approve`, `expenses.configure`,
`payroll.view`, `payroll.run`, `payroll.approve`, `payroll.close`, `payroll.adjust`, `payroll.configure`,
`reports.view`, `reports.export`, `notifications.configure`.

Implement:
- SQL function `public.has_permission(permission_key text) returns boolean` (security definer, stable) used inside RLS policies. It resolves the current `auth.uid()` → profile → role → permissions, plus overrides.
- TypeScript helper `requirePermission(key)` for server actions/route handlers, and a `<Can permission="...">` component plus `usePermissions()` for UI.
- Seed a sensible default permission matrix per role (document it in `docs/PERMISSIONS.md`):
  - **Admin**: everything.
  - **Manager**: clients, assignments, approvals (as configured), team attendance/leaves, reports for their scope; no payroll approval by default.
  - **HR**: employees, leaves and balances, attendance review, payroll preparation; no system settings except HR-related ones.
  - **Employee**: own attendance, own requests, own payslips, own profile.
- Team scoping: `employees.manager_id` defines a reporting line. "Team" permissions restrict a Manager to their reports (and sub-reports).

---

## 6. Database Schema (Postgres)

Use snake_case, UUID primary keys (`gen_random_uuid()`), `created_at`, `updated_at` (trigger), `created_by`/`updated_by` where meaningful. Add indexes on all foreign keys and on frequent filter columns (employee_id + date, status, period). Add `CHECK` constraints and enums for statuses. Write everything as ordered migrations. **Enable RLS on every table.**

### 6.1 Identity and Organization
- `profiles` (id = auth.users.id, username unique, full_name_ar, full_name_en, role_id, is_active, must_change_password, preferred_locale, avatar_path, last_login_at)
- `employees` (id, profile_id unique nullable-FK, employee_code unique, national_id, phone, address, birth_date, hire_date, termination_date, job_title, department_id, manager_id → employees, employment_type, status, work_schedule_id, base_salary, allowances jsonb or child table, bank_name, bank_account, emergency_contact jsonb, notes)
- `departments` (id, name_ar, name_en, is_active)
- `employee_documents` (id, employee_id, doc_type, storage_path, expires_on, uploaded_by)
- `salary_history` (id, employee_id, base_salary, effective_from, reason, created_by). Salary changes create a new row and never overwrite the old one. Payroll uses the salary active on the period dates.

### 6.2 Settings (Dynamic Configuration)
- `settings` (id, `key` unique, `group` enum, `value` jsonb, `value_schema_version`, description_ar, description_en, is_sensitive)
  For simple global key/value settings (office info, currency, timezone, date format, retention).
- `setting_versions` (id, setting_key, value jsonb, effective_from, effective_to, created_by, created_at, reason) for **effective-dated** values (grace period, deduction rules, leave policy values).
- Strongly-typed config tables for structured rules (below): `work_schedules`, `leave_types`, `permission_types`, `deduction_rules`, `expense_types`, `holidays`, `approval_workflows`.
- A server-side `getResolvedConfig(date)` function returns a typed, zod-validated config object for a given date by merging active versions. All calculators consume this.

### 6.3 Attendance
- `work_schedules` (id, name, working_days int[] (0-6), start_time, end_time, break_minutes, grace_minutes_late, max_late_minutes, early_leave_grace_minutes, is_default, effective_from, effective_to)
- `holidays` (id, name_ar, name_en, date_from, date_to, is_recurring)
- `office_locations` (id, name, latitude, longitude, radius_meters, is_active)
- `attendance_records` (id, employee_id, work_date, check_in_at, check_out_at, check_in_method, check_out_method, check_in_lat, check_in_lng, check_out_lat, check_out_lng, check_in_photo_path, check_out_photo_path, location_id nullable, is_remote boolean, late_minutes, early_leave_minutes, worked_minutes, status enum (present, late, absent, on_leave, holiday, weekend, incomplete, excused), source enum (self, manual, system), notes, UNIQUE(employee_id, work_date))
- `attendance_corrections` (id, employee_id, work_date, requested_check_in, requested_check_out, reason, status, workflow_request_id)
- `attendance_edit_log` (via audit log) for manual edits by HR/Admin.
- A scheduled job (Supabase `pg_cron` or a Next.js route protected by a secret, triggered by Vercel Cron) runs end-of-day to create `absent`/`incomplete` records for employees with no check-in on working days (respecting holidays, approved leaves, weekends).

### 6.4 Leaves and Short Permissions
- `leave_types` (id, code, name_ar, name_en, is_paid, annual_quota_days numeric, allow_half_day, allow_carry_over, carry_over_max_days, min_days, max_days, requires_attachment, accrual_method enum (upfront, monthly_accrual, after_probation), new_employee_rule jsonb, count_weekends boolean, count_holidays boolean, is_active, effective_from)
- `leave_balances` (id, employee_id, leave_type_id, year, opening_balance, accrued, used, adjusted, carried_over, UNIQUE(employee_id, leave_type_id, year)). Maintain via transactional functions; also keep a ledger:
- `leave_balance_ledger` (id, employee_id, leave_type_id, year, delta numeric, reason enum (accrual, request_approved, request_cancelled, manual_adjustment, carry_over, expiry), ref_id, created_by, created_at). The balance is derived from or reconciled against the ledger.
- `leave_requests` (id, employee_id, leave_type_id, start_date, end_date, is_half_day, half_day_period, days_count numeric, reason, attachment_path, status enum (draft, pending, approved, rejected, returned, cancelled), workflow_request_id, decided_at)
- `permission_types` (id, code, name_ar, name_en, max_minutes_per_request, counts_as_late boolean, is_active)
- `permission_policies` (effective-dated: max_requests_per_month, max_total_minutes_per_month, over_limit_behavior enum (block, allow_with_approval, deduct), allow_exceptional boolean)
- `permission_requests` (id, employee_id, permission_type_id, date, from_time, to_time, minutes, reason, is_exceptional, status, workflow_request_id)

### 6.5 Approval Workflow Engine (generic)
- `approval_workflows` (id, request_type enum (leave, permission, attendance_correction, expense, advance, assignment_change, ...), name, is_active, mode enum (sequential, single_stage, any_of), allow_return_for_edit boolean, allow_delegation boolean, effective_from)
- `approval_steps` (id, workflow_id, step_order, approver_kind enum (role, specific_user, direct_manager, department_head), approver_role_id, approver_user_id, fallback_user_id, require_all boolean, condition jsonb optional, e.g. only when amount > X or days > Y)
- `approval_requests` (id, request_type, entity_id, requester_id, workflow_id, workflow_snapshot jsonb, current_step, status enum (pending, approved, rejected, returned, cancelled), created_at, completed_at)
- `approval_actions` (id, approval_request_id, step_order, actor_id, acting_for_id nullable, action enum (approve, reject, return, delegate, cancel, comment), comment, created_at)
- `approval_delegations` (id, delegator_id, delegate_id, date_from, date_to, request_types[], is_active)
- Engine behavior: when a request is submitted, resolve the active workflow, **snapshot** it, create the first pending step, notify approvers. On approve → advance or finalize; on finalize call an **entity-specific handler** (e.g. leave approved → deduct balance and mark attendance days `on_leave`). On reject → finalize rejected. On return → requester edits and resubmits (restarts from step 1 or the returning step per setting). Handle absent approvers via fallback/delegation. A user cannot approve their own request. Prevent double-acting with row locks.
- Implement transitions in Postgres RPC functions (`submit_request`, `act_on_request`) so state + side effects are atomic.

### 6.6 Clients and Assignments
- `clients` (id, code, name_ar, name_en, contact_person, phone, email, address, tax_id, responsible_employee_id, is_active, notes)
- `client_assignments` (id, client_id, employee_id, role_on_client, start_date, end_date nullable, is_primary, is_active). An employee can have multiple concurrent assignments; prevent exact duplicates with a constraint on overlapping ranges for the same (client, employee).
- Clients have **no auth identity**.

### 6.7 Daily Work Proof
- `work_proofs` (id, employee_id, work_date, client_id nullable, title, description, hours_spent numeric nullable, status enum (submitted, reviewed, rejected), reviewed_by, reviewed_at, review_note)
- `work_proof_files` (id, work_proof_id, storage_path, file_name, mime_type, size_bytes)
Employees can submit one or more proofs per day; configurable whether proof is mandatory per working day, and whether it requires a client.

### 6.8 Expenses and Transport
- `expense_categories` (id, name_ar, name_en, is_active)
- `expense_types` (id, category_id, code, name_ar, name_en, per_request_limit, monthly_limit, requires_receipt boolean, required_documents jsonb, approver_workflow_id, allow_limit_override boolean, is_active)
- `expense_requests` (id, employee_id, expense_type_id, client_id nullable, expense_date, amount numeric(14,2), currency, description, status enum (draft, pending, approved, rejected, returned, paid, cancelled), exceeds_limit boolean, override_approved_by, workflow_request_id, paid_at, payment_ref, include_in_payroll boolean)
- `expense_attachments` (id, expense_request_id, storage_path, file_name, mime_type, size_bytes)
- `transport_logs` (id, employee_id, date, from_text, to_text, client_id nullable, distance_km nullable, amount numeric, expense_request_id nullable)

### 6.9 Payroll
- `payroll_components` (id, code, name_ar, name_en, type enum (earning, deduction), kind enum (fixed, variable), calculation enum (fixed_amount, percent_of_base, percent_of_gross, per_unit), is_taxable boolean, is_active)
- `employee_recurring_components` (id, employee_id, component_id, amount_or_percent, effective_from, effective_to) for fixed allowances and fixed deductions.
- `deduction_rules` (id, code, name_ar, name_en, trigger enum (late_minutes, absence_day, unpaid_leave, permission_over_limit, early_leave, custom), threshold jsonb, calculation enum (percent_of_daily_wage, fixed_amount, per_minute, multiplier), value numeric, basis enum (base_salary, gross_salary), exclude_holidays boolean, exclude_approved_leaves boolean, is_active, **is_enabled_for_payroll boolean default false**, effective_from, effective_to, approved_by, approved_at). **A rule only affects payroll if `is_enabled_for_payroll = true` AND it has been approved by an Admin.** Seed an example "20% deduction" rule as **disabled** with a placeholder description pending client confirmation.
- `bonuses` (id, employee_id, amount, reason, period (YYYY-MM), status, approved_by)
- `advances` (id, employee_id, amount, requested_at, status (via workflow), repayment_months int, monthly_installment, remaining_balance, start_period)
- `advance_installments` (id, advance_id, period, amount, status enum (scheduled, deducted, skipped))
- `payroll_periods` (id, year, month, date_from, date_to, status enum (open, calculating, in_review, approved, closed), calculated_at, approved_by, approved_at, closed_by, closed_at, config_snapshot jsonb)
- `payroll_runs` / `payroll_entries` (id, period_id, employee_id, base_salary, working_days, present_days, absent_days, late_minutes, unpaid_leave_days, gross, total_earnings, total_deductions, net, status enum (draft, reviewed, approved), calc_details jsonb (full breakdown), manually_overridden boolean)
- `payroll_entry_lines` (id, entry_id, component_code, label_ar, label_en, type enum (earning, deduction), amount, source enum (recurring, rule, bonus, advance, expense_reimbursement, adjustment, manual), source_ref, note)
- `payroll_adjustments` (id, employee_id, period_id (target period), original_period_id nullable, amount, type, reason, status, created_by, approved_by). Used for corrections after closing.
- `payslips` (id, entry_id, pdf_path, generated_at, version)

### 6.10 Notifications, Audit, Files
- `notifications` (id, user_id, type, title_ar, title_en, body_ar, body_en, link, entity_type, entity_id, is_read, read_at, created_at). Realtime via Supabase Realtime subscription for the bell icon.
- `notification_settings` (per type: enabled, channels jsonb for future email/WhatsApp) and `user_notification_prefs`.
- `audit_logs` (id, actor_id, actor_username, action, entity_type, entity_id, old_values jsonb, new_values jsonb, diff jsonb, ip, user_agent, created_at). **Append-only**: revoke UPDATE/DELETE for all roles including the app; enforce via RLS and a trigger that raises on UPDATE/DELETE.
- Generic audit trigger function attached to sensitive tables (settings, setting_versions, roles, role_permissions, profiles, employees, salary_history, deduction_rules, payroll_*, leave_balances, leave_balance_ledger, approval_*), capturing old/new rows. Application-level audit entries for events like login, failed login, password reset, export.

### 6.11 Storage Buckets (private)
`attendance-proofs`, `work-proofs`, `expense-attachments`, `leave-attachments`, `employee-documents`, `payslips`, `avatars`. All **private**; access via signed URLs generated server-side after a permission check. Storage RLS policies restrict reads/writes by ownership/permission. Enforce max size and allowed MIME types from settings, and validate on the server too. Compress/resize attendance photos client-side before upload.

---

## 7. Row Level Security Strategy

- Default deny. Every table has RLS enabled.
- Typical patterns:
  - **Own rows**: `employee_id = (select id from employees where profile_id = auth.uid())`.
  - **Team rows**: manager sees rows where the employee's `manager_id` chain includes them (use a recursive helper `is_in_my_team(employee_id)`), only if they hold the `*.view_team` permission.
  - **All rows**: if `has_permission('<module>.view_all')`.
  - **Writes**: restricted by permission and by status (e.g. an employee can update a request only while `draft`/`returned`).
- Sensitive: `employees.base_salary`, `salary_history`, bank details, payroll tables visible only to users with `employees.view_salary` / `payroll.view` plus the employee themself for their own payslip.
- Settings tables: read for authenticated users for non-sensitive keys, write only with `settings.update`.
- `audit_logs`: insert via security definer function; select only with `audit.view`; no update/delete.
- Closed payroll periods: a trigger rejects any UPDATE/DELETE on `payroll_entries`/`payroll_entry_lines` whose period is `closed`.
- Provide an **RLS test suite** (SQL/pgTAP) that logs in as each role and asserts allowed/denied reads and writes on key tables. This is required, not optional.

---

## 8. Settings Catalog (Admin → Settings)

Build a tabbed Settings area. Each tab validates input with zod, shows current effective values, supports **scheduling a change with an effective date**, shows history of changes (who/when/old/new), and writes to the audit log.

1. **General**: office name/logo/contact, fiscal year start, currency (default configurable), timezone, default language, date format, data-retention periods, attachment rules (max size, allowed types).
2. **Attendance**: work schedules (hours, working days, weekend days), grace period, max lateness, early-leave grace, allowed check-in methods, require photo (on/off), require GPS (on/off), geofence locations and radius, allow remote check-in (on/off, per role or per employee), policy for forgotten check-in/out (auto-flag as `incomplete` / allow correction request / auto-close at end time), holidays calendar.
3. **Leaves**: CRUD for leave types with all fields in 6.4; carry-over rules; half-day; new-employee proration rules; year-start rule (calendar vs hire anniversary); annual reset job configuration.
4. **Permissions (short absences)**: types, monthly count and minutes limits, per-request max, whether counted as lateness, over-limit behavior, exceptional-request toggle.
5. **Payroll and Deductions**: components, deduction rules (with the **enable/approve gate**), bonuses, advances policy, payroll cycle day, salary basis (base vs gross) for each rule, exclusions (holidays, approved leaves), month-closing policy.
6. **Approval Workflows**: visual editor for each request type: ordered steps, approver by role/user/direct manager, fallback approver, sequential vs single-stage, allow return-for-edit, allow delegation, conditional steps (thresholds).
7. **Expenses**: categories, types, limits, required documents, approver workflow, limit-override permission.
8. **Clients and Assignments**: defaults, allow multiple clients per employee (toggle), assignment rules.
9. **Roles and Permissions**: matrix UI (roles × permissions grouped by module), locked permissions disabled with a lock icon.
10. **Notifications**: which events notify whom, channel toggles (in-app on; email/WhatsApp present but disabled and marked "future").
11. **Work Proof**: mandatory or optional, require client, allowed file types.

**Settings engine requirements:** typed accessors (`getSetting<T>(key, date?)`), in-memory/`unstable_cache` caching with tag revalidation on update, seed file with all defaults (documented), and a "Reset to default" per section (audited).

### Seed defaults (all editable, document in `docs/DEFAULTS.md`)
- Working days Sun-Thu (configurable), 09:00-17:00, grace 15 min, max late 120 min.
- Annual leave 21 days, sick leave 10 days (paid), unpaid leave (no quota), half-day allowed, carry-over off.
- Permissions: 2 per month, max 120 min each, counted as late = off.
- Deduction rules: seeded but **disabled**.
- Photo proof on, GPS off, remote check-in off.
- Default approval chain: Employee → Direct Manager → HR (for leaves); Employee → Manager → Admin (for expenses over a threshold).
- Currency from an env/default setting; timezone default `Asia/Riyadh` (configurable).

---

## 9. Feature Modules and Screens

For each module: list page (server-paginated, searchable, filterable, exportable where relevant), detail page, create/edit form, status badges, empty/loading/error states, and mobile-friendly layouts (cards instead of wide tables on small screens).

### 9.1 Auth and Profile
Login, forced password change, profile page (name, phone, language, avatar, change password), logout.

### 9.2 Dashboard (role-aware)
- **Employee**: today's attendance status with big Check-in/Check-out button, leave balances, pending requests, latest notifications, this month's late/absence summary.
- **Manager**: team attendance today, pending approvals, clients/assignments snapshot, team requests.
- **HR**: pending leave/permission requests, absent/late today, upcoming leave, payroll period status, expiring documents.
- **Admin**: system health (active users, pending approvals), recent audit events, settings change feed, payroll period status.

### 9.3 Users and Employees
- Admin: create/deactivate users, reset password, assign role. HR: manage employee records. Employee directory with filters (department, status, manager, role).
- Employee profile tabs: Personal, Employment, Salary (permission-gated, with history), Documents, Leaves, Attendance, Assignments, Audit (Admin only).
- Bulk import from Excel/CSV (template download, validation report, dry-run before commit), because legacy data may exist.

### 9.4 Attendance
- **Check-in/out flow (mobile-first)**: button → capture photo via `getUserMedia` (if required) → get geolocation (if required) → validate against geofence (if configured) → submit. The server validates everything: schedule, duplicate check-ins, server time (never trust client time), photo presence, geofence. Store both server timestamp and client-reported info.
- Calculation of late/early/worked minutes uses the resolved schedule and grace rules. Respect holidays, weekends, and approved leave/permission.
- Employee view: monthly calendar with color-coded days; per-day detail with photos.
- HR/Admin view: daily board, filters, manual edit with mandatory reason (audited), correction-request approvals.
- Handling of forgotten check-in/out per configured policy.
- Anti-abuse: rate-limit, record IP and user agent, flag impossible location jumps (optional, behind a setting).

### 9.5 Leaves
- Request form with live balance preview, working-day count calculation (excludes weekends/holidays per leave type), half-day, attachment, overlap detection (with other leaves and with existing approvals), validation against min/max and balance.
- On final approval: transactional balance deduction + ledger entry + attendance records marked `on_leave`. On cancel of an approved leave (before start or per policy): reverse atomically.
- Balance management for HR: view/adjust with mandatory reason (ledger entry). Annual job to create new-year balances and apply carry-over rules. Pro-rata for new employees per configured rule.
- Team leave calendar for managers/HR.

### 9.6 Short Permissions
Request form with type, date, time range, auto-calculated minutes, monthly usage meter ("1 of 2 used"), over-limit handling per policy (block / exceptional request with approval / deduct flag), and effect on lateness if configured.

### 9.7 Approvals Center
Unified inbox for approvers: filters by type/status/date, bulk approve for low-risk types (setting), detail drawer with full request context, comment on action, return-for-edit, delegation management (set a delegate for a date range), full action timeline on each request. Requester sees progress ("Step 2 of 3: waiting for HR").

### 9.8 Clients and Assignments
Client CRUD with activate/deactivate; assign employees with start/end dates and primary flag; view per-client team and per-employee client list; assignment history. No client login anywhere.

### 9.9 Daily Work Proof
Employee submits daily proof (text + files + optional client + hours). Manager review/approve/reject with note. Missing-proof report. Gallery/timeline per employee/client.

### 9.10 Expenses and Transport
Submit expense with type-driven required documents and limit validation (flag `exceeds_limit` and route to override approval if allowed). Workflow approval, mark as paid, optionally include as reimbursement in payroll. Transport log quick-entry. Reports by employee/client/category/month.

### 9.11 Payroll
- Period lifecycle: `open → calculating → in_review → approved → closed`.
- **Calculation (a pure, unit-tested function)** inputs: employee, period, resolved config as-of period dates, salary-history values, attendance summary, approved leaves (paid/unpaid), approved permissions, recurring components, bonuses, advance installments, approved reimbursable expenses, enabled+approved deduction rules. Output: line items with source references and a full `calc_details` explanation so every number is traceable.
- Review screen: per-employee breakdown, ability for authorized users to add manual lines/overrides (reason required, audited), highlights anomalies (net ≤ 0, large changes vs last month, missing attendance).
- Approval: separate permission from calculation (`payroll.approve`). Closing: snapshot config into `payroll_periods.config_snapshot`, lock data (DB trigger), generate payslip PDFs, notify employees.
- After close: only `payroll_adjustments` (affecting a future period or a correction line), never edits.
- Payslip PDF: bilingual-capable, office header, earnings/deductions breakdown, net, period, employee code. Employees can only see their own; stored privately, downloaded via signed URL.
- Exports: bank transfer sheet (XLSX/CSV) and payroll summary.
- **Safety:** if no deduction rule is enabled and approved, payroll computes earnings only with zero rule-based deductions, and the UI shows "Automatic deductions are OFF".

### 9.12 Reports and Dashboards
Attendance summary (by employee/department/period), lateness and absence, leave usage and balances, permission usage, approvals turnaround time, client workload/assignments, work-proof compliance, expenses by type/client/employee, payroll summary and cost, audit report. All filterable, exportable (CSV/XLSX), with print-friendly views. Charts via Recharts.

### 9.13 Audit Log Viewer
Admin-only, filter by actor/entity/action/date, diff viewer (old vs new), export. Cannot be edited or deleted.

### 9.14 Notifications
In-app bell with unread count (Realtime), list page, mark as read/all. Triggers: request submitted/approved/rejected/returned, step assigned to me, delegation set, leave balance low, document expiring, payroll closed/payslip ready, attendance anomalies. Notification dispatch is abstracted behind a `notify(userId, event, payload)` service so email/WhatsApp channels can be plugged in later without touching callers.

---

## 10. Business Logic Specifications

Write these as pure TypeScript modules in `src/lib/domain/*` with full unit tests, and mirror critical atomic operations as Postgres functions.

**Attendance calculation**
- `late_minutes = max(0, check_in - (schedule.start + grace))` only if beyond the grace period (per setting: either count from start or from end of grace; make it configurable, default: counted from schedule start once grace is exceeded).
- `early_leave_minutes` analogous.
- `worked_minutes` = check_out - check_in - break (if configured).
- Day status precedence: holiday > approved leave > weekend > record-based (present/late/incomplete) > absent.
- Approved short permission reduces lateness/early-leave if covering the time window.

**Leave day counting**
- Count calendar days or working days per leave type settings; exclude holidays/weekends where configured; half-day = 0.5; reject overlaps; validate against balance, min/max, attachment requirement, and notice period if configured.

**Leave accrual**
- Support `upfront`, `monthly_accrual`, `after_probation`. New-hire proration by remaining months per configured rule. Carry-over capped at `carry_over_max_days`. Everything recorded in the ledger.

**Short permissions**
- Count and minutes per calendar month for the employee; evaluate against active policy; apply `over_limit_behavior`.

**Deduction rules (when enabled and approved)**
- Evaluate each rule against the period's attendance summary. Basis = base or gross per rule. Daily wage = basis / configured divisor (default: 30 or actual working days; setting). Exclude holidays and approved leaves per rule flags. Output a named deduction line with reference to the rule version and the triggering days/minutes. Cap total deductions at a configurable maximum percent of salary (default off, but available) to avoid unlawful over-deduction.

**Advances**
- Monthly installment schedule created at approval; installment is deducted in the matching period; handle early payoff and skipped installments with audit.

**Rounding**
- All money as `numeric(14,2)`; rounding rule configurable (default half-up to 2 decimals). Never use JS floats for money: use integers (minor units) or a decimal library (e.g. `decimal.js`).

---

## 11. Security Requirements

- No public registration. No client access of any kind.
- All mutations validated with zod on the server; never trust client-supplied `employee_id`, `status`, or role. Derive identity from the session.
- CSRF safe (Server Actions + same-site cookies), strict security headers (CSP, X-Frame-Options, Referrer-Policy), HTTPS only.
- Storage: private buckets, signed URLs with short expiry, server-side MIME/size verification, randomized object names, no public listing.
- Rate-limit login and sensitive endpoints; log failures.
- Secrets only in env vars; `.env.example` provided; service-role key server-only.
- Sensitive-field protection: salary/bank data excluded from default selects for non-authorized roles (use views or column privileges plus RLS).
- Data retention job honoring `retention` settings; personal data export for an employee on request (Admin).
- Database backups documented; migration rollback notes included.

---

## 12. Internationalization and UX

- Arabic default with full RTL; English LTR. Language toggle per user, persisted in `profiles.preferred_locale`.
- Bilingual master data (`name_ar`, `name_en`) shown by active locale with fallback.
- Use Arabic-friendly fonts (Cairo / Tajawal / IBM Plex Sans Arabic). Display numbers in Western digits by default (setting for Arabic-Indic).
- Accessible components (labels, focus states, ARIA), toasts for results, confirmation dialogs on destructive/financial actions, optimistic UI only where safe.
- Mobile-first: bottom action bar for check-in/out, large touch targets, tables degrade to cards. Test at 360px width.
- Consistent status badges and color semantics across modules.

---

## 13. Reporting and Export Requirements

- Every report: filters, totals row, CSV and XLSX export (exports are permission-gated and audited), print stylesheet.
- XLSX exports must render Arabic correctly (UTF-8 BOM for CSV, RTL sheet view where applicable).

---

## 14. Background Jobs

Implement as secured route handlers (`/api/cron/*`, validated by a `CRON_SECRET`) or `pg_cron`:
- End-of-day attendance finalization (absent/incomplete records).
- Monthly leave accrual and annual balance rollover.
- Reminders: pending approvals older than N hours, missing work proof, expiring documents.
- Advance installment scheduling at period open.
- Retention cleanup.
All jobs idempotent, logged, and runnable manually from an Admin "Jobs" page (with last-run status).

---

## 15. Observability and Operations

- Structured server logs, error boundary pages, Sentry-ready hook (optional).
- Health endpoint `/api/health`.
- Seed scripts: roles, permissions, default settings, default workflows, demo data (behind a flag, never in production).
- Deployment guide (Vercel + Supabase), environment variables list, migration workflow, and a handover checklist in `docs/DEPLOYMENT.md`.

---

## 16. Suggested Project Structure

```
/src
  /app
    /[locale]
      /(auth)/login, change-password
      /(app)/dashboard, employees, attendance, leaves, permissions,
             approvals, clients, work-proof, expenses, payroll,
             reports, notifications, settings/*, audit, profile
    /api/cron/*, /api/health, /api/payslips/[id]
  /components/ui (shadcn), /components/shared, /components/<feature>
  /lib
    /supabase (client.ts, server.ts, admin.ts [server-only], middleware.ts)
    /auth (username mapping, session helpers)
    /permissions (has-permission, require-permission, Can)
    /settings (get-setting, resolved-config, schemas)
    /domain (attendance, leaves, permissions, payroll, deductions, advances)
    /workflow (engine client wrappers)
    /notifications (notify, channels)
    /audit (log helpers)
    /storage (signed urls, validators)
    /i18n
  /features/<module>/ (actions.ts, queries.ts, schemas.ts, components/, types.ts)
/supabase
  /migrations (ordered SQL), /seed, /tests (RLS tests)
/messages (ar.json, en.json)
/docs (ASSUMPTIONS.md, PERMISSIONS.md, DEFAULTS.md, DEPLOYMENT.md, DATA_MODEL.md)
```

---

## 17. Build Phases (execute in order; stop and report after each)

### Phase 1: Core System
Project scaffold, Tailwind/shadcn, i18n + RTL, Supabase setup and migrations, username/password auth (Section 4), roles and permissions (Section 5) with `has_permission` and RLS base, `profiles`/`employees`/`departments`, user and employee management, Settings engine foundation (General tab + versioning + caching), audit log (triggers + viewer), role-aware basic dashboard, seed scripts.
**Done when:** Admin can log in, create users and employees, edit role permissions, change a General setting with effective date, and see audited old/new values; RLS tests pass for Phase 1 tables.

### Phase 2: Attendance, Leaves, Permissions, Approvals
Schedules/holidays/locations, check-in/out with photo + GPS + server validation, attendance calendar and HR board, corrections, generic approval engine (RPC functions) with the workflow editor, leave types/balances/ledger/requests, short permissions with policies, approvals center, delegation, end-of-day and accrual jobs.
**Done when:** a leave request flows through a configured multi-step chain, deducts the balance atomically, marks attendance days, and changing the workflow in Settings changes behavior with no code change. Unit tests cover attendance, leave counting, and accrual.

### Phase 3: Business Operations
Clients, assignments (multiple per employee, dates), daily work proof (files + review), expenses and transport (types, limits, documents, workflow, override), notifications (Realtime bell + triggers).
**Done when:** each module works end to end under RLS for all four roles with permission tests.

### Phase 4: Payroll and Reporting
Components, recurring items, salary history, bonuses, advances and installments, deduction rules with enable/approve gate, payroll periods, pure calculator with traceable breakdown, review UI, approval and closing with snapshot + DB locking, adjustments, payslip PDF (Arabic), bank export, all reports, dashboards.
**Done when:** a sample month calculates correctly against hand-verified test cases (include edge cases: new hire mid-month, unpaid leave, half-day leave, rule change with effective date, advance installment, closed month immutability), and closing blocks edits.

### Phase 5: Hardening and Delivery
Functional, permission (RLS), payroll validation, responsive (360px) and RTL testing, Playwright E2E for the critical flows (login, check-in, leave request→approval, expense→approval, payroll run→close→payslip), performance pass (indexes, N+1, pagination), security review checklist, UAT script and sample data, deployment and handover docs.
**Done when:** all tests pass, the checklist in `docs/DEPLOYMENT.md` is complete, and a UAT guide exists.

---

## 18. Testing Requirements

- **Unit (Vitest)**: attendance calc, leave day counting, accrual/proration, permission-limit evaluation, deduction rule evaluation, advance schedules, payroll calculator, money rounding.
- **DB/RLS tests**: for each role, verify own/team/all visibility and write restrictions; verify audit append-only; verify closed-period lock; verify no self-approval.
- **E2E (Playwright)**: the critical flows listed in Phase 5, in both Arabic and English, desktop and mobile viewports.
- **Payroll validation fixtures**: JSON fixtures with expected outputs reviewed by a human.

---

## 19. Output Rules for You (the AI engineer)

1. Follow the phases; do not implement later-phase features early.
2. Prefer small, reviewable commits with clear messages. Each migration must be forward-safe and ordered.
3. Never hard-code business values. If you need one, add it to settings with a seed default.
4. Never put the service role key in client code or `NEXT_PUBLIC_*` variables.
5. Every server action: authenticate, authorize with `requirePermission`, validate with zod, execute transactionally, audit, notify, revalidate cache.
6. Write money logic with a decimal library; add tests before wiring it into UI.
7. Keep payroll/deduction code isolated from attendance/leave code; they communicate through typed summaries.
8. When something in this spec conflicts or is ambiguous, choose the conservative option, log it in `docs/ASSUMPTIONS.md`, and make it configurable.
9. At the end of each phase output: summary, files changed, how to run/test, known limitations, and the exact questions that still need client approval.

Begin with **Phase 1**. First output your plan (data model for Phase 1, folder structure, migration order, and any assumptions), then implement.
