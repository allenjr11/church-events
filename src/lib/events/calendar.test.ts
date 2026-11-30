import { describe, expect, it } from "vitest";

import { calendarRange, isAllDay, layoutColumns, parseCalendarParams, segmentOnDay } from "./calendar";

describe("parseCalendarParams", () => {
  it("defaults to the month view on today", () => {
    expect(parseCalendarParams({}, "2026-11-30")).toEqual({ view: "month", date: "2026-11-30" });
  });

  it("rejects unknown views and invalid dates", () => {
    expect(parseCalendarParams({ view: "year", date: "2026-02-31x" }, "2026-11-30")).toEqual({ view: "month", date: "2026-11-30" });
  });
});

describe("calendarRange", () => {
  it("covers whole Monday-to-Sunday weeks in the month view", () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    expect(calendarRange("month", "2026-12-15")).toMatchObject({
      from: "2026-11-30",
      to: "2027-01-03",
      title: "December 2026",
      prev: "2026-11-01",
      next: "2027-01-01",
    });
  });

  it("covers Monday to Sunday in the week view", () => {
    expect(calendarRange("week", "2026-12-03")).toMatchObject({ from: "2026-11-30", to: "2026-12-06", prev: "2026-11-23", next: "2026-12-07" });
  });

  it("covers exactly the month in the list view", () => {
    expect(calendarRange("list", "2026-02-10")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
  });
});

describe("segmentOnDay", () => {
  const overnight = { start_date: "2026-12-05", end_date: "2026-12-06", start_time: "21:00", end_time: "05:00" };

  it("splits an overnight event across both days", () => {
    expect(segmentOnDay(overnight, "2026-12-05")).toEqual({ start: 21 * 60, end: 1440 });
    expect(segmentOnDay(overnight, "2026-12-06")).toEqual({ start: 0, end: 5 * 60 });
    expect(segmentOnDay(overnight, "2026-12-07")).toBeNull();
  });

  it("treats untimed events as all day", () => {
    const s = segmentOnDay({ start_date: "2026-12-05", end_date: "2026-12-07", start_time: null, end_time: null }, "2026-12-06");
    expect(s && isAllDay(s)).toBe(true);
  });

  it("repeats a daily window on each day", () => {
    const e = { start_date: "2026-12-05", end_date: "2026-12-07", start_time: "09:00", end_time: "17:00" };
    expect(segmentOnDay(e, "2026-12-06")).toEqual({ start: 540, end: 1020 });
  });
});

describe("layoutColumns", () => {
  it("places overlapping events side by side and resets after a gap", () => {
    const out = layoutColumns([
      { id: "a", segment: { start: 540, end: 720 } },
      { id: "b", segment: { start: 600, end: 660 } },
      { id: "c", segment: { start: 690, end: 750 } },
      { id: "d", segment: { start: 800, end: 900 } },
    ]);
    const byId = Object.fromEntries(out.map((o) => [o.id, o]));
    expect(byId.a).toMatchObject({ column: 0, columns: 2 });
    expect(byId.b).toMatchObject({ column: 1, columns: 2 });
    expect(byId.c).toMatchObject({ column: 1, columns: 2 });
    expect(byId.d).toMatchObject({ column: 0, columns: 1 });
  });
});
