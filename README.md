# Keyring

Operations software for property management teams. Multi-company: every table is scoped to an organization and protected by Postgres row-level security.

## Stack
- Next.js (App Router) on Vercel
- Supabase (Postgres, Auth, row-level security)

## Local setup
1. `cp .env.example .env.local` and fill in the Supabase project URL and publishable key.
2. `npm install`
3. `npm run dev`

## Database
Migrations live in `supabase/migrations/`. Migration 1 (`core_tenancy_roles_audit`) creates organizations, profiles (roles), memberships, period locks and an append-only audit log, with row-level security on every table.
