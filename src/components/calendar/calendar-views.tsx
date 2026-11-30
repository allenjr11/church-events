import { addDays, format, parseISO } from "date-fns";
import { MapPin, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  daysBetween,
  eventsOnDay,
  isAllDay,
  layoutColumns,
  minutesLabel,
  segmentOnDay,
  type DaySegment,
} from "@/lib/events/calendar";
import type { CalendarEventRow } from "@/lib/events/data";
import { formatDateRange, formatNumber, timeRange } from "@/lib/format";
import { EVENT_STATUS, eventTypeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { ScrollToHour } from "./scroll-to-hour";

type Props = { events: CalendarEventRow[]; flagged: Set<string>; today: string };

const STATUS_TONE: Record<string, string> = {
  muted: "border-l-muted-foreground/40 bg-muted/70",
  info: "border-l-info bg-info-soft",
  warning: "border-l-warning bg-warning-soft",
  success: "border-l-primary bg-success-soft",
  secondary: "border-l-muted-foreground/40 bg-secondary",
  danger: "border-l-destructive bg-danger-soft",
};

const tone = (e: CalendarEventRow) => STATUS_TONE[EVENT_STATUS[e.status].variant];
const calendarHref = (view: string, date: string) => `/calendar?view=${view}&date=${date}`;

function Flag({ show }: { show: boolean }) {
  if (!show) return null;
  return <TriangleAlert className="size-3 shrink-0 text-warning" aria-label="Has a resource clash" />;
}

// ---------------------------------------------------------------------------
// Month
// ---------------------------------------------------------------------------

export function MonthView({ events, flagged, today, from, to, month }: Props & { from: string; to: string; month: string }) {
  const days = daysBetween(from, to);
  const weekdays = days.slice(0, 7).map((d) => format(parseISO(d), "EEE"));
  const maxPerDay = 3;

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-card" data-testid="month-view">
      <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground">
        {weekdays.map((w) => (
          <div key={w} className="py-2">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const onDay = eventsOnDay(events, day);
          const inMonth = day.slice(0, 7) === month;
          return (
            <div
              key={day}
              className={cn(
                "min-h-28 border-b p-1.5 sm:min-h-32",
                i % 7 !== 6 && "border-r",
                !inMonth && "bg-muted/30",
              )}
            >
              <Link
                href={calendarHref("day", day)}
                className={cn(
                  "mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs font-medium hover:bg-muted",
                  day === today ? "bg-primary text-primary-foreground hover:bg-primary/90" : inMonth ? "text-foreground" : "text-muted-foreground",
                )}
                aria-label={format(parseISO(day), "EEEE d MMMM")}
              >
                {Number(day.slice(8))}
              </Link>
              <ul className="space-y-1">
                {onDay.slice(0, maxPerDay).map((e) => (
                  <li key={e.id}>
                    <Link
                      href={`/events/${e.id}`}
                      title={`${e.name} · ${formatDateRange(e.start_date, e.end_date)}`}
                      className={cn("flex items-center gap-1 truncate rounded border-l-2 px-1.5 py-0.5 text-[0.7rem] leading-4 font-medium text-foreground hover:opacity-80", tone(e))}
                    >
                      <Flag show={flagged.has(e.id)} />
                      {e.start_date === day && e.start_time && <span className="text-muted-foreground">{e.start_time.slice(0, 5)}</span>}
                      <span className="truncate">{e.name}</span>
                    </Link>
                  </li>
                ))}
                {onDay.length > maxPerDay && (
                  <li>
                    <Link href={calendarHref("day", day)} className="px-1.5 text-[0.7rem] font-medium text-muted-foreground hover:text-foreground">
                      +{onDay.length - maxPerDay} more
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Week and day (time grid)
// ---------------------------------------------------------------------------

const HOUR_PX = 44;

export function TimeGridView({ events, flagged, today, days }: Props & { days: string[] }) {
  const columns = days.map((day) => {
    const items = eventsOnDay(events, day)
      .map((e) => ({ event: e, segment: segmentOnDay(e, day) }))
      .filter((x): x is { event: CalendarEventRow; segment: DaySegment } => x.segment !== null);
    // Overnight events also touch the morning after their end date.
    const spill = events
      .filter((e) => e.end_date === format(addDays(parseISO(day), -1), "yyyy-MM-dd"))
      .map((e) => ({ event: e, segment: segmentOnDay(e, day) }))
      .filter((x): x is { event: CalendarEventRow; segment: DaySegment } => x.segment !== null);
    const all = [...items, ...spill];
    return {
      day,
      allDay: all.filter((x) => isAllDay(x.segment)).map((x) => x.event),
      timed: layoutColumns(all.filter((x) => !isAllDay(x.segment))),
    };
  });
  const single = days.length === 1;

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-card" data-testid={single ? "day-view" : "week-view"}>
      <div className="grid border-b" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-r" />
        {columns.map(({ day }) => (
          <Link
            key={day}
            href={calendarHref("day", day)}
            className={cn("border-r px-2 py-2 text-center last:border-r-0 hover:bg-muted/50", day === today && "bg-accent/50")}
          >
            <span className="block text-xs text-muted-foreground">{format(parseISO(day), single ? "EEEE" : "EEE")}</span>
            <span className={cn("text-sm font-semibold", day === today && "text-primary")}>{format(parseISO(day), "d MMM")}</span>
          </Link>
        ))}
      </div>
      <div className="grid border-b bg-muted/20" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-r px-1 py-1.5 text-right text-[0.65rem] text-muted-foreground">All day</div>
        {columns.map(({ day, allDay }) => (
          <div key={day} className="min-h-8 space-y-1 border-r p-1 last:border-r-0">
            {allDay.map((e) => (
              <Link
                key={e.id}
                href={`/events/${e.id}`}
                className={cn("flex items-center gap-1 truncate rounded border-l-2 px-1.5 py-0.5 text-[0.7rem] font-medium", tone(e))}
              >
                <Flag show={flagged.has(e.id)} />
                <span className="truncate">{e.name}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
      <ScrollToHour hour={7} hourPx={HOUR_PX} className="max-h-[38rem] overflow-y-auto">
        <div className="relative grid" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))`, height: HOUR_PX * 24 }}>
          <div className="relative border-r">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[0.65rem] text-muted-foreground" style={{ top: h * HOUR_PX }}>
                {h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {columns.map(({ day, timed }) => (
            <div key={day} className={cn("relative border-r last:border-r-0", day === today && "bg-accent/20")}>
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: h * HOUR_PX }} />
              ))}
              {timed.map(({ event: e, segment, column, columns: cols }) => {
                const top = (segment.start / 60) * HOUR_PX;
                const height = Math.max(((segment.end - segment.start) / 60) * HOUR_PX, 22);
                return (
                  <Link
                    key={`${e.id}-${segment.start}`}
                    href={`/events/${e.id}`}
                    className={cn(
                      "absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-[0.7rem] leading-tight shadow-sm hover:z-10 hover:shadow-raised",
                      tone(e),
                      flagged.has(e.id) && "ring-1 ring-warning",
                    )}
                    style={{ top, height, left: `calc(${(column / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                  >
                    <span className="flex items-center gap-1 font-semibold">
                      <Flag show={flagged.has(e.id)} />
                      <span className="truncate">{e.name}</span>
                    </span>
                    <span className="block truncate text-muted-foreground">
                      {minutesLabel(segment.start)}–{minutesLabel(segment.end)}
                      {e.location ? ` · ${e.location}` : ""}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </ScrollToHour>
    </div>
  );
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export function ListView({ events, flagged, today, from }: Props & { from: string }) {
  const groups = new Map<string, CalendarEventRow[]>();
  for (const e of events) {
    const key = e.start_date < from ? from : e.start_date;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const keys = [...groups.keys()].sort();

  if (!keys.length) {
    return (
      <div className="rounded-xl border border-dashed bg-card/50 px-6 py-12 text-center text-sm text-muted-foreground" data-testid="list-view">
        No events this month.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-card" data-testid="list-view">
      {keys.map((day) => (
        <section key={day} className="border-b last:border-b-0">
          <h3 className={cn("bg-muted/40 px-5 py-2 text-xs font-semibold", day === today ? "text-primary" : "text-muted-foreground")}>
            {format(parseISO(day), "EEEE d MMMM")}
            {day === today ? " · Today" : ""}
          </h3>
          <ul className="divide-y">
            {groups.get(day)!.map((e) => (
              <li key={e.id} className="relative flex flex-col gap-1 px-5 py-3 hover:bg-muted/30 sm:flex-row sm:items-center sm:gap-4">
                <span className="w-28 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {e.start_date < from ? "Continues" : (timeRange(e.start_time, e.end_time) ?? "All day")}
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/events/${e.id}`} className="flex items-center gap-1.5 font-medium after:absolute after:inset-0">
                    <Flag show={flagged.has(e.id)} />
                    {e.name}
                  </Link>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    {eventTypeLabel(e.event_type, e.custom_type_label)}
                    {e.start_date !== e.end_date && <span>· {formatDateRange(e.start_date, e.end_date)}</span>}
                    {e.location && (
                      <span className="inline-flex items-center gap-0.5">
                        · <MapPin className="size-3" /> {e.location}
                      </span>
                    )}
                    <span>· {formatNumber(e.expected_attendees)} expected</span>
                  </span>
                </span>
                <Badge variant={EVENT_STATUS[e.status].variant}>{EVENT_STATUS[e.status].label}</Badge>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
