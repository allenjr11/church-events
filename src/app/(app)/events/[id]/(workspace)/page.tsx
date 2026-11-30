import { differenceInCalendarDays, formatDistanceToNowStrict, parseISO } from "date-fns";
import {
  CalendarClock,
  ClipboardList,
  History,
  ListChecks,
  ShieldAlert,
  ShoppingCart,
  Timer,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { ConflictList } from "@/components/events/conflict-list";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { getChurchContext } from "@/lib/auth/context";
import { defaultAssumptions, plannedAttendance, readAssumptions } from "@/lib/events/assumptions";
import { eventConflicts, getEvent, loadOverview } from "@/lib/events/data";
import { eventRisks } from "@/lib/events/risks";
import { REQUIREMENT_BY_KEY } from "@/lib/events/requirements";
import { formatMoney, formatNumber, formatShortDate, todayIn } from "@/lib/format";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default function EventOverviewPage({ params }: PageProps<"/events/[id]">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getChurchContext();
  const { id } = await params;
  const event = await getEvent(ctx.church.id, id);
  const today = todayIn(ctx.church.timezone);
  const [o, conflicts] = await Promise.all([loadOverview(ctx, event, today), eventConflicts(ctx, event)]);
  const money = (n: number) => formatMoney(n, event.currency ?? ctx.church.currency);

  const assumptions = readAssumptions(event.assumptions, defaultAssumptions(ctx.church));
  const planned = plannedAttendance(
    { expectedAttendees: event.expected_attendees, invitedGuests: event.invited_guests, vipCount: event.vip_count, speakersCount: event.speakers_count, days: event.duration_days ?? 1 },
    assumptions,
  );
  const daysToStart = differenceInCalendarDays(parseISO(event.start_date), parseISO(today));
  const running = daysToStart <= 0 && event.end_date >= today;
  const risks = eventRisks({
    status: event.status,
    startDate: event.start_date,
    endDate: event.end_date,
    today,
    location: event.location,
    organizerId: event.organizer_id,
    expectedAttendees: event.expected_attendees,
    invitedGuests: event.invited_guests,
    requirementsCount: event.requirements.length,
    approvedBudget: o.budget.approved,
    actualSpend: o.budget.actual,
    pendingSpend: o.budget.pending,
    overdueTasks: o.tasks.overdue,
    formatMoney: money,
  });
  const warnings = conflicts.filter((c) => c.severity === "warning");

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Countdown"
          icon={Timer}
          value={
            event.status === "cancelled"
              ? "Cancelled"
              : running
                ? "Happening now"
                : daysToStart > 0
                  ? `${formatNumber(daysToStart)} day${daysToStart === 1 ? "" : "s"}`
                  : "Finished"
          }
          detail={
            daysToStart > 0
              ? `until ${formatShortDate(event.start_date)} · ${event.duration_days} day${event.duration_days === 1 ? "" : "s"} long`
              : `${event.duration_days} day${event.duration_days === 1 ? "" : "s"} long`
          }
        />
        <KpiCard
          label="Attendance"
          icon={Users}
          value={formatNumber(event.expected_attendees + event.invited_guests)}
          detail={
            o.attendance.sessions
              ? `Recorded peak ${formatNumber(o.attendance.peak)} over ${o.attendance.sessions} session${o.attendance.sessions === 1 ? "" : "s"}`
              : `Planning for ${formatNumber(planned)} with ${formatNumber(assumptions.extraAttendancePct)}% extra`
          }
        />
        <KpiCard
          label="Budget"
          icon={Wallet}
          tone={o.budget.approved !== null && o.budget.actual > o.budget.approved ? "danger" : "default"}
          value={o.budget.approved !== null ? money(o.budget.approved) : "Not approved"}
          detail={
            o.budget.approved !== null
              ? `${money(o.budget.actual)} spent · ${money(Math.max(o.budget.approved - o.budget.actual, 0))} left`
              : o.budget.itemCount
                ? `${money(o.budget.planned)} planned incl. ${formatNumber(o.budget.contingencyPct)}% contingency`
                : "Budget items arrive with the budget module (stage 3)"
          }
        />
        <KpiCard
          label="Tasks"
          icon={ListChecks}
          tone={o.tasks.overdue ? "warning" : "default"}
          value={o.tasks.total ? `${pct(o.tasks.completed, o.tasks.total)}%` : "No tasks"}
          detail={
            o.tasks.total
              ? `${o.tasks.completed} of ${o.tasks.total} done${o.tasks.overdue ? ` · ${o.tasks.overdue} overdue` : ""}`
              : "Task planning arrives in stage 4"
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="grid content-start gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>About this event</CardTitle>
              {event.description && <CardDescription className="whitespace-pre-line">{event.description}</CardDescription>}
            </CardHeader>
            <CardContent className="grid gap-5">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  ["Expected", event.expected_attendees],
                  ["Invited guests", event.invited_guests],
                  ["Children", event.children_count],
                  ["VIPs", event.vip_count],
                  ["Speakers", event.speakers_count],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-muted/50 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-heading text-lg font-semibold tabular-nums">{formatNumber(Number(value))}</dd>
                  </div>
                ))}
              </dl>
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Requirements</p>
                  <Link href={`/events/${event.id}/plan`} className="text-xs font-medium text-primary hover:underline">
                    View plan
                  </Link>
                </div>
                {event.requirements.length ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {event.requirements.map((r) => {
                      const Icon = REQUIREMENT_BY_KEY.get(r.key)?.icon;
                      return (
                        <li key={r.id} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs">
                          {Icon && <Icon className="size-3.5 text-primary" />}
                          {r.label}
                          {r.quantity !== null && (
                            <span className="text-muted-foreground">
                              {formatNumber(Number(r.quantity))} {r.unit}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No requirements listed yet.</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-4 text-primary" /> Upcoming deadlines
              </CardTitle>
            </CardHeader>
            <CardContent>
              {o.tasks.upcoming.length ? (
                <ul className="divide-y">
                  {o.tasks.upcoming.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{t.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {TASK_STATUS_LABELS[t.status]}
                          {t.owner?.full_name ? ` · ${t.owner.full_name}` : ""}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 text-xs font-medium tabular-nums",
                          t.due_date! < today ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {t.due_date! < today ? "Overdue · " : ""}
                        {formatShortDate(t.due_date!)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No open tasks with due dates. Tasks and the auto-generated timeline arrive in stage 4.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="size-4 text-primary" /> Risks & warnings
              </CardTitle>
              <CardDescription>
                {risks.length + conflicts.length
                  ? `${risks.length + warnings.length} to review`
                  : "Nothing needs attention right now."}
              </CardDescription>
            </CardHeader>
            {(risks.length > 0 || conflicts.length > 0) && (
              <CardContent className="grid gap-3" data-testid="event-risks">
                <ConflictList conflicts={conflicts} selfId={event.id} />
                {risks.length > 0 && (
                  <ul className="grid gap-2">
                    {risks.map((r) => (
                      <li key={r.title} className="flex items-start gap-2.5 text-sm">
                        <span
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            r.severity === "high" ? "bg-destructive" : r.severity === "medium" ? "bg-warning" : "bg-muted-foreground/40",
                          )}
                        />
                        <span>
                          <span className="font-medium">{r.title}</span>
                          <span className="block text-xs text-muted-foreground">{r.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="size-4 text-primary" /> Procurement
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {o.procurement.total ? (
                <>
                  <div className="flex justify-between text-sm">
                    <span>
                      {o.procurement.done} of {o.procurement.total} items purchased
                    </span>
                    <span className="font-medium">{pct(o.procurement.done, o.procurement.total)}%</span>
                  </div>
                  <Progress value={pct(o.procurement.done, o.procurement.total)} />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No procurement items yet. The procurement list arrives in stage 5.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4 text-primary" /> Recent activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {o.activity.length ? (
                <ul className="grid gap-3">
                  {o.activity.map((a) => (
                    <li key={a.id} className="text-sm">
                      <span className="font-medium">{a.actor?.full_name || "System"}</span> {a.summary}
                      <span className="block text-xs text-muted-foreground">
                        {formatDistanceToNowStrict(parseISO(a.created_at), { addSuffix: true })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No activity yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ClipboardList className="size-3.5" />
        The readiness score arrives with the planning assistant in stage 6.
        <Badge variant="muted">Stage 6</Badge>
      </p>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
