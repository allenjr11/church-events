import { formatNumber } from "@/lib/format";

/** Planning assumptions captured in step 3 of the wizard and stored in `events.assumptions`. */
export type Assumptions = {
  mealsPerPerson: number;
  waterBottlesPerPerson: number;
  softDrinksPerPerson: number;
  teaServingsPerPerson: number;
  extraAttendancePct: number;
  foodReservePct: number;
  contingencyPct: number;
  staffVolunteers: number;
  staffMealsPerDay: number;
  vipExtraMealsPerDay: number;
  giftsPerSpecialGuest: number;
  transportPeople: number;
  vehicleCapacity: number;
};

export type AssumptionKey = keyof Assumptions;

export type AssumptionField = {
  key: AssumptionKey;
  label: string;
  unit: string;
  hint: string;
  step: number;
  max: number;
};

export const ASSUMPTION_SECTIONS: { title: string; fields: AssumptionField[] }[] = [
  {
    title: "Catering per person, per day",
    fields: [
      { key: "mealsPerPerson", label: "Meals", unit: "per person / day", hint: "Plated meals each attendee eats per event day.", step: 0.5, max: 10 },
      { key: "waterBottlesPerPerson", label: "Water", unit: "bottles / person / day", hint: "Drinking water bottles per person per day.", step: 0.5, max: 20 },
      { key: "softDrinksPerPerson", label: "Soft drinks", unit: "per person / day", hint: "Soft drinks per person per day.", step: 0.5, max: 20 },
      { key: "teaServingsPerPerson", label: "Tea & snacks", unit: "servings / person / day", hint: "Tea breaks or snack servings per person per day.", step: 0.5, max: 20 },
    ],
  },
  {
    title: "Attendance buffers and budget",
    fields: [
      { key: "extraAttendancePct", label: "Extra attendance", unit: "%", hint: "Walk-ins on top of expected attendees. Also sizes chairs and printing.", step: 1, max: 100 },
      { key: "foodReservePct", label: "Food reserve", unit: "%", hint: "Extra plates so food does not run out.", step: 1, max: 100 },
      { key: "contingencyPct", label: "Budget contingency", unit: "%", hint: "Added on top of the budget subtotal (used by the budget in stage 3).", step: 0.5, max: 100 },
    ],
  },
  {
    title: "Staff, VIPs and special guests",
    fields: [
      { key: "staffVolunteers", label: "Staff & volunteers", unit: "people", hint: "Ushers, cooks, media and security team serving the event.", step: 1, max: 100000 },
      { key: "staffMealsPerDay", label: "Staff meals", unit: "per volunteer / day", hint: "Meals for each volunteer per day.", step: 0.5, max: 10 },
      { key: "vipExtraMealsPerDay", label: "VIP & speaker extra meals", unit: "per VIP / day", hint: "Additional hosted meals (e.g. a VIP lunch) per VIP or speaker per day.", step: 0.5, max: 10 },
      { key: "giftsPerSpecialGuest", label: "Gifts", unit: "per VIP / speaker", hint: "Appreciation gifts for each VIP and speaker.", step: 1, max: 20 },
    ],
  },
  {
    title: "Transport",
    fields: [
      { key: "transportPeople", label: "People needing transport", unit: "people", hint: "Attendees the church transports. Leave 0 if everyone travels on their own.", step: 1, max: 100000 },
      { key: "vehicleCapacity", label: "Seats per vehicle", unit: "seats", hint: "Seats in the bus or vehicle you plan to use.", step: 1, max: 200 },
    ],
  },
];

export const ASSUMPTION_KEYS = ASSUMPTION_SECTIONS.flatMap((s) => s.fields.map((f) => f.key));

const BASE_RATES: Pick<
  Assumptions,
  "mealsPerPerson" | "waterBottlesPerPerson" | "softDrinksPerPerson" | "teaServingsPerPerson" | "staffMealsPerDay" | "vipExtraMealsPerDay" | "giftsPerSpecialGuest" | "vehicleCapacity"
> = {
  mealsPerPerson: 1,
  waterBottlesPerPerson: 2,
  softDrinksPerPerson: 0,
  teaServingsPerPerson: 0,
  staffMealsPerDay: 1,
  vipExtraMealsPerDay: 0,
  giftsPerSpecialGuest: 1,
  vehicleCapacity: 30,
};

export function defaultAssumptions(
  church: { defaultReservePct: number; defaultContingencyPct: number },
  overrides: Partial<Assumptions> = {},
): Assumptions {
  return {
    ...BASE_RATES,
    extraAttendancePct: church.defaultReservePct,
    foodReservePct: church.defaultReservePct,
    contingencyPct: church.defaultContingencyPct,
    staffVolunteers: 0,
    transportPeople: 0,
    ...overrides,
  };
}

/** Reads a stored assumptions object, ignoring unknown or invalid values. */
export function readAssumptions(value: unknown, fallback: Assumptions): Assumptions {
  const result = { ...fallback };
  if (value && typeof value === "object") {
    for (const key of ASSUMPTION_KEYS) {
      const v = (value as Record<string, unknown>)[key];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) result[key] = v;
    }
  }
  return result;
}

export type HeadcountInput = {
  expectedAttendees: number;
  invitedGuests: number;
  vipCount: number;
  speakersCount: number;
  days: number;
};

export type Calculated = { quantity: number; calculation: string };

const n = (v: number) => formatNumber(v);
const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;

export function plannedAttendance(input: HeadcountInput, a: Assumptions) {
  return Math.ceil(input.expectedAttendees * (1 + a.extraAttendancePct / 100)) + input.invitedGuests;
}

function attendanceText(input: HeadcountInput, a: Assumptions) {
  const parts = [`${n(input.expectedAttendees)} expected`];
  if (a.extraAttendancePct) parts.push(`+${n(a.extraAttendancePct)}% extra`);
  if (input.invitedGuests) parts.push(`+ ${n(input.invitedGuests)} invited guests`);
  return `${plural(plannedAttendance(input, a), "person", "people")} (${parts.join(" ")})`;
}

function perHead(
  input: HeadcountInput,
  a: Assumptions,
  rate: number,
  unit: string,
): Calculated {
  const people = plannedAttendance(input, a) + a.staffVolunteers;
  const quantity = Math.ceil(people * rate * input.days);
  const who = a.staffVolunteers
    ? `${attendanceText(input, a)} + ${plural(a.staffVolunteers, "volunteer")}`
    : attendanceText(input, a);
  return { quantity, calculation: `${who} × ${n(rate)} ${unit} × ${plural(input.days, "day")}` };
}

/**
 * Quantities that follow directly from the event's headcount and assumptions.
 * Requirements not listed here (security, decorations…) are entered by hand.
 */
export function calculateRequirement(key: string, input: HeadcountInput, a: Assumptions): Calculated | null {
  const days = Math.max(1, input.days);
  const i = { ...input, days };
  const special = input.vipCount + input.speakersCount;

  switch (key) {
    case "food": {
      const attendees = plannedAttendance(i, a);
      const base =
        attendees * a.mealsPerPerson * days + a.staffVolunteers * a.staffMealsPerDay * days + special * a.vipExtraMealsPerDay * days;
      const quantity = Math.ceil(base * (1 + a.foodReservePct / 100));
      const parts = [`${attendanceText(i, a)} × ${n(a.mealsPerPerson)} meals × ${plural(days, "day")}`];
      if (a.staffVolunteers && a.staffMealsPerDay) {
        parts.push(`${plural(a.staffVolunteers, "volunteer")} × ${n(a.staffMealsPerDay)} meals × ${plural(days, "day")}`);
      }
      if (special && a.vipExtraMealsPerDay) {
        parts.push(`${plural(special, "VIP/speaker", "VIPs/speakers")} × ${n(a.vipExtraMealsPerDay)} extra meals × ${plural(days, "day")}`);
      }
      const reserve = a.foodReservePct ? `, plus ${n(a.foodReservePct)}% food reserve` : "";
      return { quantity, calculation: `${parts.join(" + ")}${reserve}` };
    }
    case "water":
      return perHead(i, a, a.waterBottlesPerPerson, "bottles");
    case "soft_drinks":
      return perHead(i, a, a.softDrinksPerPerson, "drinks");
    case "tea":
      return perHead(i, a, a.teaServingsPerPerson, "servings");
    case "chairs":
      return { quantity: plannedAttendance(i, a), calculation: `One chair per attendee: ${attendanceText(i, a)}` };
    case "printing":
      return { quantity: plannedAttendance(i, a), calculation: `One programme per attendee: ${attendanceText(i, a)}` };
    case "gifts":
      return {
        quantity: Math.ceil(special * a.giftsPerSpecialGuest),
        calculation: `${n(input.vipCount)} VIPs + ${n(input.speakersCount)} speakers × ${n(a.giftsPerSpecialGuest)} gift each`,
      };
    case "transport": {
      if (a.transportPeople <= 0 || a.vehicleCapacity <= 0) return null;
      return {
        quantity: Math.ceil(a.transportPeople / a.vehicleCapacity),
        calculation: `${plural(a.transportPeople, "person", "people")} ÷ ${n(a.vehicleCapacity)} seats per vehicle, rounded up`,
      };
    }
    default:
      return null;
  }
}
