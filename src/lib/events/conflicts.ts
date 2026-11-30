import { requirementLabel, isSharedResource } from "./requirements";

export type SchedulableEvent = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  organizer_id: string | null;
  status: string;
  /** Requirement keys of the event; only shared ones (sound, chairs…) matter here. */
  resources: string[];
};

export type ConflictReason =
  | { kind: "venue"; detail: string }
  | { kind: "equipment"; detail: string }
  | { kind: "organizer" };

export type Conflict = {
  /** The two event ids, ordered as they were found. */
  eventIds: [string, string];
  names: [string, string];
  /** "warning" when the events share a venue, equipment or organizer; "info" when they only overlap in time. */
  severity: "warning" | "info";
  reasons: ConflictReason[];
};

const DAY = 1440;

function dayNumber(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function minutes(time: string | null) {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

/**
 * Minute intervals an event occupies. An event with a daytime window (end after start)
 * meets in that window on each of its days; otherwise it runs continuously from its
 * start date/time to its end date/time (e.g. an overnight prayer from 21:00 to 05:00).
 */
export function occupiedIntervals(e: Pick<SchedulableEvent, "start_date" | "end_date" | "start_time" | "end_time">) {
  const first = dayNumber(e.start_date);
  const last = dayNumber(e.end_date);
  const st = minutes(e.start_time);
  const et = minutes(e.end_time);

  if (st !== null && et !== null && et > st) {
    const out: [number, number][] = [];
    for (let d = first; d <= last; d++) out.push([d * DAY + st, d * DAY + et]);
    return out;
  }
  const start = first * DAY + (st ?? 0);
  let end = last * DAY + (et ?? DAY);
  if (end <= start) end += DAY;
  return [[start, end]] as [number, number][];
}

type Timing = Pick<SchedulableEvent, "start_date" | "end_date" | "start_time" | "end_time">;

export function overlapsInTime(a: Timing, b: Timing) {
  // An overnight event can spill up to a day past its end date, so only skip pairs further apart.
  if (dayNumber(a.start_date) - dayNumber(b.end_date) > 1 || dayNumber(b.start_date) - dayNumber(a.end_date) > 1) return false;
  const ia = occupiedIntervals(a);
  const ib = occupiedIntervals(b);
  return ia.some(([s1, e1]) => ib.some(([s2, e2]) => s1 < e2 && s2 < e1));
}

export function normalizeVenue(location: string | null) {
  return (location ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function reasonsFor(a: SchedulableEvent, b: SchedulableEvent): ConflictReason[] {
  const reasons: ConflictReason[] = [];
  const venue = normalizeVenue(a.location);
  if (venue && venue === normalizeVenue(b.location)) reasons.push({ kind: "venue", detail: a.location!.trim() });
  const shared = a.resources.filter((r) => isSharedResource(r) && b.resources.includes(r));
  for (const key of [...new Set(shared)]) reasons.push({ kind: "equipment", detail: requirementLabel(key) });
  if (a.organizer_id && a.organizer_id === b.organizer_id) reasons.push({ kind: "organizer" });
  return reasons;
}

const inactive = (e: SchedulableEvent) => e.status === "cancelled";

/** Every pair of active events that overlap in time, with the resources they share. */
export function findConflicts(events: SchedulableEvent[]): Conflict[] {
  const live = events.filter((e) => !inactive(e)).sort((x, y) => x.start_date.localeCompare(y.start_date));
  const out: Conflict[] = [];
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (!overlapsInTime(a, b)) continue;
      const reasons = reasonsFor(a, b);
      out.push({ eventIds: [a.id, b.id], names: [a.name, b.name], severity: reasons.length ? "warning" : "info", reasons });
    }
  }
  return out;
}

/** Conflicts between one (possibly unsaved) event and a set of other events. */
export function conflictsFor(candidate: SchedulableEvent, others: SchedulableEvent[]): Conflict[] {
  if (inactive(candidate)) return [];
  return others
    .filter((o) => o.id !== candidate.id && !inactive(o) && overlapsInTime(candidate, o))
    .map((o) => {
      const reasons = reasonsFor(candidate, o);
      return {
        eventIds: [candidate.id, o.id] as [string, string],
        names: [candidate.name, o.name] as [string, string],
        severity: reasons.length ? ("warning" as const) : ("info" as const),
        reasons,
      };
    });
}

export function describeReasons(reasons: ConflictReason[]) {
  if (!reasons.length) return "Runs at the same time";
  return reasons
    .map((r) => (r.kind === "venue" ? `same venue (${r.detail})` : r.kind === "equipment" ? r.detail.toLowerCase() : "same organizer"))
    .join(", ")
    .replace(/^./, (c) => c.toUpperCase());
}
