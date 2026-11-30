import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";

import type { EventFormInput, RequirementInput } from "@/lib/validation/event";
import {
  calculateRequirement,
  defaultAssumptions,
  readAssumptions,
  type Assumptions,
  type HeadcountInput,
} from "./assumptions";
import { customRequirementKey, REQUIREMENT_BY_KEY } from "./requirements";
import { templateAssumptions, type EventTemplate } from "./templates";

export type ChurchDefaults = { defaultReservePct: number; defaultContingencyPct: number };

export const CALCULATED_KEYS = new Set(["food", "water", "soft_drinks", "tea", "chairs", "printing", "gifts", "transport"]);

export function eventDays(startDate: string, endDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) return 1;
  return differenceInCalendarDays(parseISO(endDate), parseISO(startDate)) + 1;
}

export function emptyEventInput(church: ChurchDefaults, startDate: string): EventFormInput {
  return {
    templateId: null,
    name: "",
    eventType: "sunday_service",
    customTypeLabel: "",
    description: "",
    theme: "",
    location: "",
    startDate,
    endDate: startDate,
    startTime: "",
    endTime: "",
    organizerId: "",
    departmentId: "",
    expectedAttendees: 0,
    invitedGuests: 0,
    childrenCount: 0,
    vipCount: 0,
    speakersCount: 0,
    priority: "medium",
    status: "draft",
    requirements: [],
    assumptions: defaultAssumptions(church),
  };
}

export function catalogRequirement(key: string): RequirementInput {
  const def = REQUIREMENT_BY_KEY.get(key);
  return {
    key,
    label: def?.label ?? key,
    isCustom: false,
    quantity: null,
    unit: def?.unit ?? null,
    notes: null,
    quantitySource: CALCULATED_KEYS.has(key) ? "calculated" : "manual",
    calculation: null,
  };
}

export function customRequirement(label: string, unit: string | null): RequirementInput {
  return {
    key: customRequirementKey(label),
    label: label.trim(),
    isCustom: true,
    quantity: null,
    unit: unit?.trim() || null,
    notes: null,
    quantitySource: "manual",
    calculation: null,
  };
}

export function headcountOf(v: Pick<EventFormInput, "expectedAttendees" | "invitedGuests" | "vipCount" | "speakersCount" | "startDate" | "endDate">): HeadcountInput {
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);
  return {
    expectedAttendees: num(v.expectedAttendees),
    invitedGuests: num(v.invitedGuests),
    vipCount: num(v.vipCount),
    speakersCount: num(v.speakersCount),
    days: eventDays(v.startDate, v.endDate),
  };
}

/** Refreshes every calculated requirement; hand-entered quantities are left alone. */
export function recalculateRequirements(
  requirements: RequirementInput[],
  headcount: HeadcountInput,
  assumptions: Assumptions,
): RequirementInput[] {
  return requirements.map((r) => {
    if (r.quantitySource !== "calculated") return r;
    const calc = calculateRequirement(r.key, headcount, assumptions);
    if (!calc) return { ...r, quantity: null, calculation: null };
    return { ...r, quantity: calc.quantity, calculation: calc.calculation };
  });
}

/** Values a template sets on the wizard. Fields the user already filled in are kept. */
export function applyTemplate(template: EventTemplate, current: EventFormInput, church: ChurchDefaults): EventFormInput {
  const c = template.config;
  const d = c.defaults;
  const duration = d.durationDays ?? 1;
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(current.startDate) ? current.startDate : format(new Date(), "yyyy-MM-dd");
  const requirements = [
    ...c.requirements.filter((k) => REQUIREMENT_BY_KEY.has(k)).map(catalogRequirement),
    ...c.customRequirements.map((r) => customRequirement(r.label, r.unit ?? null)),
  ].filter((r, i, all) => all.findIndex((x) => x.key === r.key) === i);
  const assumptions = defaultAssumptions(church, templateAssumptions(c));
  const next: EventFormInput = {
    ...current,
    templateId: template.id,
    eventType: template.eventType,
    customTypeLabel: template.eventType === "custom" ? (c.customTypeLabel ?? current.customTypeLabel) : "",
    name: current.name || (template.isSystem ? "" : template.name),
    theme: current.theme || d.theme || "",
    location: current.location || d.location || "",
    startDate,
    endDate: format(addDays(parseISO(startDate), duration - 1), "yyyy-MM-dd"),
    startTime: d.startTime ?? "",
    endTime: d.endTime ?? "",
    priority: d.priority ?? current.priority,
    expectedAttendees: current.expectedAttendees || d.expectedAttendees || 0,
    requirements,
    assumptions,
  };
  return { ...next, requirements: recalculateRequirements(requirements, headcountOf(next), assumptions) };
}

type StoredEvent = {
  name: string;
  event_type: EventFormInput["eventType"];
  custom_type_label: string | null;
  description: string | null;
  theme: string | null;
  location: string | null;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  organizer_id: string | null;
  department_id: string | null;
  expected_attendees: number;
  invited_guests: number;
  children_count: number;
  vip_count: number;
  speakers_count: number;
  priority: EventFormInput["priority"];
  status: string;
  assumptions: unknown;
  contingency_pct: number | null;
  template_id: string | null;
  requirements: {
    key: string;
    label: string;
    is_custom: boolean;
    quantity: number | null;
    unit: string | null;
    notes: string | null;
    quantity_source: string;
    calculation: string | null;
    sort_order: number;
  }[];
};

export function eventToFormInput(e: StoredEvent, church: ChurchDefaults): EventFormInput {
  const assumptions = readAssumptions(e.assumptions, defaultAssumptions(church));
  if (e.contingency_pct !== null) assumptions.contingencyPct = Number(e.contingency_pct);
  return {
    templateId: e.template_id,
    name: e.name,
    eventType: e.event_type,
    customTypeLabel: e.custom_type_label ?? "",
    description: e.description ?? "",
    theme: e.theme ?? "",
    location: e.location ?? "",
    startDate: e.start_date,
    endDate: e.end_date,
    startTime: e.start_time?.slice(0, 5) ?? "",
    endTime: e.end_time?.slice(0, 5) ?? "",
    organizerId: e.organizer_id ?? "",
    departmentId: e.department_id ?? "",
    expectedAttendees: e.expected_attendees,
    invitedGuests: e.invited_guests,
    childrenCount: e.children_count,
    vipCount: e.vip_count,
    speakersCount: e.speakers_count,
    priority: e.priority,
    status: e.status === "draft" ? "draft" : "planning",
    requirements: [...e.requirements]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => ({
        key: r.key,
        label: r.label,
        isCustom: r.is_custom,
        quantity: r.quantity === null ? null : Number(r.quantity),
        unit: r.unit,
        notes: r.notes,
        quantitySource: r.quantity_source === "calculated" ? "calculated" : "manual",
        calculation: r.calculation,
      })),
    assumptions,
  };
}
