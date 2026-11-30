import "server-only";

import { addDays, format, parseISO } from "date-fns";
import { notFound } from "next/navigation";
import { cache } from "react";

import type { ChurchContext } from "@/lib/auth/context";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { EVENT_STATUSES, EVENT_TYPES, PRIORITIES } from "@/lib/validation/event";
import { conflictsFor, findConflicts, type SchedulableEvent } from "./conflicts";
import { toEventTemplate, type EventTemplate } from "./templates";

type Enums = Database["public"]["Enums"];
type Tables = Database["public"]["Tables"];

export type EventRow = Tables["events"]["Row"];
export type RequirementRow = Tables["event_requirements"]["Row"];

export type FormOptions = {
  departments: { id: string; name: string }[];
  members: { id: string; name: string }[];
  templates: EventTemplate[];
  customTypes: { id: string; name: string; description: string | null }[];
};

const TEMPLATE_SELECT = "id, name, description, event_type, is_system, created_at, config";

export async function loadTemplates(ctx: ChurchContext): Promise<EventTemplate[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_templates")
    .select(TEMPLATE_SELECT)
    .or(`church_id.is.null,church_id.eq.${ctx.church.id}`)
    .order("is_system", { ascending: false })
    .order("name");
  if (error) throw new Error(`Templates failed to load: ${error.message}`);
  return data.map(toEventTemplate);
}

export async function loadFormOptions(ctx: ChurchContext): Promise<FormOptions> {
  const supabase = await createClient();
  const [departments, members, templates, customTypes] = await Promise.all([
    supabase.from("departments").select("id, name").eq("church_id", ctx.church.id).eq("is_active", true).order("name"),
    supabase
      .from("church_members")
      .select("user_id, profile:profiles!church_members_user_id_fkey(full_name, email)")
      .eq("church_id", ctx.church.id)
      .eq("status", "active")
      .not("user_id", "is", null),
    loadTemplates(ctx),
    supabase.from("custom_event_types").select("id, name, description").eq("church_id", ctx.church.id).order("name"),
  ]);
  if (departments.error) throw new Error(departments.error.message);
  if (members.error) throw new Error(members.error.message);
  if (customTypes.error) throw new Error(customTypes.error.message);

  return {
    departments: departments.data,
    members: members.data
      .filter((m) => m.user_id && m.profile)
      .map((m) => ({ id: m.user_id!, name: m.profile!.full_name || m.profile!.email }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    templates,
    customTypes: customTypes.data,
  };
}

// ---------------------------------------------------------------------------
// Events list
// ---------------------------------------------------------------------------

export const PAGE_SIZE = 20;

export const SORTS = {
  start_asc: { label: "Start date (soonest)", column: "start_date", ascending: true },
  start_desc: { label: "Start date (latest)", column: "start_date", ascending: false },
  name_asc: { label: "Name (A–Z)", column: "name", ascending: true },
  created_desc: { label: "Recently created", column: "created_at", ascending: false },
  attendees_desc: { label: "Largest attendance", column: "expected_attendees", ascending: false },
} as const;

export type SortKey = keyof typeof SORTS;

export const WHEN_FILTERS = { upcoming: "Upcoming & ongoing", past: "Past", all: "All dates" } as const;
export type WhenFilter = keyof typeof WHEN_FILTERS;

export type EventListParams = {
  q: string;
  status: Enums["event_status"] | "";
  type: Enums["event_type"] | "";
  priority: Enums["priority_level"] | "";
  when: WhenFilter;
  sort: SortKey;
  page: number;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const oneOf = <T extends string>(v: string, allowed: readonly T[]): T | "" =>
  (allowed as readonly string[]).includes(v) ? (v as T) : "";

export function parseListParams(raw: Record<string, string | string[] | undefined>): EventListParams {
  return {
    q: one(raw.q).trim().slice(0, 100),
    status: oneOf(one(raw.status), EVENT_STATUSES),
    type: oneOf(one(raw.type), EVENT_TYPES),
    priority: oneOf(one(raw.priority), PRIORITIES),
    when: oneOf(one(raw.when), Object.keys(WHEN_FILTERS) as WhenFilter[]) || "upcoming",
    sort: oneOf(one(raw.sort), Object.keys(SORTS) as SortKey[]) || "start_asc",
    page: Math.max(1, Math.min(10_000, Number.parseInt(one(raw.page), 10) || 1)),
  };
}

export type EventListItem = Pick<
  EventRow,
  | "id"
  | "name"
  | "event_type"
  | "custom_type_label"
  | "status"
  | "priority"
  | "start_date"
  | "end_date"
  | "start_time"
  | "location"
  | "expected_attendees"
> & { department: { name: string } | null };

export async function listEvents(ctx: ChurchContext, p: EventListParams, today: string) {
  const supabase = await createClient();
  const sort = SORTS[p.sort];
  let query = supabase
    .from("events")
    .select(
      "id, name, event_type, custom_type_label, status, priority, start_date, end_date, start_time, location, expected_attendees, department:departments!events_department_id_church_id_fkey(name)",
      { count: "exact" },
    )
    .eq("church_id", ctx.church.id);

  if (p.q) {
    const term = p.q.replace(/[%_,()\\]/g, " ").trim();
    if (term) query = query.or(`name.ilike.%${term}%,location.ilike.%${term}%,theme.ilike.%${term}%,custom_type_label.ilike.%${term}%`);
  }
  if (p.status) query = query.eq("status", p.status);
  if (p.type) query = query.eq("event_type", p.type);
  if (p.priority) query = query.eq("priority", p.priority);
  if (p.when === "upcoming") query = query.gte("end_date", today);
  if (p.when === "past") query = query.lt("end_date", today);

  const from = (p.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order(sort.column, { ascending: sort.ascending })
    .order("name")
    .range(from, from + PAGE_SIZE - 1);
  // PostgREST answers 416 when the page is past the end; show an empty page instead.
  if (error && error.code !== "PGRST103") throw new Error(`Events failed to load: ${error.message}`);
  return { events: (data ?? []) as EventListItem[], total: count ?? 0 };
}

// ---------------------------------------------------------------------------
// Single event
// ---------------------------------------------------------------------------

export type EventDetail = EventRow & {
  organizer: { full_name: string; email: string } | null;
  department: { name: string } | null;
  template: { id: string; name: string } | null;
  requirements: RequirementRow[];
};

/** Per-render cached so the workspace layout and its tab pages share one query. */
export const getEvent = cache(async (churchId: string, id: string): Promise<EventDetail> => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "*, organizer:profiles!events_organizer_id_fkey(full_name, email), department:departments!events_department_id_church_id_fkey(name), template:event_templates!events_template_id_fkey(id, name), requirements:event_requirements(*)",
    )
    .eq("id", id)
    .eq("church_id", churchId)
    .order("sort_order", { referencedTable: "event_requirements" })
    .maybeSingle();
  if (error) throw new Error(`Event failed to load: ${error.message}`);
  if (!data) notFound();
  return data as EventDetail;
});

// ---------------------------------------------------------------------------
// Scheduling and conflicts
// ---------------------------------------------------------------------------

export type CalendarEventRow = SchedulableEvent & {
  event_type: Enums["event_type"];
  custom_type_label: string | null;
  priority: Enums["priority_level"];
  status: Enums["event_status"];
  expected_attendees: number;
};

/** Active events overlapping [from, to] (one day of slack for overnight events), with their requirement keys. */
export async function loadSchedule(ctx: ChurchContext, from: string, to: string): Promise<CalendarEventRow[]> {
  const supabase = await createClient();
  const slackFrom = format(addDays(parseISO(from), -1), "yyyy-MM-dd");
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, name, event_type, custom_type_label, status, priority, start_date, end_date, start_time, end_time, location, organizer_id, expected_attendees, requirements:event_requirements(key)",
    )
    .eq("church_id", ctx.church.id)
    .neq("status", "cancelled")
    .lte("start_date", to)
    .gte("end_date", slackFrom)
    .order("start_date")
    .order("start_time", { nullsFirst: true })
    .limit(1000);
  if (error) throw new Error(`Calendar failed to load: ${error.message}`);
  return data.map(({ requirements, ...e }) => ({ ...e, resources: requirements.map((r) => r.key) }));
}

export async function eventConflicts(ctx: ChurchContext, event: EventDetail) {
  if (event.status === "cancelled") return [];
  const others = await loadSchedule(ctx, event.start_date, event.end_date);
  return conflictsFor({ ...event, resources: event.requirements.map((r) => r.key) }, others);
}

export { findConflicts };

// ---------------------------------------------------------------------------
// Overview figures
// ---------------------------------------------------------------------------

export async function loadOverview(ctx: ChurchContext, event: EventDetail, today: string) {
  const supabase = await createClient();
  const [tasks, procurement, budget, expenses, attendance, activity] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, due_date, priority, owner:profiles!tasks_owner_id_fkey(full_name)")
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id)
      .order("due_date", { nullsFirst: false }),
    supabase.from("procurement_items").select("status").eq("event_id", event.id).eq("church_id", ctx.church.id),
    supabase.from("budget_items").select("total, status").eq("event_id", event.id).eq("church_id", ctx.church.id),
    supabase.from("expenses").select("amount, approval_status").eq("event_id", event.id).eq("church_id", ctx.church.id),
    supabase
      .from("event_attendance")
      .select("session_date, adults, children, vips, guests")
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id),
    supabase
      .from("event_activities")
      .select("id, summary, created_at, actor:profiles!event_activities_actor_id_fkey(full_name)")
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  for (const r of [tasks, procurement, budget, expenses, attendance, activity]) {
    if (r.error) throw new Error(`Event overview failed to load: ${r.error.message}`);
  }

  const taskRows = tasks.data!;
  const live = taskRows.filter((t) => t.status !== "cancelled");
  const open = live.filter((t) => t.status !== "completed");
  const procRows = (procurement.data ?? []).filter((p) => p.status !== "cancelled");
  const itemsTotal = (budget.data ?? []).filter((b) => b.status !== "rejected").reduce((s, b) => s + Number(b.total ?? 0), 0);
  const contingency = Number(event.contingency_pct ?? ctx.church.defaultContingencyPct);
  const expenseRows = expenses.data ?? [];
  const sum = (rows: typeof expenseRows) => rows.reduce((s, x) => s + Number(x.amount), 0);
  const attendanceRows = attendance.data ?? [];

  return {
    tasks: {
      total: live.length,
      completed: live.length - open.length,
      overdue: open.filter((t) => t.due_date && t.due_date < today).length,
      upcoming: open.filter((t) => t.due_date).slice(0, 6),
    },
    procurement: {
      total: procRows.length,
      done: procRows.filter((p) => p.status === "purchased" || p.status === "delivered").length,
    },
    budget: {
      itemCount: (budget.data ?? []).length,
      planned: Math.round(itemsTotal * (1 + contingency / 100) * 100) / 100,
      contingencyPct: contingency,
      approved: event.approved_budget === null ? null : Number(event.approved_budget),
      actual: sum(expenseRows.filter((x) => x.approval_status === "approved")),
      pending: sum(expenseRows.filter((x) => x.approval_status === "pending")),
    },
    attendance: {
      sessions: attendanceRows.length,
      // Peak session, since the same people usually attend every day.
      peak: attendanceRows.reduce((m, a) => Math.max(m, a.adults + a.children + a.vips + a.guests), 0),
    },
    activity: activity.data ?? [],
  };
}

export type Overview = Awaited<ReturnType<typeof loadOverview>>;
