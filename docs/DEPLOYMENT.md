# Deployment Guide

## Prerequisites

- Node.js 18+ and npm
- A Supabase project (cloud or self-hosted)
- A Vercel account (recommended) or any Node.js hosting platform

## Environment Variables

Copy `.env.example` to `.env.local` and fill in:

| Variable                         | Required | Description                                     |
|----------------------------------|----------|-------------------------------------------------|
| `NEXT_PUBLIC_SUPABASE_URL`       | Yes      | Your Supabase project URL                       |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`  | Yes      | Supabase anonymous/public key                   |
| `SUPABASE_SERVICE_ROLE_KEY`      | Yes      | Supabase service role key (server-side only)    |
| `EMAIL_DOMAIN`                   | No       | Domain for synthetic emails (default: `users.internal`) |

**Security:** Never commit `.env.local` or expose the service role key to the client.

## Database Setup

### 1. Run Migrations

Apply the SQL migrations to your Supabase project in order:

```bash
# Using Supabase CLI
supabase db push

# Or manually via SQL Editor in Supabase Dashboard:
# 1. Run supabase/migrations/0001_core.sql
# 2. Run supabase/migrations/0002_seed.sql
```

### 2. Create Initial Admin User

After migrations, the system needs a first admin. Use the Supabase Dashboard SQL Editor:

```sql
-- Replace with your desired credentials
select create_first_admin('admin', 'your-secure-password');
```

This creates an auth user, profile, and employee record for the system administrator.

### 3. Verify RLS

Confirm Row Level Security is enabled on all tables:

```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' and rowsecurity = true;
```

All 12 tables should show `rowsecurity = true`.

## Application Deployment

### Vercel (Recommended)

1. Push the repository to GitHub
2. Import the project in Vercel
3. Add environment variables in Vercel project settings
4. Deploy — Vercel auto-detects Next.js and builds with `next build`

### Manual / Self-Hosted

```bash
# Install dependencies
npm install

# Build
npm run build

# Start production server
npm start
```

The app runs on port 3000 by default.

## Post-Deployment Checklist

- [ ] Verify login with the admin account
- [ ] Rotate the Supabase anon key if it was ever exposed in git
- [ ] Confirm all settings load correctly at `/settings`
- [ ] Create additional users and assign roles
- [ ] Set the office name and other general settings
- [ ] Review security settings (password length, lockout policy)

## Updating

### Database Migrations

New migrations are numbered sequentially (`0003_*.sql`, etc.). Apply them in order:

```bash
supabase db push
# or run the new .sql files manually in the SQL Editor
```

### Application

```bash
git pull
npm install
npm run build
npm start
```

On Vercel, pushing to the main branch triggers automatic redeployment.

## Troubleshooting

| Issue                        | Solution                                                        |
|------------------------------|-----------------------------------------------------------------|
| "Invalid login credentials"  | Check `EMAIL_DOMAIN` matches what was used during user creation |
| RLS policy errors            | Verify migrations ran in order; check `has_permission()` exists |
| Settings not updating        | Cache TTL is 60s; wait or trigger `revalidateTag("settings")`   |
| Locked out                   | Reset via SQL: `DELETE FROM login_attempts WHERE username = '...'` |
