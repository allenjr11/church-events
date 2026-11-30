import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";
import { ASSUMPTION_KEYS, type Assumptions } from "./assumptions";

type Enums = Database["public"]["Enums"];

const time = z
  .string()
  .regex(/^\d{2}:\d{2}(:\d{2})?$/)
  .transform((t) => t.slice(0, 5))
  .nullable()
  .catch(null);

const nonNegative = z.number().min(0).finite();

/**
 * Shape of `event_templates.config`. Parsing is lenient: unknown or invalid parts of a
 * stored template are dropped rather than breaking the wizard.
 */
export const templateConfigSchema = z.object({
  customTypeLabel: z.string().trim().min(2).max(60).optional().catch(undefined),
  defaults: z
    .object({
      durationDays: z.number().int().min(1).max(60).optional().catch(undefined),
      startTime: time.optional(),
      endTime: time.optional(),
      priority: z.enum(["low", "medium", "high", "critical"]).optional().catch(undefined),
      expectedAttendees: z.number().int().min(0).optional().catch(undefined),
      location: z.string().trim().max(200).optional().catch(undefined),
      theme: z.string().trim().max(200).optional().catch(undefined),
      departmentName: z.string().trim().max(80).optional().catch(undefined),
    })
    .catch({}),
  requirements: z.array(z.string().regex(/^[a-z][a-z0-9_]{0,63}$/)).catch([]),
  customRequirements: z
    .array(z.object({ label: z.string().trim().min(1).max(120), unit: z.string().trim().max(40).nullable().optional() }))
    .catch([]),
  assumptions: z.record(z.string(), z.unknown()).catch({}),
  departments: z.array(z.string().trim().min(1).max(80)).catch([]),
  budgetCategories: z.array(z.string()).catch([]),
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        offsetDays: z.number().int().min(-365).max(365),
        department: z.string().trim().max(80).nullable().optional(),
      }),
    )
    .catch([]),
});

export type TemplateConfig = z.output<typeof templateConfigSchema>;

export type EventTemplate = {
  id: string;
  name: string;
  description: string | null;
  eventType: Enums["event_type"];
  isSystem: boolean;
  createdAt: string;
  config: TemplateConfig;
};

export function parseTemplateConfig(value: unknown): TemplateConfig {
  const parsed = templateConfigSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : templateConfigSchema.parse({});
}

export function templateAssumptions(config: TemplateConfig): Partial<Assumptions> {
  const out: Partial<Assumptions> = {};
  for (const key of ASSUMPTION_KEYS) {
    const v = config.assumptions[key];
    if (typeof v === "number" && Number.isFinite(v) && nonNegative.safeParse(v).success) out[key] = v;
  }
  return out;
}

export function toEventTemplate(row: {
  id: string;
  name: string;
  description: string | null;
  event_type: Enums["event_type"];
  is_system: boolean;
  created_at: string;
  config: unknown;
}): EventTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    eventType: row.event_type,
    isSystem: row.is_system,
    createdAt: row.created_at,
    config: parseTemplateConfig(row.config),
  };
}

export function formatOffset(days: number) {
  if (days === 0) return "Event day";
  return days < 0 ? `${Math.abs(days)} days before` : `${days} day${days === 1 ? "" : "s"} after`;
}
