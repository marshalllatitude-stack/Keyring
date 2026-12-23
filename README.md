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

Migration 2 (`record_locks_properties`) adds:
- **Permissions per object** (`app.orgs_with`), with working Manager and Field defaults.
- **Locks any table can use**: `app.guard_period('<date column>')` for closed months and `app.guard_lock()` with `lock_record` / `unlock_record` for single records.
- **Pick lists** as editable records, **owners, contacts, vendors, properties**, beds, links, appliances, parts and accounts.
- **Secrets** (door codes, account logins) in the `app` schema, which the API can't reach. Read and write them only through `reveal_access_codes`, `set_access_code`, `reveal_account` and `set_account_secrets`; every reveal is logged and values never reach the change log. Don't add a secret column to a `public` table: the audit trigger copies whole rows.

Migration 3 lets Managers see codes and logins. Migration 4 removes a duplicate foreign key. Give any pair of tables only one foreign key where possible: a second one makes the API's embedded selects ambiguous.

Migration 5 (`property_chat`) adds property chat and the bell. People's messages (`property_messages`) and Keyring's own lines (`property_events`) are separate tables shown in one feed by `property_chat()`. Everyone who can see a property can read and post, and a property lock doesn't cover chat. All writes go through functions such as `post_message`; the tables are read-only to the API. To post a new kind of event, add it to the `kind` check and call `app.post_event` from the function that does the work.

After a schema change, regenerate `src/lib/supabase/types.ts`.

Tests: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/properties.sql`, and the same for `chat.sql` (everything rolls back).
