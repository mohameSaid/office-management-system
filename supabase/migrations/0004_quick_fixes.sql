-- =====================================================================
-- Quick fixes: profile self-update RLS policy
-- =====================================================================

-- Allow users to update their own profile (name and locale)
-- without requiring the users.update permission.
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
