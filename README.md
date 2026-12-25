# Office Management System (Next.js + Supabase)

Office HR and operations app: username/password auth, roles & permissions (enforced with RLS), users & employees,
departments with department managers, attendance, leaves, permission requests, a configurable approval engine,
clients, work proof, expenses, payroll and reports. Settings are effective-dated, the audit log is append-only,
and the UI is Arabic/English with RTL. The original spec is in `docs/BUILD_PROMPT.md`.

## Setup

1. **Create a Supabase project** (supabase.com).
2. **Run the migrations**, in order, either way:
   - Supabase SQL Editor: run `supabase/migrations/0001_full_schema.sql`, then `0002_perf_security.sql`, then `0003_department_managers.sql`, then `0004_api_grants.sql`, or
   - CLI: `supabase init` (keeps existing migrations) -> `supabase link --project-ref <ref>` -> `supabase db push`

   `0002`, `0003` and `0004` are safe to re-run. Apply them to a staging project first, then run
   `supabase/tests/rls_test.sql` against it (`psql "$DATABASE_URL" -f supabase/tests/rls_test.sql`).
3. **Auth settings** (Dashboard -> Authentication):
   - Turn **off** "Allow new users to sign up" (admins create all accounts).
   - Turn **off** "Confirm email".
4. `cp .env.example .env.local` and fill in the URL, anon key and **service role key** (server only).
   Never commit real keys: `.env.example` must only hold placeholders.
   For faster sign-in checks, switch the project to asymmetric **JWT signing keys**
   (Dashboard -> Project Settings -> JWT Keys); the app then verifies sessions locally.
5. `npm install`
6. `npm run seed:admin` creates the first Admin (from `INITIAL_ADMIN_*`) with an employee record
   (`INITIAL_ADMIN_EMPLOYEE_CODE`, default `ADMIN-001`); you must change the password on first login.
   Running it again for an existing admin only adds the missing employee record.
7. `npm run dev` -> http://localhost:3000 (Turbopack). The first visit to each page compiles it in
   dev mode; judge speed with `npm run build && npm run start`.

## Department managers

Each department can have a manager (Departments -> open a department -> Edit). The manager sees
their department's members, attendance, leaves, permission requests, expenses and work proof,
gets a **My department** page with today's KPIs, and is the first approver for leave, expense
and permission requests (Admins approve when a department has no manager). See
`docs/PERMISSIONS.md` for the role and the automatic role upgrade / revert.

## How username login works

Supabase Auth needs an email, so each user gets a hidden one: `username@AUTH_EMAIL_DOMAIN`
(default `users.internal`). Users only ever type their username. If Supabase rejects that domain
on your project, set `AUTH_EMAIL_DOMAIN` to any domain-shaped value you control **before** creating users
(changing it later means existing users cannot log in).

## What is included

| Area | Status |
|---|---|
| Username/password login, lockout (configurable), forced password change | Done |
| Admin creates / deactivates users, resets passwords, creates a missing employee record | Done |
| Roles & permission matrix (Admin role locked) + `has_permission()` + RLS | Done |
| Employees (all / team / self via RLS), edit page, documents, salary history | Done |
| Departments with a manager each; department page with today's attendance and KPIs | Done |
| Settings: General + Security + module settings, effective dates, scheduled changes, history | Done |
| Audit log: DB triggers (old/new/diff) + app events, append-only, viewer with entity filter | Done |
| Attendance: check-in/out (photo, GPS, remote as configured), log with edits, auto-absent cron | Done |
| Leaves: requests, withdraw, types, yearly balances (initialize / adjust), team view | Done |
| Permission requests: requests, withdraw, team view | Done |
| Approvals: department-manager-first workflows, workflow editor, delegations, notifications | Done |
| Clients: create / edit / activate, employee assignments | Done |
| Work proof, expenses (types, review, withdraw) | Done |
| Payroll: run, adjust, approve, close; employee pay slips ("My payslips") | Done |
| Reports with department filter and CSV export (`reports.export`) | Done |
| RLS SQL test suite (`supabase/tests/rls_test.sql`) | Done |
| Arabic (RTL) + English, per-user language | Done |
| Custom role creation, per-user permission override UI | Not yet |

## Scripts

`npm run dev | build | typecheck | test | seed:admin`

## Security notes

- The service-role key is used only in `src/lib/supabase/admin.ts` (`server-only`).
- Mutations that should be audited by DB triggers use the session client so `auth.uid()` is recorded.
- Permissions are checked in server actions (`requirePermission`) **and** by RLS. Hiding menu items is cosmetic.
- Automatic payroll deductions are OFF by default (`payroll.automatic_deductions_enabled = false`).
