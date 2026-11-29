"use client";

import { eachDayOfInterval, format, isSameDay, max, min, parseISO } from "date-fns";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import type { CalendarEvent } from "@/lib/dashboard/data";
import { formatDateRange } from "@/lib/format";
import { EVENT_STATUS } from "@/lib/labels";

export function EventCalendar({
  events,
  from,
  to,
  today,
}: {
  events: CalendarEvent[];
  from: string;
  to: string;
  today: string;
}) {
  const bounds = { start: parseISO(from), end: parseISO(to) };
  const [selected, setSelected] = useState<Date>(parseISO(today));

  const eventDays = useMemo(() => {
    const start = parseISO(from);
    const end = parseISO(to);
    return events.flatMap((e) =>
      eachDayOfInterval({ start: max([parseISO(e.start_date), start]), end: min([parseISO(e.end_date), end]) }),
    );
  }, [events, from, to]);

  const onDay = events.filter((e) =>
    eachDayOfInterval({ start: parseISO(e.start_date), end: parseISO(e.end_date) }).some((d) => isSameDay(d, selected)),
  );

  return (
    <div className="space-y-4">
      <Calendar
        mode="single"
        required
        selected={selected}
        onSelect={setSelected}
        defaultMonth={parseISO(today)}
        startMonth={bounds.start}
        endMonth={bounds.end}
        weekStartsOn={1}
        modifiers={{ hasEvent: eventDays }}
        modifiersClassNames={{
          hasEvent:
            "relative after:pointer-events-none after:absolute after:bottom-0.5 after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-primary",
        }}
        className="w-full p-0 [--cell-size:--spacing(9)]"
        classNames={{ root: "w-full" }}
      />
      <div className="space-y-2 border-t pt-3">
        <p className="text-xs font-medium text-muted-foreground">{format(selected, "EEEE d MMMM")}</p>
        {onDay.length ? (
          <ul className="space-y-2">
            {onDay.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block text-xs text-muted-foreground">{formatDateRange(e.start_date, e.end_date)}</span>
                </span>
                <Badge variant={EVENT_STATUS[e.status].variant}>{EVENT_STATUS[e.status].label}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No events on this day.</p>
        )}
      </div>
    </div>
  );
}
