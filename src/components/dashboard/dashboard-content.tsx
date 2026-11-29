import { formatDistanceToNowStrict, parseISO } from "date-fns";
import {
  AlarmClock,
  CalendarClock,
  CalendarDays,
  CircleAlert,
  ClipboardList,
  History,
  Landmark,
  MapPin,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";

import { PageHeader, EmptyState } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { getChurchContext } from "@/lib/auth/context";
import { loadDashboard, type DashboardTask } from "@/lib/dashboard/data";
import { resolveRange } from "@/lib/dashboard/range";
import {
  countdownLabel,
  formatDateRange,
  formatMoney,
  formatNumber,
  formatShortDate,
  initials,
  todayIn,
} from "@/lib/format";
import { EVENT_STATUS, eventTypeLabel, PRIORITY_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { BudgetChart, MonthlyChart } from "./charts";
import { DashboardToasts } from "./dashboard-toasts";
import { EventCalendar } from "./event-calendar";
import { KpiCard } from "./kpi-card";
import { RangeFilter } from "./range-filter";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export async function DashboardContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await getChurchContext();
  const params = await searchParams;
  const today = todayIn(ctx.church.timezone);
  const range = resolveRange(params, today);
  const { summary, calendar } = await loadDashboard(ctx, range.from, range.to, today);
  const { kpis } = summary;
  const money = (n: number) => formatMoney(n, ctx.church.currency);
  const taskPct = pct(kpis.tasks_completed, kpis.tasks_total);
  const spentPct = pct(kpis.approved_budget - kpis.remaining_budget, kpis.approved_budget);
  const firstName = ctx.user.fullName.split(" ")[0];

  return (
    <>
      <DashboardToasts welcome={params.welcome === "1"} passwordUpdated={params.passwordUpdated === "1"} />
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={`Here is how ${ctx.church.name} is tracking.`}
        actions={<RangeFilter range={range} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Upcoming events"
          icon={CalendarDays}
          value={formatNumber(kpis.upcoming_events)}
          detail={`${kpis.events_in_planning} still in planning · ${kpis.events_total} in range`}
        />
        <KpiCard
          label="Approved budgets"
          icon={Landmark}
          value={money(kpis.approved_budget)}
          detail={
            kpis.pending_budget_approvals
              ? `${kpis.events_with_approved_budget} events approved · ${kpis.pending_budget_approvals} awaiting approval`
              : `${kpis.events_with_approved_budget} events with an approved budget`
          }
        />
        <KpiCard
          label="Actual expenses"
          icon={Receipt}
          value={money(kpis.actual_expenses)}
          detail={kpis.pending_expenses ? `+ ${money(kpis.pending_expenses)} pending approval` : "Approved expenses only"}
        />
        <KpiCard
          label="Remaining budget"
          icon={Wallet}
          tone={kpis.remaining_budget < 0 ? "danger" : "default"}
          value={money(kpis.remaining_budget)}
          detail={
            kpis.approved_budget > 0
              ? `${spentPct}% spent on events with an approved budget`
              : "No approved budgets in this range yet"
          }
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Budget vs actual</CardTitle>
            <CardDescription>Planned (budget items + contingency), approved and spent, per event</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.budget_by_event.length ? (
              <BudgetChart data={summary.budget_by_event} currency={ctx.church.currency} />
            ) : (
              <EmptyState
                icon={<Wallet className="size-5" />}
                title="No budgets in this range"
                description="Budgets appear here once events in this period have budget items, approvals or expenses."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Task progress</CardTitle>
            <CardDescription>Tasks for events in this range</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="font-heading text-3xl font-semibold tabular-nums">{taskPct}%</span>
                <span className="text-xs text-muted-foreground">
                  {kpis.tasks_completed} of {kpis.tasks_total} complete
                </span>
              </div>
              <Progress value={taskPct} className="h-2" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <MiniStat
                icon={CircleAlert}
                label="Overdue"
                value={kpis.overdue_tasks}
                tone={kpis.overdue_tasks ? "danger" : "default"}
              />
              <MiniStat icon={AlarmClock} label="Due in 14 days" value={kpis.due_next_14_days} />
            </div>
            <StatusBreakdown breakdown={summary.status_breakdown} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Upcoming events</CardTitle>
            <CardDescription>Next events in this range, with budget and task progress</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.upcoming_events.length ? (
              <ul className="divide-y">
                {summary.upcoming_events.map((e) => {
                  const status = EVENT_STATUS[e.status];
                  const budget = e.approved_budget ?? e.planned_budget;
                  return (
                    <li key={e.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-medium text-foreground">{e.name}</p>
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </div>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{eventTypeLabel(e.event_type, e.custom_type_label)}</span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3" />
                            {formatDateRange(e.start_date, e.end_date)}
                            <span className="font-medium text-foreground/80">
                              ({countdownLabel(e.start_date, e.end_date, summary.range.today)})
                            </span>
                          </span>
                          {e.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {e.location}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" />
                            {formatNumber(e.expected_attendees)}
                          </span>
                        </p>
                      </div>
                      <ProgressLine
                        label={e.approved_budget != null ? "Spent of approved" : "Spent of planned"}
                        value={pct(e.actual_spend, budget)}
                        caption={budget > 0 ? `${money(e.actual_spend)} / ${money(budget)}` : "No budget yet"}
                        danger={budget > 0 && e.actual_spend > budget}
                      />
                      <ProgressLine
                        label="Tasks"
                        value={pct(e.tasks_completed, e.tasks_total)}
                        caption={
                          e.tasks_total
                            ? `${e.tasks_completed}/${e.tasks_total} done${e.tasks_overdue ? ` · ${e.tasks_overdue} overdue` : ""}`
                            : "No tasks yet"
                        }
                        danger={e.tasks_overdue > 0}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon={<CalendarDays className="size-5" />}
                title="No upcoming events in this range"
                description="Events will appear here as they are planned. The event wizard arrives in roadmap stage 2."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Calendar</CardTitle>
            <CardDescription>Days with events are marked</CardDescription>
          </CardHeader>
          <CardContent>
            <EventCalendar events={calendar.events} from={calendar.from} to={calendar.to} today={summary.range.today} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Deadlines</CardTitle>
            <CardDescription>Overdue tasks and tasks due in the next 14 days</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.overdue.length || summary.deadlines.length ? (
              <ul className="space-y-1">
                {summary.overdue.map((t) => (
                  <TaskRow key={t.id} task={t} today={summary.range.today} overdue />
                ))}
                {summary.deadlines.map((t) => (
                  <TaskRow key={t.id} task={t} today={summary.range.today} />
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<ClipboardList className="size-5" />}
                title="Nothing due soon"
                description="Open tasks with due dates in the next two weeks will show up here."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Latest changes across the church workspace</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.recent_activity.length ? (
              <ul className="space-y-4">
                {summary.recent_activity.map((a) => (
                  <li key={a.id} className="flex gap-3">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-[0.7rem] font-semibold text-accent-foreground">
                      {initials(a.actor_name)}
                    </span>
                    <div className="min-w-0 text-sm">
                      <p className="text-foreground/90">
                        <span className="font-medium text-foreground">{a.actor_name}</span> {a.summary}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNowStrict(parseISO(a.created_at), { addSuffix: true })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<History className="size-5" />}
                title="No activity yet"
                description="Changes to events, tasks, budgets, expenses and members are logged here automatically."
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Monthly overview</CardTitle>
          <CardDescription>Events held and approved expenses per month</CardDescription>
        </CardHeader>
        <CardContent>
          {summary.monthly.some((m) => m.events > 0 || m.expenses > 0) ? (
            <MonthlyChart data={summary.monthly} currency={ctx.church.currency} />
          ) : (
            <EmptyState
              icon={<CalendarDays className="size-5" />}
              title="No monthly history yet"
              description="Monthly event counts and approved spending build up here over time."
            />
          )}
        </CardContent>
      </Card>
    </>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: typeof CircleAlert;
  label: string;
  value: number;
  tone?: "default" | "danger";
}) {
  return (
    <div className={cn("rounded-lg border p-3", tone === "danger" ? "border-destructive/20 bg-danger-soft" : "bg-muted/40")}>
      <p className={cn("flex items-center gap-1.5 text-xs", tone === "danger" ? "text-destructive" : "text-muted-foreground")}>
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className={cn("mt-1 font-heading text-xl font-semibold tabular-nums", tone === "danger" && "text-destructive")}>
        {value}
      </p>
    </div>
  );
}

function StatusBreakdown({ breakdown }: { breakdown: Record<string, number | undefined> }) {
  const entries = (Object.keys(EVENT_STATUS) as (keyof typeof EVENT_STATUS)[])
    .map((key) => [key, breakdown[key] ?? 0] as const)
    .filter(([, n]) => n > 0);
  if (!entries.length) return null;
  return (
    <div className="space-y-2 border-t pt-4">
      <p className="text-xs font-medium text-muted-foreground">Events by status</p>
      <div className="flex flex-wrap gap-1.5">
        {entries.map(([key, n]) => (
          <Badge key={key} variant={EVENT_STATUS[key].variant}>
            {EVENT_STATUS[key].label} · {n}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function ProgressLine({ label, value, caption, danger }: { label: string; value: number; caption: string; danger?: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("font-medium tabular-nums", danger && "text-destructive")}>{value}%</span>
      </div>
      <Progress value={Math.min(value, 100)} className={cn("h-1.5", danger && "[&>[data-slot=progress-indicator]]:bg-destructive")} />
      <p className={cn("text-xs text-muted-foreground", danger && "text-destructive")}>{caption}</p>
    </div>
  );
}

function TaskRow({ task, today, overdue = false }: { task: DashboardTask; today: string; overdue?: boolean }) {
  const days = Math.round((parseISO(task.due_date).getTime() - parseISO(today).getTime()) / 86_400_000);
  const due = overdue
    ? `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} overdue`
    : days === 0
      ? "Due today"
      : days === 1
        ? "Due tomorrow"
        : `Due ${formatShortDate(task.due_date)}`;
  return (
    <li className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
      <span className={cn("size-2 shrink-0 rounded-full", overdue ? "bg-destructive" : "bg-primary/60")} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{task.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[task.event_name, task.owner_name].filter(Boolean).join(" · ") || "Unassigned"}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={cn("text-xs font-medium", overdue ? "text-destructive" : "text-foreground/80")}>{due}</span>
        {(task.priority === "high" || task.priority === "critical") && (
          <Badge variant={task.priority === "critical" ? "danger" : "warning"}>{PRIORITY_LABELS[task.priority]}</Badge>
        )}
      </div>
    </li>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="mb-6 flex items-end justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="hidden h-9 w-96 rounded-xl sm:block" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[118px] rounded-xl" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-xl xl:col-span-2" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}
