import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import { occupiedIntervals, type SchedulableEvent } from "./conflicts";

export const CALENDAR_VIEWS = { month: "Month", week: "Week", day: "Day", list: "List" } as const;
export type CalendarView = keyof typeof CALENDAR_VIEWS;

const ISO = "yyyy-MM-dd";
const WEEK = { weekStartsOn: 1 as const };
const iso = (d: Date) => format(d, ISO);

export function parseCalendarParams(raw: Record<string, string | string[] | undefined>, today: string) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const view = (Object.keys(CALENDAR_VIEWS) as CalendarView[]).find((v) => v === one(raw.view)) ?? "month";
  const candidate = one(raw.date);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(candidate) && isValid(parseISO(candidate)) ? candidate : today;
  return { view, date };
}

/** The dates a view shows, plus navigation targets. Month and list views cover whole weeks / the month. */
export function calendarRange(view: CalendarView, date: string) {
  const d = parseISO(date);
  switch (view) {
    case "month": {
      const first = startOfMonth(d);
      return {
        from: iso(startOfWeek(first, WEEK)),
        to: iso(endOfWeek(endOfMonth(d), WEEK)),
        title: format(d, "MMMM yyyy"),
        prev: iso(addMonths(first, -1)),
        next: iso(addMonths(first, 1)),
      };
    }
    case "list": {
      const first = startOfMonth(d);
      return {
        from: iso(first),
        to: iso(endOfMonth(d)),
        title: format(d, "MMMM yyyy"),
        prev: iso(addMonths(first, -1)),
        next: iso(addMonths(first, 1)),
      };
    }
    case "week": {
      const start = startOfWeek(d, WEEK);
      const end = endOfWeek(d, WEEK);
      return {
        from: iso(start),
        to: iso(end),
        title: start.getMonth() === end.getMonth() ? `${format(start, "d")}–${format(end, "d MMMM yyyy")}` : `${format(start, "d MMM")} – ${format(end, "d MMM yyyy")}`,
        prev: iso(addWeeks(start, -1)),
        next: iso(addWeeks(start, 1)),
      };
    }
    case "day":
      return { from: date, to: date, title: format(d, "EEEE d MMMM yyyy"), prev: iso(addDays(d, -1)), next: iso(addDays(d, 1)) };
  }
}

export function daysBetween(from: string, to: string) {
  return eachDayOfInterval({ start: parseISO(from), end: parseISO(to) }).map(iso);
}

export function eventsOnDay<T extends Pick<SchedulableEvent, "start_date" | "end_date">>(events: T[], day: string) {
  return events.filter((e) => e.start_date <= day && e.end_date >= day);
}

const DAY_MIN = 1440;
function dayNumber(date: string) {
  const [y, m, dd] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, dd) / 86_400_000);
}

export type DaySegment = { start: number; end: number };

/**
 * The part of an event that falls on `day`, in minutes from midnight, or null if none.
 * A segment covering the whole day is returned as { start: 0, end: 1440 } and shown as all-day.
 */
export function segmentOnDay(e: Pick<SchedulableEvent, "start_date" | "end_date" | "start_time" | "end_time">, day: string): DaySegment | null {
  const base = dayNumber(day) * DAY_MIN;
  for (const [s, en] of occupiedIntervals(e)) {
    const start = Math.max(s, base);
    const end = Math.min(en, base + DAY_MIN);
    if (end > start) return { start: start - base, end: end - base };
  }
  return null;
}

export const isAllDay = (s: DaySegment) => s.start === 0 && s.end === DAY_MIN;

/** Assigns side-by-side columns to overlapping timed segments (greedy interval partitioning). */
export function layoutColumns<T extends { segment: DaySegment }>(items: T[]): (T & { column: number; columns: number })[] {
  const sorted = [...items].sort((a, b) => a.segment.start - b.segment.start || b.segment.end - a.segment.end);
  const placed: (T & { column: number; columns: number })[] = [];
  let cluster: (T & { column: number; columns: number })[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const columns = Math.max(1, ...cluster.map((c) => c.column + 1));
    cluster.forEach((c) => (c.columns = columns));
    cluster = [];
  };
  for (const item of sorted) {
    if (item.segment.start >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    const used = new Set(cluster.filter((c) => c.segment.end > item.segment.start).map((c) => c.column));
    let column = 0;
    while (used.has(column)) column++;
    const entry = { ...item, column, columns: 1 };
    cluster.push(entry);
    placed.push(entry);
    clusterEnd = Math.max(clusterEnd, item.segment.end);
  }
  flush();
  return placed;
}

export function minutesLabel(m: number) {
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
