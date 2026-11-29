import {
  addDays,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";

export const RANGE_PRESETS = {
  recent: "Recent & upcoming",
  week: "This week",
  month: "This month",
  year: "This year",
  custom: "Custom",
} as const;

export type RangePreset = keyof typeof RANGE_PRESETS;

export type DashboardRange = { preset: RangePreset; from: string; to: string };

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const MAX_CUSTOM_DAYS = 366 * 3;

/** Resolves ?range=&from=&to= into concrete dates. `today` is YYYY-MM-DD in the church's time zone. */
export function resolveRange(
  params: { range?: string | string[]; from?: string | string[]; to?: string | string[] },
  today: string,
): DashboardRange {
  const t = parseISO(today);
  const preset = (typeof params.range === "string" && params.range in RANGE_PRESETS ? params.range : "recent") as RangePreset;

  switch (preset) {
    case "week":
      return { preset, from: iso(startOfWeek(t, { weekStartsOn: 1 })), to: iso(endOfWeek(t, { weekStartsOn: 1 })) };
    case "month":
      return { preset, from: iso(startOfMonth(t)), to: iso(endOfMonth(t)) };
    case "year":
      return { preset, from: iso(startOfYear(t)), to: iso(endOfYear(t)) };
    case "custom": {
      const from = typeof params.from === "string" ? parseISO(params.from) : null;
      const to = typeof params.to === "string" ? parseISO(params.to) : null;
      if (from && to && isValid(from) && isValid(to) && to >= from && to <= addDays(from, MAX_CUSTOM_DAYS)) {
        return { preset, from: iso(from), to: iso(to) };
      }
      break;
    }
  }
  return { preset: "recent", from: iso(addDays(t, -30)), to: iso(addDays(t, 90)) };
}
