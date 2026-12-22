# Office Management System (Next.js + Supabase)

Phase 1 foundation: username/password auth, roles & permissions (with RLS), users & employees,
dynamic settings (effective-dated), append-only audit log, Arabic/English with RTL.
The full spec for every later phase is in `docs/BUILD_PROMPT.md`.

## Setup

1. **Create a Supabase project** (supabase.com).
2. **Run the migrations**, in order, either way:
   - Supabase SQL Editor: paste `supabase/migrations/0001_core.sql`, then `0002_seed.sql`, or
   - CLI: `supabase init` (keeps existing migrations) -> `supabase link --project-ref <ref>` -> `supabase db push`
3. **Auth settings** (Dashboard -> Authentication):
   - Turn **off** "Allow new users to sign up" (admins create all accounts).
   - Turn **off** "Confirm email".
4. `cp .env.example .env.local` and fill in the URL, anon key and **service role key** (server only).
5. `npm install`
6. `npm run seed:admin` creates the first Admin (from `INITIAL_ADMIN_*`); you must change the password on first login.
7. `npm run dev` -> http://localhost:3000

## How username login works

Supabase Auth needs an email, so each user gets a hidden one: `username@AUTH_EMAIL_DOMAIN`
(default `users.internal`). Users only ever type their username. If Supabase rejects that domain
on your project, set `AUTH_EMAIL_DOMAIN` to any domain-shaped value you control **before** creating users
(changing it later means existing users cannot log in).

## What is included (Phase 1)

| Area | Status |
|---|---|
| Username/password login, lockout (configurable), forced password change | Done |
| Admin creates / deactivates users, resets passwords | Done |
| Roles & permission matrix (Admin role locked) + `has_permission()` + RLS | Done |
| Employees list (all / team / self via RLS) and creation with the user | Done |
| Settings: General + Security, effective dates, scheduled changes, history | Done |
| Audit log: DB triggers (old/new/diff) + app events, append-only, viewer | Done |
| Arabic (RTL) + English, per-user language | Done |
| Employee edit page, documents, salary history UI, departments UI | TODO (Phase 1 polish) |
| RLS SQL test suite (`supabase/tests`) | TODO |
| Attendance, leaves, permissions, approvals engine | Phase 2 |
| Clients, work proof, expenses, notifications | Phase 3 |
| Payroll, deductions, payslips, reports | Phase 4 |

Continue by giving `docs/BUILD_PROMPT.md` to your coding agent and telling it: *"Phase 1 is scaffolded; finish the Phase 1 TODOs, then start Phase 2."*

## Scripts

`npm run dev | build | typecheck | test | seed:admin`

## Security notes

- The service-role key is used only in `src/lib/supabase/admin.ts` (`server-only`).
- Mutations that should be audited by DB triggers use the session client so `auth.uid()` is recorded.
- Permissions are checked in server actions (`requirePermission`) **and** by RLS. Hiding menu items is cosmetic.
- Automatic payroll deductions are OFF by default (`payroll.automatic_deductions_enabled = false`).
