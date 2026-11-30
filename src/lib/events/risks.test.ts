import { describe, expect, it } from "vitest";

import { eventRisks, type RiskInput } from "./risks";

const base: RiskInput = {
  status: "planning",
  startDate: "2026-12-30",
  endDate: "2026-12-30",
  today: "2026-11-30",
  location: "Main Sanctuary",
  organizerId: "u1",
  expectedAttendees: 100,
  invitedGuests: 0,
  requirementsCount: 3,
  approvedBudget: 1000,
  actualSpend: 0,
  pendingSpend: 0,
  overdueTasks: 0,
  formatMoney: (n) => `TZS ${n}`,
};

const titles = (over: Partial<RiskInput>) => eventRisks({ ...base, ...over }).map((r) => r.title);

describe("eventRisks", () => {
  it("is empty for a well-prepared event", () => {
    expect(eventRisks(base)).toEqual([]);
  });

  it("ignores completed and cancelled events", () => {
    expect(titles({ status: "cancelled", location: null })).toEqual([]);
    expect(titles({ status: "completed", organizerId: null })).toEqual([]);
  });

  it("warns about a draft close to its date, more strongly inside two weeks", () => {
    expect(eventRisks({ ...base, status: "draft", startDate: "2026-12-20", endDate: "2026-12-20" })[0]).toMatchObject({ title: "Still a draft", severity: "medium" });
    expect(eventRisks({ ...base, status: "draft", startDate: "2026-12-10", endDate: "2026-12-10" })[0]).toMatchObject({ title: "Still a draft", severity: "high" });
    expect(titles({ status: "draft", startDate: "2027-03-01", endDate: "2027-03-01" })).not.toContain("Still a draft");
  });

  it("flags a missing budget only when the event is near", () => {
    expect(titles({ approvedBudget: null, startDate: "2026-12-10", endDate: "2026-12-10" })).toContain("No approved budget");
    expect(titles({ approvedBudget: null, startDate: "2027-06-01", endDate: "2027-06-01" })).not.toContain("No approved budget");
  });

  it("flags overspending with the amounts", () => {
    const [risk] = eventRisks({ ...base, actualSpend: 1200 });
    expect(risk.title).toBe("Over budget");
    expect(risk.detail).toContain("TZS 1200");
  });

  it("orders risks by severity", () => {
    const r = eventRisks({ ...base, overdueTasks: 2, organizerId: null, requirementsCount: 0 });
    expect(r.map((x) => x.severity)).toEqual(["high", "medium", "low"]);
  });

  it("asks to close events whose date has passed", () => {
    expect(titles({ startDate: "2026-11-01", endDate: "2026-11-02" })).toContain("Event date has passed");
  });
});
