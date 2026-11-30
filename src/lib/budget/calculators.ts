import { formatNumber } from "@/lib/format";

/**
 * Smart quantity calculators. Each turns a few planning inputs into budget lines
 * with a written explanation. They only ever produce quantities: prices come from
 * the user, the price catalog or a labelled estimate, never from here.
 */

export const CALCULATOR_KEYS = ["food", "water", "soft_drinks", "tea", "chairs", "transport", "accommodation", "fuel"] as const;
export type CalculatorKey = (typeof CALCULATOR_KEYS)[number];

export type CalcField = {
  key: string;
  label: string;
  unit: string;
  hint: string;
  step: number;
  max: number;
  integer?: boolean;
};

export type CalcLine = {
  key: string;
  name: string;
  categoryKey: string;
  quantity: number;
  unit: string;
  explanation: string;
};

export type CalcResult = { lines: CalcLine[]; assumptions: string[] };

export type CalcInputs = Record<string, number>;

type Definition = {
  label: string;
  description: string;
  fields: CalcField[];
  calculate: (i: CalcInputs) => CalcResult;
};

const n = (v: number) => formatNumber(v);
const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;
const pct = (v: number) => `${n(v)}%`;
const get = (i: CalcInputs, key: string) => (Number.isFinite(i[key]) && i[key] > 0 ? i[key] : 0);

const people: CalcField = { key: "people", label: "Attendees", unit: "people", hint: "Planned attendance including walk-ins and invited guests.", step: 1, max: 1_000_000, integer: true };
const volunteers: CalcField = { key: "volunteers", label: "Staff & volunteers", unit: "people", hint: "Team members served alongside attendees.", step: 1, max: 100_000, integer: true };
const days: CalcField = { key: "days", label: "Days", unit: "days", hint: "Event days that need this item.", step: 1, max: 60, integer: true };
const reserve: CalcField = { key: "reservePct", label: "Reserve", unit: "%", hint: "Extra on top so the event does not run short.", step: 1, max: 100 };

function perHead(opts: {
  label: string;
  description: string;
  lineName: string;
  categoryKey: string;
  unit: string;
  rateLabel: string;
  rateHint: string;
  volunteerRateLabel: string;
}): Definition {
  return {
    label: opts.label,
    description: opts.description,
    fields: [
      people,
      { key: "rate", label: opts.rateLabel, unit: `${opts.unit} / person / day`, hint: opts.rateHint, step: 0.5, max: 20 },
      volunteers,
      { key: "volunteerRate", label: opts.volunteerRateLabel, unit: `${opts.unit} / volunteer / day`, hint: "Leave 0 if volunteers are not served.", step: 0.5, max: 20 },
      days,
      reserve,
    ],
    calculate(i) {
      const p = get(i, "people");
      const rate = get(i, "rate");
      const v = get(i, "volunteers");
      const vRate = get(i, "volunteerRate");
      const d = Math.max(1, get(i, "days"));
      const r = get(i, "reservePct");
      const base = p * rate * d + v * vRate * d;
      const quantity = Math.ceil(base * (1 + r / 100));
      const parts = [`${plural(p, "person", "people")} × ${n(rate)} ${opts.unit} × ${plural(d, "day")}`];
      if (v && vRate) parts.push(`${plural(v, "volunteer")} × ${n(vRate)} ${opts.unit} × ${plural(d, "day")}`);
      const explanation = `${parts.join(" + ")}${r ? `, plus ${pct(r)} reserve` : ""}, rounded up`;
      return {
        lines: quantity > 0 ? [{ key: "main", name: opts.lineName, categoryKey: opts.categoryKey, quantity, unit: opts.unit, explanation }] : [],
        assumptions: [
          `Each attendee has ${n(rate)} ${opts.unit} per day${v ? ` and each volunteer ${n(vRate)}` : ""}.`,
          r ? `A ${pct(r)} reserve covers walk-ins, spillage and second helpings.` : "No reserve is added.",
        ],
      };
    },
  };
}

export const CALCULATORS: Record<CalculatorKey, Definition> = {
  food: perHead({
    label: "Food & meals",
    description: "Plates of food for attendees and the serving team.",
    lineName: "Meals",
    categoryKey: "food_catering",
    unit: "plates",
    rateLabel: "Meals per person",
    rateHint: "Plated meals each attendee eats per day.",
    volunteerRateLabel: "Meals per volunteer",
  }),
  water: perHead({
    label: "Drinking water",
    description: "Bottled water for attendees and volunteers.",
    lineName: "Drinking water",
    categoryKey: "water_beverages",
    unit: "bottles",
    rateLabel: "Bottles per person",
    rateHint: "Bottles each attendee drinks per day.",
    volunteerRateLabel: "Bottles per volunteer",
  }),
  soft_drinks: perHead({
    label: "Soft drinks",
    description: "Sodas or juices served with meals.",
    lineName: "Soft drinks",
    categoryKey: "water_beverages",
    unit: "bottles",
    rateLabel: "Drinks per person",
    rateHint: "Soft drinks each attendee has per day.",
    volunteerRateLabel: "Drinks per volunteer",
  }),
  tea: perHead({
    label: "Tea & snacks",
    description: "Tea breaks and snack servings.",
    lineName: "Tea & snacks",
    categoryKey: "food_catering",
    unit: "servings",
    rateLabel: "Servings per person",
    rateHint: "Tea or snack servings per attendee per day.",
    volunteerRateLabel: "Servings per volunteer",
  }),
  chairs: {
    label: "Chairs",
    description: "Seats for every attendee plus a reserve.",
    fields: [people, { ...reserve, hint: "Spare chairs for walk-ins and late arrivals." }],
    calculate(i) {
      const p = get(i, "people");
      const r = get(i, "reservePct");
      const quantity = Math.ceil(p * (1 + r / 100));
      return {
        lines:
          quantity > 0
            ? [{ key: "main", name: "Chairs", categoryKey: "venue", quantity, unit: "chairs", explanation: `${plural(p, "attendee")}${r ? ` + ${pct(r)} reserve` : ""}, rounded up` }]
            : [],
        assumptions: ["One chair per attendee.", r ? `${pct(r)} spare chairs.` : "No spare chairs."],
      };
    },
  },
  transport: {
    label: "Transport",
    description: "Vehicles, fuel and drivers to move people to and from the event.",
    fields: [
      { key: "people", label: "People to transport", unit: "people", hint: "Only those the church moves; not everyone who attends.", step: 1, max: 100_000, integer: true },
      { key: "seats", label: "Seats per vehicle", unit: "seats", hint: "Seats in the bus or car you plan to hire.", step: 1, max: 200, integer: true },
      { key: "days", label: "Days of hire", unit: "days", hint: "Days you need the vehicles.", step: 1, max: 60, integer: true },
      { key: "tripsPerDay", label: "Round trips per day", unit: "trips", hint: "Each round trip goes there and back.", step: 1, max: 20, integer: true },
      { key: "distanceKm", label: "Distance one way", unit: "km", hint: "Leave 0 if the hire price includes fuel.", step: 1, max: 5_000 },
      { key: "litresPer100Km", label: "Fuel use", unit: "litres / 100 km", hint: "Ask the vehicle owner or check your records. Leave 0 to skip fuel.", step: 0.5, max: 100 },
      { key: "driversPerVehicle", label: "Drivers per vehicle", unit: "drivers", hint: "Leave 0 if the hire includes a driver.", step: 1, max: 4, integer: true },
    ],
    calculate(i) {
      const p = get(i, "people");
      const seats = get(i, "seats");
      const d = Math.max(1, get(i, "days"));
      const trips = get(i, "tripsPerDay");
      const km = get(i, "distanceKm");
      const consumption = get(i, "litresPer100Km");
      const drivers = get(i, "driversPerVehicle");
      if (!p || !seats) return { lines: [], assumptions: ["Enter the people to transport and seats per vehicle."] };

      const vehicles = Math.ceil(p / seats);
      const lines: CalcLine[] = [
        {
          key: "vehicles",
          name: "Vehicle hire",
          categoryKey: "transport",
          quantity: vehicles * d,
          unit: "vehicle-days",
          explanation: `${plural(p, "person", "people")} ÷ ${n(seats)} seats = ${plural(vehicles, "vehicle")} × ${plural(d, "day")}`,
        },
      ];
      const assumptions = [`Vehicles are filled to ${n(seats)} seats; a part-full vehicle still counts as one.`];
      if (km && consumption && trips) {
        const totalKm = vehicles * trips * d * km * 2;
        lines.push({
          key: "fuel",
          name: "Fuel for transport",
          categoryKey: "fuel_logistics",
          quantity: Math.ceil((totalKm * consumption) / 100),
          unit: "litres",
          explanation: `${plural(vehicles, "vehicle")} × ${plural(trips, "round trip")} × ${plural(d, "day")} × ${n(km * 2)} km (${n(km)} km each way) = ${n(totalKm)} km at ${n(consumption)} L/100 km, rounded up`,
        });
        assumptions.push(`Every round trip covers ${n(km)} km each way at ${n(consumption)} litres per 100 km.`);
      } else {
        assumptions.push("No fuel line: the distance, fuel use or trips are 0 (for example the hire includes fuel).");
      }
      if (drivers) {
        lines.push({
          key: "drivers",
          name: "Driver allowances",
          categoryKey: "transport",
          quantity: vehicles * drivers * d,
          unit: "driver-days",
          explanation: `${plural(vehicles, "vehicle")} × ${plural(drivers, "driver")} × ${plural(d, "day")}`,
        });
        assumptions.push(`${plural(drivers, "driver")} per vehicle are paid per day.`);
      } else {
        assumptions.push("No driver line: the hire includes a driver.");
      }
      return { lines, assumptions };
    },
  },
  accommodation: {
    label: "Accommodation",
    description: "Rooms for guests who stay overnight.",
    fields: [
      { key: "guests", label: "Guests staying", unit: "people", hint: "Speakers, VIPs or delegates who need a bed.", step: 1, max: 100_000, integer: true },
      { key: "perRoom", label: "People per room", unit: "people", hint: "1 for single rooms, 2 for shared rooms.", step: 1, max: 20, integer: true },
      { key: "nights", label: "Nights", unit: "nights", hint: "Usually one less than the event days.", step: 1, max: 60, integer: true },
    ],
    calculate(i) {
      const g = get(i, "guests");
      const per = get(i, "perRoom");
      const nights = get(i, "nights");
      if (!g || !per || !nights) return { lines: [], assumptions: ["Enter guests, people per room and nights."] };
      const rooms = Math.ceil(g / per);
      return {
        lines: [
          {
            key: "rooms",
            name: "Accommodation",
            categoryKey: "accommodation",
            quantity: rooms * nights,
            unit: "room-nights",
            explanation: `${plural(g, "guest")} ÷ ${n(per)} per room = ${plural(rooms, "room")} × ${plural(nights, "night")}`,
          },
        ],
        assumptions: [`${plural(per, "person", "people")} share each room; an odd guest out still needs a room.`, "Price the line per room per night."],
      };
    },
  },
  fuel: {
    label: "Fuel",
    description: "Fuel for church vehicles or generators driven a known distance.",
    fields: [
      { key: "vehicles", label: "Vehicles", unit: "vehicles", hint: "Vehicles making the journey.", step: 1, max: 1_000, integer: true },
      { key: "distanceKm", label: "Total distance per vehicle", unit: "km", hint: "All driving for the event, both ways.", step: 1, max: 50_000 },
      { key: "litresPer100Km", label: "Fuel use", unit: "litres / 100 km", hint: "From the vehicle's records or owner.", step: 0.5, max: 100 },
    ],
    calculate(i) {
      const v = get(i, "vehicles");
      const km = get(i, "distanceKm");
      const c = get(i, "litresPer100Km");
      if (!v || !km || !c) return { lines: [], assumptions: ["Enter vehicles, distance and fuel use."] };
      return {
        lines: [
          {
            key: "fuel",
            name: "Fuel",
            categoryKey: "fuel_logistics",
            quantity: Math.ceil((v * km * c) / 100),
            unit: "litres",
            explanation: `${plural(v, "vehicle")} × ${n(km)} km at ${n(c)} L/100 km, rounded up`,
          },
        ],
        assumptions: [`Each vehicle drives ${n(km)} km in total.`, "Price the line per litre."],
      };
    },
  },
};

export function isCalculatorKey(key: string): key is CalculatorKey {
  return (CALCULATOR_KEYS as readonly string[]).includes(key);
}

/** Keeps only the calculator's own fields, clamped to their allowed range. */
export function cleanInputs(key: CalculatorKey, raw: Record<string, unknown>): CalcInputs {
  const out: CalcInputs = {};
  for (const f of CALCULATORS[key].fields) {
    const v = Number(raw[f.key]);
    const clamped = Number.isFinite(v) ? Math.min(Math.max(v, 0), f.max) : 0;
    out[f.key] = f.integer ? Math.round(clamped) : clamped;
  }
  return out;
}

export function runCalculator(key: CalculatorKey, raw: Record<string, unknown>): CalcResult & { inputs: CalcInputs } {
  const inputs = cleanInputs(key, raw);
  return { ...CALCULATORS[key].calculate(inputs), inputs };
}

export type EventPlanningFacts = {
  plannedAttendance: number;
  days: number;
  volunteers: number;
  vipAndSpeakers: number;
  mealsPerPerson: number;
  volunteerMealsPerDay: number;
  waterBottlesPerPerson: number;
  softDrinksPerPerson: number;
  teaServingsPerPerson: number;
  foodReservePct: number;
  extraAttendancePct: number;
  transportPeople: number;
  vehicleCapacity: number;
};

/** Starting inputs taken from the event's attendance and assumptions; every value stays editable. */
export function calculatorDefaults(key: CalculatorKey, f: EventPlanningFacts): CalcInputs {
  const perHeadDefaults = (rate: number, volunteerRate: number, reservePct = 0) => ({
    people: f.plannedAttendance,
    rate,
    volunteers: f.volunteers,
    volunteerRate,
    days: f.days,
    reservePct,
  });
  switch (key) {
    case "food":
      return perHeadDefaults(f.mealsPerPerson, f.volunteerMealsPerDay, f.foodReservePct);
    case "water":
      return perHeadDefaults(f.waterBottlesPerPerson, f.waterBottlesPerPerson);
    case "soft_drinks":
      return perHeadDefaults(f.softDrinksPerPerson, f.softDrinksPerPerson);
    case "tea":
      return perHeadDefaults(f.teaServingsPerPerson, f.teaServingsPerPerson);
    case "chairs":
      return { people: f.plannedAttendance, reservePct: 0 };
    case "transport":
      return {
        people: f.transportPeople,
        seats: f.vehicleCapacity || 30,
        days: f.days,
        tripsPerDay: 1,
        distanceKm: 0,
        litresPer100Km: 0,
        driversPerVehicle: 0,
      };
    case "accommodation":
      return { guests: f.vipAndSpeakers, perRoom: 1, nights: Math.max(1, f.days - 1) };
    case "fuel":
      return { vehicles: 1, distanceKm: 0, litresPer100Km: 0 };
  }
}
