import { z } from "zod";

import { ROLE_KEYS } from "@/lib/auth/permissions";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const CURRENCIES = ["TZS", "KES", "UGX", "RWF", "USD", "EUR", "GBP", "ZAR", "NGN", "GHS"] as const;

export const createChurchSchema = z.object({
  name: z.string().trim().min(2, "Enter the church name").max(160),
  location: optionalText(160),
  currency: z.enum(CURRENCIES),
  contactEmail: z
    .union([z.literal(""), z.email("Enter a valid email address")])
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  contactPhone: optionalText(40),
});

export const churchProfileSchema = createChurchSchema.extend({
  address: optionalText(300),
  defaultContingencyPct: z.coerce.number().min(0, "Must be 0–100").max(100, "Must be 0–100"),
  defaultReservePct: z.coerce.number().min(0, "Must be 0–100").max(100, "Must be 0–100"),
});

export const inviteMemberSchema = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  roleKey: z.enum(ROLE_KEYS),
});

export const changeRoleSchema = z.object({
  memberId: z.uuid(),
  roleKey: z.enum(ROLE_KEYS),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  phone: optionalText(40),
});

export type CreateChurchInput = z.input<typeof createChurchSchema>;
export type ChurchProfileInput = z.input<typeof churchProfileSchema>;
export type InviteMemberInput = z.input<typeof inviteMemberSchema>;
export type ProfileInput = z.input<typeof profileSchema>;
