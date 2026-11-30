import { describe, expect, it } from "vitest";

import { conflictsFor, describeReasons, findConflicts, occupiedIntervals, overlapsInTime, type SchedulableEvent } from "./conflicts";

const ev = (over: Partial<SchedulableEvent> & { id: string }): SchedulableEvent => ({
  name: over.id,
  start_date: "2026-12-05",
  end_date: "2026-12-05",
  start_time: null,
  end_time: null,
  location: null,
  organizer_id: null,
  status: "planning",
  resources: [],
  ...over,
});

describe("occupiedIntervals", () => {
  it("repeats a daytime window on each day of a multi-day event", () => {
    const i = occupiedIntervals(ev({ id: "a", start_date: "2026-12-05", end_date: "2026-12-07", start_time: "09:00:00", end_time: "17:00:00" }));
    expect(i).toHaveLength(3);
    expect(i[1][1] - i[1][0]).toBe(8 * 60);
  });

  it("runs an overnight event continuously into the next day", () => {
    const [[s, e]] = occupiedIntervals(ev({ id: "a", start_date: "2026-12-05", end_date: "2026-12-06", start_time: "21:00", end_time: "05:00" }));
    expect(e - s).toBe(8 * 60);
  });

  it("treats events without times as all day", () => {
    const [[s, e]] = occupiedIntervals(ev({ id: "a" }));
    expect(e - s).toBe(24 * 60);
  });
});

describe("overlapsInTime", () => {
  it("does not flag a morning and an afternoon event on the same day", () => {
    const a = ev({ id: "a", start_time: "08:00", end_time: "12:00" });
    const b = ev({ id: "b", start_time: "13:00", end_time: "16:00" });
    expect(overlapsInTime(a, b)).toBe(false);
  });

  it("flags back-to-back sessions that overlap by a minute", () => {
    const a = ev({ id: "a", start_time: "08:00", end_time: "12:01" });
    const b = ev({ id: "b", start_time: "12:00", end_time: "16:00" });
    expect(overlapsInTime(a, b)).toBe(true);
  });

  it("flags an overnight prayer against an early event on the following morning", () => {
    const night = ev({ id: "a", start_date: "2026-12-05", end_date: "2026-12-06", start_time: "21:00", end_time: "05:00" });
    const dawn = ev({ id: "b", start_date: "2026-12-06", end_date: "2026-12-06", start_time: "04:00", end_time: "07:00" });
    const later = ev({ id: "c", start_date: "2026-12-06", end_date: "2026-12-06", start_time: "09:00", end_time: "12:00" });
    expect(overlapsInTime(night, dawn)).toBe(true);
    expect(overlapsInTime(night, later)).toBe(false);
  });

  it("ignores events on different days", () => {
    expect(overlapsInTime(ev({ id: "a" }), ev({ id: "b", start_date: "2026-12-08", end_date: "2026-12-08" }))).toBe(false);
  });
});

describe("findConflicts", () => {
  it("reports shared venue, shared equipment and organizer as warnings", () => {
    const a = ev({ id: "a", location: "Main Sanctuary", resources: ["sound", "food", "chairs"], organizer_id: "u1" });
    const b = ev({ id: "b", location: "  main   sanctuary ", resources: ["sound", "food"], organizer_id: "u1" });
    const [c] = findConflicts([a, b]);
    expect(c.severity).toBe("warning");
    expect(c.reasons).toEqual([
      { kind: "venue", detail: "Main Sanctuary" },
      { kind: "equipment", detail: "Sound system" },
      { kind: "organizer" },
    ]);
    expect(describeReasons(c.reasons)).toBe("Same venue (Main Sanctuary), sound system, same organizer");
  });

  it("reports a plain time overlap as information only", () => {
    const [c] = findConflicts([ev({ id: "a", location: "Hall A" }), ev({ id: "b", location: "Hall B" })]);
    expect(c.severity).toBe("info");
    expect(describeReasons(c.reasons)).toBe("Runs at the same time");
  });

  it("ignores cancelled events", () => {
    expect(findConflicts([ev({ id: "a" }), ev({ id: "b", status: "cancelled" })])).toEqual([]);
  });

  it("finds overlaps with a long event that started earlier", () => {
    const long = ev({ id: "long", start_date: "2026-12-01", end_date: "2026-12-10" });
    const mid = ev({ id: "x", start_date: "2026-12-02" , end_date: "2026-12-02"});
    const late = ev({ id: "y", start_date: "2026-12-09", end_date: "2026-12-09" });
    expect(findConflicts([long, mid, late]).map((c) => c.eventIds.join("-")).sort()).toEqual(["long-x", "long-y"]);
  });
});

describe("conflictsFor", () => {
  it("checks a draft against saved events and skips itself", () => {
    const draft = ev({ id: "draft", location: "Hall", resources: ["projectors"] });
    const out = conflictsFor(draft, [draft, ev({ id: "b", resources: ["projectors"] })]);
    expect(out).toHaveLength(1);
    expect(out[0].reasons).toEqual([{ kind: "equipment", detail: "Projectors & screens" }]);
  });
});
