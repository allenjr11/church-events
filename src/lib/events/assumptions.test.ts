import { describe, expect, it } from "vitest";

import { calculateRequirement, defaultAssumptions, plannedAttendance, readAssumptions } from "./assumptions";

const church = { defaultReservePct: 10, defaultContingencyPct: 5 };
const input = { expectedAttendees: 300, invitedGuests: 20, vipCount: 4, speakersCount: 2, days: 3 };

describe("defaultAssumptions", () => {
  it("uses the church's reserve and contingency defaults", () => {
    const a = defaultAssumptions(church);
    expect(a.extraAttendancePct).toBe(10);
    expect(a.foodReservePct).toBe(10);
    expect(a.contingencyPct).toBe(5);
  });

  it("applies overrides last", () => {
    expect(defaultAssumptions(church, { mealsPerPerson: 3 }).mealsPerPerson).toBe(3);
  });
});

describe("readAssumptions", () => {
  it("keeps valid numbers and ignores unknown or invalid values", () => {
    const fallback = defaultAssumptions(church);
    const a = readAssumptions({ mealsPerPerson: 2, waterBottlesPerPerson: -1, foo: 3, teaServingsPerPerson: "2" }, fallback);
    expect(a.mealsPerPerson).toBe(2);
    expect(a.waterBottlesPerPerson).toBe(fallback.waterBottlesPerPerson);
    expect(a.teaServingsPerPerson).toBe(fallback.teaServingsPerPerson);
    expect(a).not.toHaveProperty("foo");
  });
});

describe("calculateRequirement", () => {
  const a = defaultAssumptions(church, {
    mealsPerPerson: 2,
    waterBottlesPerPerson: 2,
    staffVolunteers: 20,
    staffMealsPerDay: 2,
    vipExtraMealsPerDay: 1,
    giftsPerSpecialGuest: 1,
  });

  it("adds extra attendance to expected attendees, then invited guests", () => {
    expect(plannedAttendance(input, a)).toBe(330 + 20);
  });

  it("calculates meals with staff, VIP extras and the food reserve", () => {
    // (350 × 2 × 3 + 20 × 2 × 3 + 6 × 1 × 3) × 1.10 = (2100 + 120 + 18) × 1.1 = 2461.8 → 2462
    const food = calculateRequirement("food", input, a)!;
    expect(food.quantity).toBe(2462);
    expect(food.calculation).toContain("350 people");
    expect(food.calculation).toContain("20 volunteers");
    expect(food.calculation).toContain("10% food reserve");
  });

  it("calculates water per head per day including volunteers", () => {
    expect(calculateRequirement("water", input, a)!.quantity).toBe((350 + 20) * 2 * 3);
  });

  it("sizes chairs and printing to planned attendance", () => {
    expect(calculateRequirement("chairs", input, a)!.quantity).toBe(350);
    expect(calculateRequirement("printing", input, a)!.quantity).toBe(350);
  });

  it("gives each VIP and speaker a gift", () => {
    expect(calculateRequirement("gifts", input, a)!.quantity).toBe(6);
  });

  it("rounds vehicles up and skips transport when nobody needs it", () => {
    expect(calculateRequirement("transport", input, { ...a, transportPeople: 61, vehicleCapacity: 30 })!.quantity).toBe(3);
    expect(calculateRequirement("transport", input, { ...a, transportPeople: 0 })).toBeNull();
  });

  it("returns null for requirements entered by hand", () => {
    expect(calculateRequirement("security", input, a)).toBeNull();
    expect(calculateRequirement("custom_robes", input, a)).toBeNull();
  });

  it("treats a zero-day input as a single day", () => {
    expect(calculateRequirement("water", { ...input, days: 0 }, a)!.quantity).toBe(370 * 2);
  });
});
