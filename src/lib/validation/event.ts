import { differenceInCalendarDays, parseISO } from "date-fns";
import { z } from "zod";

import { ASSUMPTION_SECTIONS, type Assumptions } from "@/lib/events/assumptions";

export const EVENT_TYPES = [
  "sunday_service",
  "conference",
  "seminar",
  "crusade",
  "youth_event",
  "choir_event",
  "wedding",
  "funeral",
  "retreat",
  "prayer_meeting",
  "overnight_prayer",
  "anniversary",
  "mission_trip",
  "outreach",
  "baptism",
  "fundraising",
  "custom",
] as const;

export const EVENT_STATUSES = [
  "draft",
  "planning",
  "awaiting_approval",
  "approved",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export const PRIORITIES = ["low", "medium", "high", "critical"] as const;

export const MAX_EVENT_DAYS = 60;

const text = (max: number, message?: string) => z.string().trim().max(max, message ?? `Keep this under ${max} characters`);
const optionalId = z.union([z.literal(""), z.uuid()]);
const time = z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM")]);
const count = (label: string) =>
  z
    .number({ error: `Enter the number of ${label}` })
    .int("Use a whole number")
    .min(0, "Cannot be negative")
    .max(1_000_000, "That number is too large");

const assumptionShape = Object.fromEntries(
  ASSUMPTION_SECTIONS.flatMap((s) =>
    s.fields.map((f) => [
      f.key,
      z
        .number({ error: "Enter a number" })
        .min(0, "Cannot be negative")
        .max(f.max, `At most ${f.max}`),
    ]),
  ),
) as Record<keyof Assumptions, z.ZodNumber>;

export const assumptionsSchema = z.object(assumptionShape);

export const requirementSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, "Invalid requirement"),
  label: z.string().trim().min(1, "Name the requirement").max(120),
  isCustom: z.boolean(),
  quantity: z.number().min(0, "Cannot be negative").max(100_000_000, "That number is too large").nullable(),
  unit: text(40).nullable(),
  notes: text(500).nullable(),
  quantitySource: z.enum(["calculated", "manual"]),
  calculation: text(500).nullable(),
});

export const eventFormSchema = z
  .object({
    templateId: z.uuid().nullable(),
    name: z.string().trim().min(2, "Give the event a name").max(200),
    eventType: z.enum(EVENT_TYPES, { error: "Choose an event type" }),
    customTypeLabel: text(60),
    description: text(2000),
    theme: text(200),
    location: text(200),
    startDate: z.iso.date("Choose a start date"),
    endDate: z.iso.date("Choose an end date"),
    startTime: time,
    endTime: time,
    organizerId: optionalId,
    departmentId: optionalId,
    expectedAttendees: count("expected attendees"),
    invitedGuests: count("invited guests"),
    childrenCount: count("children"),
    vipCount: count("VIPs"),
    speakersCount: count("speakers"),
    priority: z.enum(PRIORITIES),
    status: z.enum(["draft", "planning"]),
    requirements: z.array(requirementSchema).max(80, "Too many requirements"),
    assumptions: assumptionsSchema,
  })
  .superRefine((v, ctx) => {
    if (v.eventType === "custom" && v.customTypeLabel.length < 2) {
      ctx.addIssue({ code: "custom", path: ["customTypeLabel"], message: "Name your custom event type" });
    }
    if (v.startDate && v.endDate && v.endDate < v.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "The end date must be on or after the start date" });
    } else if (v.startDate && v.endDate) {
      const days = differenceInCalendarDays(parseISO(v.endDate), parseISO(v.startDate)) + 1;
      if (days > MAX_EVENT_DAYS) {
        ctx.addIssue({ code: "custom", path: ["endDate"], message: `Events can last at most ${MAX_EVENT_DAYS} days` });
      }
    }
    if (v.startDate === v.endDate && v.startTime && v.endTime && v.endTime <= v.startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "Ends before it starts. For an overnight event, set the end date to the next day",
      });
    }
    const total = v.expectedAttendees + v.invitedGuests;
    if (v.childrenCount > total) {
      ctx.addIssue({ code: "custom", path: ["childrenCount"], message: "Children are counted within attendees and guests" });
    }
    if (v.vipCount + v.speakersCount > total) {
      ctx.addIssue({ code: "custom", path: ["vipCount"], message: "VIPs and speakers are counted within attendees and guests" });
    }
    const seen = new Set<string>();
    v.requirements.forEach((r, i) => {
      if (seen.has(r.key)) {
        ctx.addIssue({ code: "custom", path: ["requirements", i, "label"], message: "This requirement is listed twice" });
      }
      seen.add(r.key);
    });
  });

export type EventFormInput = z.input<typeof eventFormSchema>;
export type EventFormValues = z.output<typeof eventFormSchema>;
export type RequirementInput = z.input<typeof requirementSchema>;

export const STEP_FIELDS = {
  info: [
    "name",
    "eventType",
    "customTypeLabel",
    "description",
    "theme",
    "location",
    "startDate",
    "endDate",
    "startTime",
    "endTime",
    "organizerId",
    "departmentId",
    "expectedAttendees",
    "invitedGuests",
    "childrenCount",
    "vipCount",
    "speakersCount",
    "priority",
  ],
  requirements: ["requirements"],
  assumptions: ["assumptions", "status"],
} as const satisfies Record<string, readonly (keyof EventFormInput)[]>;

export const templateSchema = z.object({
  name: z.string().trim().min(2, "Name the template").max(120),
  description: text(500),
});

export type TemplateInput = z.input<typeof templateSchema>;

export const customTypeSchema = z.object({
  name: z.string().trim().min(2, "Name the event type").max(60),
  description: text(300),
});

export type CustomTypeInput = z.input<typeof customTypeSchema>;

export const attendanceSchema = z.object({
  sessionDate: z.iso.date("Choose the session date"),
  adults: count("adults"),
  children: count("children"),
  vips: count("VIPs"),
  guests: count("guests"),
  notes: text(500),
});

export type AttendanceInput = z.input<typeof attendanceSchema>;
