# Church Events

Plan, budget and run church events with your whole team: events, budgets, tasks, procurement, expenses and reports for one or many churches, each isolated from the others.

Built with Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS v4, shadcn/ui, Supabase (Postgres, Auth, RLS), React Hook Form + Zod, Recharts and Lucide.

## Status

Stage 1 of 7 (foundation) is complete: auth, multi-church structure, roles and permissions enforced by row level security, the app shell and a dashboard driven by real data. Modules from later stages appear in the sidebar as disabled with their stage number. See the roadmap in the project docs for what each stage delivers.

## Local development

Requirements: Node 20+, pnpm, Docker (for the local Supabase stack).

```bash
pnpm install
pnpm db:start          # starts Postgres, Auth, Studio, Mailpit… and applies migrations + seed
cp .env.example .env.local
pnpm exec supabase status   # copy API_URL and PUBLISHABLE_KEY into .env.local
pnpm dev               # http://localhost:3000
```

Local services: Studio at http://127.0.0.1:54323, Mailpit (captures sign-up and password-reset emails) at http://127.0.0.1:54324.

### Demo data (local only)

`supabase/seed.sql` runs on `pnpm db:reset` / first `db:start` and is never pushed to a hosted project. It creates two clearly labelled demo churches with dates relative to today:

| Email | Password | Role |
| --- | --- | --- |
| `admin@demo.church-events.local` | `DemoPass123!` | Church Admin, "Demo – Grace Community Church" |
| `finance@demo.church-events.local` | `DemoPass123!` | Finance Officer, same church |
| `hope@demo.church-events.local` | `DemoPass123!` | Church Admin, "Demo – Hope Chapel" (separate tenant) |

Sample prices in the seed are demo values entered by the demo user, not estimates.

### Useful scripts

| Script | What it does |
| --- | --- |
| `pnpm db:reset` | Recreate the local database from migrations + seed |
| `pnpm db:types` | Regenerate `src/lib/supabase/database.types.ts` after a schema change |
| `pnpm test:rls` | Run the RLS smoke test (`supabase/tests/rls_smoke.sql`) against the seeded local DB |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Static checks and production build |

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase API URL. Local: `http://127.0.0.1:54321`. Hosted: `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Publishable (`sb_publishable_…`) key. Older projects may set `NEXT_PUBLIC_SUPABASE_ANON_KEY` instead |
| `NEXT_PUBLIC_SITE_URL` | yes in production | Public URL of the app, used in auth email links (e.g. `https://events.example.org`) |

No service-role or secret key is used by the app; every query runs as the signed-in user under RLS.

## Connecting a hosted Supabase project

1. Create a project at [supabase.com](https://supabase.com/dashboard) (Postgres 17).
2. Link and push the schema (migrations only, the demo seed is not pushed):
   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <project-ref>
   pnpm exec supabase db push
   ```
3. In the dashboard, **Authentication → URL Configuration**: set **Site URL** to your app URL and add `https://<your-domain>/auth/confirm` (and `http://localhost:3000/**` for local testing) to **Redirect URLs**.
4. **Authentication → Emails**: configure custom SMTP for production email volume. Email confirmation can stay on; the app handles the confirmation link at `/auth/confirm`.
5. Set the three environment variables above in your hosting provider (and in `.env.local` to develop against the hosted project).

## Architecture

- **Tenancy:** every row carries `church_id`; event child tables use composite foreign keys `(event_id, church_id)` so rows cannot point at another church's data. RLS helpers `is_church_member()` and `has_church_permission()` gate every table.
- **Roles:** per-church `roles` rows with a `permissions text[]` list (Church Admin, Pastor/Leadership, Event Organizer, Finance Officer, Department Leader, Viewer). A deferred constraint keeps at least one Church Admin per church. `profiles.is_super_admin` is a platform flag users cannot set.
- **Onboarding:** `create_church()` seeds roles, 13 departments and 18 budget categories, and makes the caller Church Admin. `invite_member()` adds existing users immediately or stores an email invitation that `claim_invitations()` accepts on sign-in.
- **Dashboard:** `dashboard_summary()` is a `security invoker` SQL function, so its aggregates are still filtered by RLS.
- **Activity log:** triggers on events, tasks, expenses, budget approvals and memberships write `event_activities`.
- **App code:** `src/proxy.ts` refreshes sessions and gates routes; `src/lib/auth/context.ts` is the data-access layer for the current user, active church and permissions; server actions in `src/lib/actions` re-validate input with the same Zod schemas as the forms.
