import { z } from "zod";

import { CALCULATOR_KEYS } from "@/lib/budget/calculators";
import { CURRENCIES } from "@/lib/validation/church";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const optionalId = z.union([z.literal(""), z.uuid()]);
const money = z
  .number({ error: "Enter a price" })
  .min(0, "Cannot be negative")
  .max(1_000_000_000_000, "That price is too large");

export const PRICE_MODES = ["none", "user_entered", "estimate", "catalog"] as const;
export type PriceMode = (typeof PRICE_MODES)[number];

export const PRICE_MODE_LABELS: Record<PriceMode, string> = {
  none: "No price yet",
  user_entered: "I know the price",
  estimate: "Estimate (labelled)",
  catalog: "From the price catalog",
};

/** A price chosen for a budget line. Catalog prices are re-read on the server. */
export const priceChoiceSchema = z
  .object({
    priceMode: z.enum(PRICE_MODES),
    unitPrice: money.nullable(),
    catalogItemId: optionalId,
  })
  .superRefine((v, ctx) => {
    if ((v.priceMode === "user_entered" || v.priceMode === "estimate") && v.unitPrice === null) {
      ctx.addIssue({ code: "custom", path: ["unitPrice"], message: "Enter the price, or choose “No price yet”" });
    }
    if (v.priceMode === "catalog" && !v.catalogItemId) {
      ctx.addIssue({ code: "custom", path: ["catalogItemId"], message: "Choose a catalog price" });
    }
  });

export type PriceChoice = z.input<typeof priceChoiceSchema>;

export const budgetItemSchema = z
  .object({
    categoryId: optionalId,
    name: text(200).min(1, "Name the item"),
    description: text(1000),
    quantity: z.number({ error: "Enter a quantity" }).min(0, "Cannot be negative").max(1_000_000_000, "That quantity is too large"),
    unit: text(40),
    supplierId: optionalId,
    notes: text(1000),
  })
  .and(priceChoiceSchema);

export type BudgetItemInput = z.input<typeof budgetItemSchema>;

export const calculatorRequestSchema = z.object({
  calculator: z.enum(CALCULATOR_KEYS),
  inputs: z.record(z.string().max(40), z.number().finite()),
  prices: z.record(z.string().max(40), priceChoiceSchema),
});

export type CalculatorRequest = z.input<typeof calculatorRequestSchema>;

export const categorySchema = z.object({
  name: text(80).min(2, "Use at least 2 characters"),
  description: text(300),
});

export type CategoryInput = z.input<typeof categorySchema>;

export const eventBudgetSettingsSchema = z.object({
  currency: z.enum(CURRENCIES),
  useChurchContingency: z.boolean(),
  contingencyPct: z.number({ error: "Enter a percentage" }).min(0, "Must be 0–100").max(100, "Must be 0–100"),
});

export type EventBudgetSettingsInput = z.input<typeof eventBudgetSettingsSchema>;

export const approvalRequestSchema = z.object({ notes: text(1000) });

export const approvalDecisionSchema = z
  .object({ decision: z.enum(["approved", "rejected"]), notes: text(1000) })
  .refine((v) => v.decision === "approved" || v.notes.length > 0, {
    path: ["notes"],
    message: "Give a reason so the requester can fix the budget",
  });

export type ApprovalDecisionInput = z.input<typeof approvalDecisionSchema>;

export const catalogItemSchema = z.object({
  itemName: text(200).min(2, "Name the item"),
  categoryId: optionalId,
  unit: text(40).min(1, "Enter the unit, e.g. plates or litres"),
  unitPrice: money,
  currency: z.enum(CURRENCIES),
  supplierId: optionalId,
  notes: text(1000),
});

export type CatalogItemInput = z.input<typeof catalogItemSchema>;

export const supplierSchema = z.object({
  name: text(160).min(2, "Name the supplier"),
  contactPerson: text(120),
  phone: text(40),
  email: z.union([z.literal(""), z.email("Enter a valid email address")]),
});

export type SupplierInput = z.input<typeof supplierSchema>;

export const budgetSettingsSchema = z.object({
  priceStaleDays: z.number({ error: "Enter a number of days" }).int("Use whole days").min(7, "At least 7 days").max(730, "At most 730 days"),
  allowBudgetSelfApproval: z.boolean(),
});

export type BudgetSettingsInput = z.input<typeof budgetSettingsSchema>;
