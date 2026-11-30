import { ArrowLeft, CalendarDays, Clock, LayoutTemplate, MapPin, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { EventActions } from "@/components/events/event-actions";
import { EventTabs } from "@/components/events/event-tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { getEvent } from "@/lib/events/data";
import { countdownLabel, formatDateRange, timeRange, todayIn } from "@/lib/format";
import { EVENT_STATUS, eventTypeLabel, PRIORITY_LABELS } from "@/lib/labels";

export default function EventWorkspaceLayout({ children, params }: LayoutProps<"/events/[id]">) {
  return (
    <>
      <Suspense fallback={<HeaderSkeleton />}>
        <EventHeader params={params} />
      </Suspense>
      <div className="mt-6">{children}</div>
    </>
  );
}

async function EventHeader({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getChurchContext();
  const { id } = await params;
  const event = await getEvent(ctx.church.id, id);
  const today = todayIn(ctx.church.timezone);
  const status = EVENT_STATUS[event.status];
  const times = timeRange(event.start_time, event.end_time);

  return (
    <header className="grid gap-5">
      <Link href="/events" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        All events
      </Link>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={status.variant}>{status.label}</Badge>
            <Badge variant="outline">{eventTypeLabel(event.event_type, event.custom_type_label)}</Badge>
            {event.priority !== "medium" && (
              <Badge variant={event.priority === "critical" ? "danger" : event.priority === "high" ? "warning" : "muted"}>
                {PRIORITY_LABELS[event.priority]} priority
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold text-foreground">{event.name}</h1>
          {event.theme && <p className="text-sm text-muted-foreground italic">“{event.theme}”</p>}
          <dl className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
            <Meta icon={<CalendarDays />} label="Dates">
              {formatDateRange(event.start_date, event.end_date)}
              <span className="text-xs"> · {countdownLabel(event.start_date, event.end_date, today)}</span>
            </Meta>
            {times && <Meta icon={<Clock />} label="Time">{times}</Meta>}
            {event.location && <Meta icon={<MapPin />} label="Venue">{event.location}</Meta>}
            {event.organizer && (
              <Meta icon={<UserRound />} label="Organizer">{event.organizer.full_name || event.organizer.email}</Meta>
            )}
            {event.department && <Meta icon={<UsersRound />} label="Lead department">{event.department.name}</Meta>}
            {event.template && <Meta icon={<LayoutTemplate />} label="Template">{event.template.name}</Meta>}
          </dl>
        </div>
        {can(ctx, "events.manage") && <EventActions eventId={event.id} eventName={event.name} status={event.status} />}
      </div>
      <EventTabs eventId={event.id} />
    </header>
  );
}

function Meta({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 [&_svg]:size-4 [&_svg]:shrink-0">
      <dt className="sr-only">{label}</dt>
      {icon}
      <dd>{children}</dd>
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-8 w-80" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
