import { describe, expect, it } from "vitest";

import { formatOffset, parseTemplateConfig, templateAssumptions } from "./templates";

describe("parseTemplateConfig", () => {
  it("parses a full template", () => {
    const c = parseTemplateConfig({
      defaults: { durationDays: 3, startTime: "09:00", endTime: "17:00:00", priority: "high" },
      requirements: ["food", "sound"],
      customRequirements: [{ label: "Choir robes", unit: "robes" }],
      assumptions: { mealsPerPerson: 2 },
      departments: ["Media"],
      budgetCategories: ["venue"],
      tasks: [{ title: "Book venue", offsetDays: -21, department: "Logistics" }],
    });
    expect(c.defaults.endTime).toBe("17:00");
    expect(c.requirements).toEqual(["food", "sound"]);
    expect(c.tasks[0].offsetDays).toBe(-21);
  });

  it("drops invalid parts instead of failing", () => {
    const c = parseTemplateConfig({
      defaults: { durationDays: -1, priority: "urgent", startTime: "9am" },
      requirements: "food",
      tasks: [{ title: "x" }],
    });
    expect(c.defaults.durationDays).toBeUndefined();
    expect(c.defaults.priority).toBeUndefined();
    expect(c.defaults.startTime).toBeNull();
    expect(c.requirements).toEqual([]);
    expect(c.tasks).toEqual([]);
  });

  it("handles null configs", () => {
    expect(parseTemplateConfig(null).requirements).toEqual([]);
  });
});

describe("templateAssumptions", () => {
  it("keeps only known, non-negative numeric assumptions", () => {
    const c = parseTemplateConfig({ assumptions: { mealsPerPerson: 3, teaServingsPerPerson: -1, other: 4, waterBottlesPerPerson: "2" } });
    expect(templateAssumptions(c)).toEqual({ mealsPerPerson: 3 });
  });
});

describe("formatOffset", () => {
  it("describes offsets relative to the event day", () => {
    expect(formatOffset(-7)).toBe("7 days before");
    expect(formatOffset(0)).toBe("Event day");
    expect(formatOffset(1)).toBe("1 day after");
  });
});
