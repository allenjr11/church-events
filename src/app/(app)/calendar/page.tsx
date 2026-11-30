import { CalendarPlus, ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListView, MonthView, TimeGridView } from "@/components/calendar/calendar-views";
import { ConflictList } from "@/components/events/conflict-list";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { CALENDAR_VIEWS, calendarRange, daysBetween, parseCalendarParams, type CalendarView } from "@/lib/events/calendar";
import { findConflicts, overlapsInTime } from "@/lib/events/conflicts";
import { loadSchedule } from "@/lib/events/data";
import { todayIn } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Event calendar" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <>
      <PageHeader
        title="Event calendar"
        description="See what is happening when, and spot events competing for the same venue, equipment or people."
      />
      <Suspense fallback={<CalendarSkeleton />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const href = (view: CalendarView, date: string) => `/calendar?view=${view}&date=${date}`;

async function Calendar({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await getChurchContext();
  const today = todayIn(ctx.church.timezone);
  const { view, date } = parseCalendarParams(await searchParams, today);
  const range = calendarRange(view, date);
  const events = await loadSchedule(ctx, range.from, range.to);
  const visible = events.filter((e) => e.end_date >= range.from);
  const rangeEvent = { start_date: range.from, end_date: range.to, start_time: null, end_time: null };
  const conflicts = findConflicts(events).filter((c) => {
    const pair = events.filter((e) => c.eventIds.includes(e.id));
    return pair.every((e) => overlapsInTime(e, rangeEvent));
  });
  const flagged = new Set(conflicts.filter((c) => c.severity === "warning").flatMap((c) => c.eventIds));
  const canCreate = can(ctx, "events.manage");
  const newDate = date < today ? today : date;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" asChild aria-label="Previous">
              <Link href={href(view, range.prev)}>
                <ChevronLeft />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={href(view, today)}>Today</Link>
            </Button>
            <Button variant="outline" size="icon-sm" asChild aria-label="Next">
              <Link href={href(view, range.next)}>
                <ChevronRight />
              </Link>
            </Button>
          </div>
          <h2 className="mr-auto px-1 text-lg font-semibold tracking-tight" data-testid="calendar-title">
            {range.title}
          </h2>
          <nav aria-label="Calendar view" className="inline-flex rounded-lg border bg-card p-0.5 shadow-xs">
            {(Object.keys(CALENDAR_VIEWS) as CalendarView[]).map((v) => (
              <Link
                key={v}
                href={href(v, date)}
                aria-current={v === view ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                  v === view && "bg-primary text-primary-foreground hover:text-primary-foreground",
                )}
              >
                {CALENDAR_VIEWS[v]}
              </Link>
            ))}
          </nav>
          {canCreate && (
            <Button size="sm" asChild>
              <Link href={`/events/new?date=${newDate}`}>
                <CalendarPlus />
                New event
              </Link>
            </Button>
          )}
        </div>

        {view === "month" && <MonthView events={visible} flagged={flagged} today={today} from={range.from} to={range.to} month={date.slice(0, 7)} />}
        {view === "week" && <TimeGridView events={events} flagged={flagged} today={today} days={daysBetween(range.from, range.to)} />}
        {view === "day" && <TimeGridView events={events} flagged={flagged} today={today} days={[date]} />}
        {view === "list" && <ListView events={visible} flagged={flagged} today={today} from={range.from} />}
      </div>

      <Card className="h-fit" data-testid="calendar-conflicts">
        <CardHeader>
          <CardTitle>Clashes in view</CardTitle>
          <CardDescription>Events overlapping in time. A warning means they also share a venue, equipment or organizer.</CardDescription>
        </CardHeader>
        <CardContent>
          {conflicts.length ? (
            <ConflictList conflicts={conflicts} />
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-primary" />
              No overlapping events in this period.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-4">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-[36rem] rounded-xl" />
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
