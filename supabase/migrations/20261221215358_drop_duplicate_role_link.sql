-- Migration 4: memberships had two foreign keys to profiles (migration 1's and migration 2's), so
-- "memberships?select=profiles(...)" became ambiguous and the home page's query failed.
-- The migration 2 key covers the same column and also requires the same company, so the first one goes.
alter table public.memberships drop constraint memberships_profile_id_fkey;
notify pgrst, 'reload schema';
