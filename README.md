# Church Events

Plan, budget and run church events with your whole team: events, budgets, tasks, procurement, expenses and reports for one or many churches, each isolated from the others.

Built with Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS v4, shadcn/ui, Supabase (Postgres, Auth, RLS), React Hook Form + Zod, Recharts and Lucide.

## Status

Stages 1–3 of 7 are complete. Modules and event tabs from later stages appear disabled with their stage number. See the roadmap in the project docs for what each stage delivers.

- **Stage 1 – foundation:** auth, multi-church structure, roles and permissions enforced by row level security, the app shell and a dashboard driven by real data.
- **Stage 2 – events:** a three-step event wizard (details → requirements → assumptions & review) with calculated quantities and live calendar-clash checks; the event workspace (Overview, Plan and Attendance tabs; later tabs disabled); built-in and custom event types; 12 ready-made templates plus "save event as template"; and a calendar with month, week, day and list views that flags events sharing a venue, equipment or organizer.
- **Stage 3 – budgets:** the event Budget tab (items grouped by reorderable categories, line totals, subtotal, contingency and grand total, approved budget, spending and remaining), smart quantities from attendance (meals, water, soft drinks, tea, chairs, transport with fuel and drivers, accommodation, fuel) with the calculation written on each line, a price catalog with suppliers and stale-price alerts, an approval workflow (request → approve/reject with reason, withdraw, lock while pending, no self-approval by default), the Budgets overview, church budget categories and template categories applied to new events. Prices are never invented: every line is either unpriced, entered by a user, a labelled estimate or taken from the catalog.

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

Sample prices in the seed are demo values entered by the demo user, not estimates. Grace Community Church has eight events, including a "Choir Rehearsal Weekend" that deliberately clashes with the "Youth Conference" (same venue, sound system and organizer) and an event with a custom type. The Youth Conference budget is awaiting approval (one of its catalog prices is deliberately stale) and the Annual Thanksgiving Service has a draft budget with an unpriced item.

### Useful scripts

| Script | What it does |
| --- | --- |
| `pnpm db:reset` | Recreate the local database from migrations + seed |
| `pnpm db:types` | Regenerate `src/lib/supabase/database.types.ts` after a schema change |
| `pnpm test:rls` | Run the RLS smoke test (`supabase/tests/rls_smoke.sql`) against the seeded local DB |
| `pnpm test` | Unit tests (Vitest) for quantity calculations, clash detection, calendar layout, templates, risks, budget calculators, totals and price alerts |
| `pnpm test:e2e` | Playwright end-to-end tests against the seeded local DB. Starts `pnpm start` on port 3000 unless a server is already running there (run `pnpm build` first), or set `E2E_BASE_URL`. `E2E_VIDEO=1` records videos with a visible cursor into `test-results/` |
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
- **Activity log:** triggers on events, tasks, expenses, budget approvals and memberships write `event_activities`; reschedules, edits, deletions and new church templates are logged too.
- **Events:** `save_event()` (`security invoker`) creates or updates an event with its requirements in one transaction, checks the organizer and template belong to the church, and records new custom type names in `custom_event_types`. Templates live in `event_templates.config` (defaults, requirement keys, per-person assumptions, departments, budget categories and a relative task timeline); system templates have no `church_id` and cannot be edited.
- **Quantities and clashes:** `src/lib/events/assumptions.ts` turns attendance and per-person assumptions into quantities with a written explanation; `src/lib/events/conflicts.ts` finds overlapping events (daily time windows, multi-day and overnight events) and flags shared venues, shared equipment and organizers.
- **Budgets:** `budget_items` keep a nullable `unit_price` with its `price_source`, `priced_at`, the calculator used and its inputs and explanation; `event_budget_categories` holds each event's category order. Triggers enforce the workflow: `request_budget_approval()` totals the priced items plus contingency server-side and refuses unpriced budgets; while a request is pending the budget is locked; `decide_budget_approval()` needs `budgets.approve`, blocks self-approval unless the church allows it, sets the event's approved budget and notifies the requester. Editing an approved item's quantity, price or category returns it to draft. Calculators in `src/lib/budget/calculators.ts` run in the browser for the preview and again on the server when lines are saved, and catalog prices are re-read on the server.
- **App code:** `src/proxy.ts` refreshes sessions and gates routes; `src/lib/auth/context.ts` is the data-access layer for the current user, active church and permissions; server actions in `src/lib/actions` re-validate input with the same Zod schemas as the forms.
