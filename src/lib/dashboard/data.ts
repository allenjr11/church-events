import "server-only";

import { addMonths, endOfMonth, format, parseISO, startOfMonth } from "date-fns";

import type { ChurchContext } from "@/lib/auth/context";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Enums = Database["public"]["Enums"];

export type DashboardEvent = {
  id: string;
  name: string;
  event_type: Enums["event_type"];
  custom_type_label: string | null;
  status: Enums["event_status"];
  priority: Enums["priority_level"];
  start_date: string;
  end_date: string;
  location: string | null;
  expected_attendees: number;
  approved_budget: number | null;
  planned_budget: number;
  actual_spend: number;
  pending_spend: number;
  tasks_total: number;
  tasks_completed: number;
  tasks_overdue: number;
};

export type DashboardTask = {
  id: string;
  title: string;
  due_date: string;
  status: Enums["task_status"];
  priority: Enums["priority_level"];
  event_id: string | null;
  event_name: string | null;
  owner_name: string | null;
};

export type DashboardSummary = {
  range: { from: string; to: string; today: string };
  kpis: {
    events_total: number;
    upcoming_events: number;
    events_in_planning: number;
    approved_budget: number;
    planned_budget: number;
    actual_expenses: number;
    pending_expenses: number;
    remaining_budget: number;
    events_with_approved_budget: number;
    tasks_total: number;
    tasks_completed: number;
    overdue_tasks: number;
    due_next_14_days: number;
    pending_budget_approvals: number;
  };
  status_breakdown: Partial<Record<Enums["event_status"], number>>;
  upcoming_events: DashboardEvent[];
  budget_by_event: { id: string; name: string; planned: number; approved: number; actual: number }[];
  deadlines: DashboardTask[];
  overdue: DashboardTask[];
  monthly: { month: string; events: number; expenses: number }[];
  recent_activity: {
    id: string;
    action: string;
    summary: string;
    entity_type: string;
    event_id: string | null;
    created_at: string;
    actor_name: string;
  }[];
};

export type CalendarEvent = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: Enums["event_status"];
};

export async function loadDashboard(ctx: ChurchContext, from: string, to: string, today: string) {
  const supabase = await createClient();
  const calFrom = format(startOfMonth(addMonths(parseISO(today), -1)), "yyyy-MM-dd");
  const calTo = format(endOfMonth(addMonths(parseISO(today), 2)), "yyyy-MM-dd");

  const [summary, calendar] = await Promise.all([
    supabase.rpc("dashboard_summary", { p_church_id: ctx.church.id, p_from: from, p_to: to }),
    supabase
      .from("events")
      .select("id, name, start_date, end_date, status")
      .eq("church_id", ctx.church.id)
      .neq("status", "cancelled")
      .lte("start_date", calTo)
      .gte("end_date", calFrom)
      .order("start_date"),
  ]);

  if (summary.error) throw new Error(`Dashboard failed to load: ${summary.error.message}`);
  if (calendar.error) throw new Error(`Calendar failed to load: ${calendar.error.message}`);

  return {
    summary: summary.data as unknown as DashboardSummary,
    calendar: { from: calFrom, to: calTo, events: calendar.data as CalendarEvent[] },
  };
}
