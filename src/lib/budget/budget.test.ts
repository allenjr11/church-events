import { describe, expect, it } from "vitest";

import { CALCULATORS, calculatorDefaults, cleanInputs, runCalculator, type EventPlanningFacts } from "./calculators";
import { isStale, priceAgeDays, priceAlerts } from "./prices";
import { computeBudget, lineTotal } from "./totals";

const facts: EventPlanningFacts = {
  plannedAttendance: 408,
  days: 3,
  volunteers: 30,
  vipAndSpeakers: 12,
  mealsPerPerson: 1,
  volunteerMealsPerDay: 1,
  waterBottlesPerPerson: 2,
  softDrinksPerPerson: 1,
  teaServingsPerPerson: 0,
  foodReservePct: 5,
  extraAttendancePct: 5,
  transportPeople: 95,
  vehicleCapacity: 30,
};

describe("calculators", () => {
  it("food = (attendees × meals + volunteers × meals) × days, plus reserve", () => {
    const r = runCalculator("food", calculatorDefaults("food", facts));
    expect(r.lines).toHaveLength(1);
    // (408 × 1 + 30 × 1) × 3 = 1314, × 1.05 = 1379.7 → 1380
    expect(r.lines[0]).toMatchObject({ quantity: 1380, unit: "plates", categoryKey: "food_catering" });
    expect(r.lines[0].explanation).toContain("408 people × 1 plates × 3 days");
    expect(r.lines[0].explanation).toContain("5% reserve");
    expect(r.assumptions.join(" ")).toMatch(/reserve/);
  });

  it("water = attendees × bottles × days", () => {
    const r = runCalculator("water", { people: 100, rate: 2, volunteers: 0, volunteerRate: 0, days: 2, reservePct: 0 });
    expect(r.lines[0].quantity).toBe(400);
    expect(r.lines[0].explanation).not.toContain("reserve");
  });

  it("chairs = attendees + reserve, rounded up", () => {
    expect(runCalculator("chairs", { people: 350, reservePct: 5 }).lines[0].quantity).toBe(368);
  });

  it("transport sizes vehicles, fuel and drivers", () => {
    const r = runCalculator("transport", {
      people: 95,
      seats: 30,
      days: 2,
      tripsPerDay: 1,
      distanceKm: 60,
      litresPer100Km: 15,
      driversPerVehicle: 1,
    });
    const byKey = Object.fromEntries(r.lines.map((l) => [l.key, l]));
    expect(byKey.vehicles).toMatchObject({ quantity: 8, unit: "vehicle-days" }); // 4 vehicles × 2 days
    // 4 vehicles × 1 trip × 2 days × 120 km = 960 km × 15 / 100 = 144 L
    expect(byKey.fuel).toMatchObject({ quantity: 144, unit: "litres", categoryKey: "fuel_logistics" });
    expect(byKey.fuel.explanation).toContain("60 km each way");
    expect(byKey.drivers).toMatchObject({ quantity: 8, unit: "driver-days" });
  });

  it("transport skips fuel and drivers when the hire includes them", () => {
    const r = runCalculator("transport", calculatorDefaults("transport", facts));
    expect(r.lines.map((l) => l.key)).toEqual(["vehicles"]);
    expect(r.assumptions.join(" ")).toMatch(/hire includes a driver/);
  });

  it("transport returns nothing without people or seats", () => {
    expect(runCalculator("transport", { people: 0, seats: 30 }).lines).toEqual([]);
  });

  it("accommodation = rooms × nights", () => {
    const r = runCalculator("accommodation", { guests: 9, perRoom: 2, nights: 2 });
    expect(r.lines[0]).toMatchObject({ quantity: 10, unit: "room-nights" }); // 5 rooms × 2 nights
    expect(r.lines[0].explanation).toBe("9 guests ÷ 2 per room = 5 rooms × 2 nights");
  });

  it("fuel = vehicles × distance × consumption", () => {
    expect(runCalculator("fuel", { vehicles: 2, distanceKm: 250, litresPer100Km: 12 }).lines[0].quantity).toBe(60);
  });

  it("defaults come from the event and never include prices", () => {
    expect(calculatorDefaults("accommodation", facts)).toEqual({ guests: 12, perRoom: 1, nights: 2 });
    for (const key of Object.keys(CALCULATORS) as (keyof typeof CALCULATORS)[]) {
      const fields = CALCULATORS[key].fields.map((f) => f.key);
      expect(fields.some((f) => /price|cost/i.test(f))).toBe(false);
    }
  });

  it("cleans unknown, negative and fractional inputs", () => {
    expect(cleanInputs("accommodation", { guests: -3, perRoom: 2.6, nights: "4", hack: 9 })).toEqual({ guests: 0, perRoom: 3, nights: 4 });
    expect(cleanInputs("chairs", { people: 5e9, reservePct: 500 })).toEqual({ people: 1_000_000, reservePct: 100 });
  });
});

describe("computeBudget", () => {
  const items = [
    { id: "a", categoryId: "food", quantity: 10, unitPrice: 6000, status: "draft" as const },
    { id: "b", categoryId: "food", quantity: 3, unitPrice: 333.333, status: "draft" as const },
    { id: "c", categoryId: "venue", quantity: 100, unitPrice: null, status: "draft" as const },
    { id: "d", categoryId: "venue", quantity: 1, unitPrice: 5000, status: "rejected" as const },
    { id: "e", categoryId: null, quantity: 2, unitPrice: 2500, status: "approved" as const },
  ];

  it("sums categories, subtotal, contingency and grand total", () => {
    const t = computeBudget({ items, categoryOrder: ["venue", "food", "sound"], contingencyPct: 10, approvedBudget: null, actualSpend: 0 });
    expect(t.categories.map((c) => [c.categoryId, c.subtotal, c.itemCount, c.unpriced])).toEqual([
      ["venue", 0, 1, 1],
      ["food", 61000, 2, 0],
      ["sound", 0, 0, 0],
      [null, 5000, 1, 0],
    ]);
    expect(t.subtotal).toBe(66000);
    expect(t.contingency).toBe(6600);
    expect(t.grandTotal).toBe(72600);
    expect(t.unpricedCount).toBe(1);
    expect(t.rejectedCount).toBe(1);
    expect(t.remaining).toBeNull();
  });

  it("remaining = approved − actual, and tracks changes since approval", () => {
    const t = computeBudget({ items, categoryOrder: [], contingencyPct: 0, approvedBudget: 70000, actualSpend: 12500.5 });
    expect(t.remaining).toBe(57499.5);
    expect(t.changeSinceApproval).toBe(-4000);
  });

  it("line totals round to cents and stay null without a price", () => {
    expect(lineTotal(3, 333.333)).toBe(1000);
    expect(lineTotal(0.5, 0.15)).toBe(0.08);
    expect(lineTotal(4, null)).toBeNull();
  });
});

describe("prices", () => {
  const now = new Date("2026-12-01T09:00:00Z");

  it("flags catalog prices older than the church's threshold", () => {
    expect(priceAgeDays("2026-09-01T09:00:00Z", now)).toBe(91);
    expect(isStale("2026-09-01T09:00:00Z", 90, now)).toBe(true);
    expect(isStale("2026-09-02T09:00:00Z", 90, now)).toBe(false);
  });

  it("reports missing, stale, changed and currency problems", () => {
    const opts = { staleDays: 90, currency: "TZS", now };
    expect(priceAlerts({ unitPrice: null, priceSource: "user_entered", pricedAt: null, catalog: null }, opts)).toEqual([{ kind: "missing" }]);
    expect(
      priceAlerts(
        { unitPrice: 400000, priceSource: "catalog", pricedAt: "2026-11-01T00:00:00Z", catalog: { unitPrice: 400000, priceUpdatedAt: "2026-05-01T00:00:00Z", currency: "TZS" } },
        opts,
      ),
    ).toEqual([{ kind: "stale", ageDays: 214 }]);
    expect(
      priceAlerts(
        { unitPrice: 500, priceSource: "catalog", pricedAt: "2026-11-01T00:00:00Z", catalog: { unitPrice: 550, priceUpdatedAt: "2026-11-20T00:00:00Z", currency: "USD" } },
        opts,
      ).map((a) => a.kind),
    ).toEqual(["currency_mismatch", "catalog_changed"]);
    expect(
      priceAlerts(
        { unitPrice: 450, priceSource: "user_entered", pricedAt: "2026-11-25T00:00:00Z", catalog: { unitPrice: 500, priceUpdatedAt: "2026-01-01T00:00:00Z", currency: null } },
        opts,
      ),
    ).toEqual([]);
  });
});
