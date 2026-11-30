import { CalendarPlus, CalendarRange, ChevronLeft, ChevronRight, LayoutTemplate, MapPin, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EventsFilters } from "@/components/events/events-filters";
import { EmptyState, PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { listEvents, PAGE_SIZE, parseListParams, SORTS, WHEN_FILTERS, type EventListParams } from "@/lib/events/data";
import { countdownLabel, formatDateRange, formatNumber, todayIn } from "@/lib/format";
import { EVENT_STATUS, eventTypeLabel, PRIORITY_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Events" };

const SORT_LABELS = Object.fromEntries(Object.entries(SORTS).map(([k, v]) => [k, v.label])) as Record<keyof typeof SORTS, string>;

export default function EventsPage({ searchParams }: PageProps<"/events">) {
  return (
    <>
      <PageHeader
        title="Events"
        description="Every event your church is planning, running or has held."
        actions={
          <Suspense fallback={<Skeleton className="h-8 w-56" />}>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <EventsList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const ctx = await getChurchContext();
  return (
    <>
      <Button variant="outline" asChild>
        <Link href="/calendar">
          <CalendarRange />
          Calendar
        </Link>
      </Button>
      <Button variant="outline" asChild>
        <Link href="/events/templates">
          <LayoutTemplate />
          Templates
        </Link>
      </Button>
      {can(ctx, "events.manage") && (
        <Button asChild>
          <Link href="/events/new">
            <CalendarPlus />
            New event
          </Link>
        </Button>
      )}
    </>
  );
}

async function EventsList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await getChurchContext();
  const params = parseListParams(await searchParams);
  const today = todayIn(ctx.church.timezone);
  const { events, total } = await listEvents(ctx, params, today);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(params.q || params.status || params.type || params.priority || params.when !== "upcoming");

  return (
    <div className="grid gap-4">
      <EventsFilters params={params} sorts={SORT_LABELS} whens={WHEN_FILTERS} />

      {events.length === 0 ? (
        filtered || params.page > 1 ? (
          <EmptyState
            icon={<SearchX className="size-5" />}
            title="No events match"
            description="Try a different search, or clear the filters to see everything."
            action={
              <Button variant="outline" asChild>
                <Link href="/events?when=all">Show all events</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<CalendarPlus className="size-5" />}
            title="No upcoming events"
            description="Create your first event, or start from one of the 12 ready-made templates."
            action={
              can(ctx, "events.manage") ? (
                <Button asChild>
                  <Link href="/events/new">New event</Link>
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <Card className="gap-0 py-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Event</th>
                  <th className="px-3 py-2.5 font-medium">Dates</th>
                  <th className="px-3 py-2.5 font-medium">Venue</th>
                  <th className="px-3 py-2.5 text-right font-medium">Attendees</th>
                  <th className="px-3 py-2.5 font-medium">Priority</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {events.map((e) => (
                  <tr key={e.id} className="group relative transition-colors hover:bg-muted/40">
                    <td className="px-5 py-3">
                      <Link href={`/events/${e.id}`} className="font-medium text-foreground after:absolute after:inset-0">
                        {e.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {eventTypeLabel(e.event_type, e.custom_type_label)}
                        {e.department ? ` · ${e.department.name}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatDateRange(e.start_date, e.end_date)}
                      <p className="text-xs text-muted-foreground">{countdownLabel(e.start_date, e.end_date, today)}</p>
                    </td>
                    <td className="max-w-48 px-3 py-3">
                      {e.location ? (
                        <span className="flex items-center gap-1 truncate text-muted-foreground">
                          <MapPin className="size-3.5 shrink-0" />
                          <span className="truncate">{e.location}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground/70">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(e.expected_attendees)}</td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          "text-xs font-medium",
                          e.priority === "critical" ? "text-destructive" : e.priority === "high" ? "text-warning" : "text-muted-foreground",
                        )}
                      >
                        {PRIORITY_LABELS[e.priority]}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={EVENT_STATUS[e.status].variant}>{EVENT_STATUS[e.status].label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination params={params} total={total} pages={pages} />
        </Card>
      )}
    </div>
  );
}

function pageHref(params: EventListParams, page: number) {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.status) qs.set("status", params.status);
  if (params.type) qs.set("type", params.type);
  if (params.priority) qs.set("priority", params.priority);
  if (params.when !== "upcoming") qs.set("when", params.when);
  if (params.sort !== "start_asc") qs.set("sort", params.sort);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return s ? `/events?${s}` : "/events";
}

function Pagination({ params, total, pages }: { params: EventListParams; total: number; pages: number }) {
  const first = (params.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(total, params.page * PAGE_SIZE);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t px-5 py-3 text-xs text-muted-foreground">
      <span>
        Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(total)}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" asChild={params.page > 1} disabled={params.page <= 1} aria-label="Previous page">
            {params.page > 1 ? (
              <Link href={pageHref(params, params.page - 1)}>
                <ChevronLeft />
              </Link>
            ) : (
              <ChevronLeft />
            )}
          </Button>
          <span className="px-2">
            Page {params.page} of {pages}
          </span>
          <Button variant="outline" size="icon-sm" asChild={params.page < pages} disabled={params.page >= pages} aria-label="Next page">
            {params.page < pages ? (
              <Link href={pageHref(params, params.page + 1)}>
                <ChevronRight />
              </Link>
            ) : (
              <ChevronRight />
            )}
          </Button>
        </div>
      )}
    </nav>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
