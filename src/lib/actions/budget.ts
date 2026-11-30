"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { dbError, invalid, type ActionResult } from "@/lib/action-result";
import { can, resolveChurchContext, type ChurchContext } from "@/lib/auth/context";
import { CALCULATORS, runCalculator } from "@/lib/budget/calculators";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import {
  approvalDecisionSchema,
  approvalRequestSchema,
  budgetItemSchema,
  calculatorRequestSchema,
  eventBudgetSettingsSchema,
  priceChoiceSchema,
  type ApprovalDecisionInput,
  type BudgetItemInput,
  type CalculatorRequest,
  type EventBudgetSettingsInput,
} from "@/lib/validation/budget";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const FORBIDDEN: ActionResult<never> = { ok: false, error: "You do not have permission to do that." };
const uuid = z.uuid();
const direction = z.enum(["up", "down"]);

async function withPermission(permission: "budgets.manage" | "budgets.approve"): Promise<ChurchContext | null> {
  const ctx = await resolveChurchContext();
  return can(ctx, permission) ? ctx : null;
}

function revalidateBudget(eventId: string) {
  revalidatePath(`/events/${eventId}`, "layout");
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
}

async function budgetEvent(supabase: Supabase, ctx: ChurchContext, eventId: string) {
  const { data } = await supabase
    .from("events")
    .select("id, currency, status")
    .eq("id", eventId)
    .eq("church_id", ctx.church.id)
    .maybeSingle();
  return data ? { ...data, currency: data.currency ?? ctx.church.currency } : null;
}

type ResolvedPrice = {
  unit_price: number | null;
  price_source: "user_entered" | "catalog" | "estimate";
  catalog_item_id: string | null;
  catalogSupplierId: string | null;
};

/** Catalog prices are always re-read here; the client only says which catalog item it chose. */
async function resolvePrice(
  supabase: Supabase,
  ctx: ChurchContext,
  currency: string,
  choice: z.output<typeof priceChoiceSchema>,
): Promise<ResolvedPrice | { error: string }> {
  switch (choice.priceMode) {
    case "none":
      return { unit_price: null, price_source: "user_entered", catalog_item_id: null, catalogSupplierId: null };
    case "user_entered":
    case "estimate":
      return { unit_price: choice.unitPrice, price_source: choice.priceMode, catalog_item_id: null, catalogSupplierId: null };
    case "catalog": {
      const { data } = await supabase
        .from("price_catalog")
        .select("id, unit_price, currency, supplier_id")
        .eq("id", choice.catalogItemId)
        .eq("church_id", ctx.church.id)
        .maybeSingle();
      if (!data) return { error: "That catalog price no longer exists. Choose another." };
      if (data.currency && data.currency !== currency) {
        return { error: `That catalog price is in ${data.currency} but this budget is in ${currency}.` };
      }
      return { unit_price: Number(data.unit_price), price_source: "catalog", catalog_item_id: data.id, catalogSupplierId: data.supplier_id };
    }
  }
}

async function nextSortOrder(supabase: Supabase, eventId: string, categoryId: string | null) {
  let q = supabase.from("budget_items").select("sort_order").eq("event_id", eventId).order("sort_order", { ascending: false }).limit(1);
  q = categoryId ? q.eq("category_id", categoryId) : q.is("category_id", null);
  const { data } = await q;
  return (data?.[0]?.sort_order ?? 0) + 1;
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export async function saveBudgetItem(eventId: string, input: BudgetItemInput, itemId?: string): Promise<ActionResult> {
  const parsed = budgetItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success || (itemId !== undefined && !uuid.safeParse(itemId).success)) {
    return { ok: false, error: "Unknown budget item." };
  }
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const event = await budgetEvent(supabase, ctx, eventId);
  if (!event) return { ok: false, error: "This event no longer exists." };
  const v = parsed.data;
  const price = await resolvePrice(supabase, ctx, event.currency, v);
  if ("error" in price) return { ok: false, error: price.error, fieldErrors: { catalogItemId: [price.error] } };

  const row = {
    category_id: v.categoryId || null,
    name: v.name,
    description: v.description || null,
    quantity: v.quantity,
    unit: v.unit || null,
    unit_price: price.unit_price,
    price_source: price.price_source,
    catalog_item_id: price.catalog_item_id,
    supplier_id: v.supplierId || price.catalogSupplierId,
    notes: v.notes || null,
  };

  if (itemId) {
    const { data: existing } = await supabase
      .from("budget_items")
      .select("quantity, quantity_source, category_id")
      .eq("id", itemId)
      .eq("event_id", eventId)
      .maybeSingle();
    if (!existing) return { ok: false, error: "This budget item no longer exists." };
    const quantityEdited = Number(existing.quantity) !== v.quantity;
    const { error } = await supabase
      .from("budget_items")
      .update({
        ...row,
        ...(quantityEdited && existing.quantity_source === "calculated" ? { quantity_source: "manual" } : {}),
        ...(existing.category_id !== row.category_id ? { sort_order: await nextSortOrder(supabase, eventId, row.category_id) } : {}),
      })
      .eq("id", itemId)
      .eq("event_id", eventId);
    if (error) return dbError(error, "We could not update the item.");
  } else {
    const { error } = await supabase.from("budget_items").insert({
      ...row,
      church_id: ctx.church.id,
      event_id: eventId,
      sort_order: await nextSortOrder(supabase, eventId, row.category_id),
      created_by: ctx.user.id,
    });
    if (error) return dbError(error, "We could not add the item.");
  }

  revalidateBudget(eventId);
  return { ok: true, message: itemId ? "Item updated." : `Added “${v.name}”.` };
}

export async function deleteBudgetItem(eventId: string, itemId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(itemId).success) return { ok: false, error: "Unknown budget item." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_items")
    .delete()
    .eq("id", itemId)
    .eq("event_id", eventId)
    .eq("church_id", ctx.church.id)
    .select("name");
  if (error) return dbError(error, "We could not remove the item.");
  if (!data.length) return { ok: false, error: "This budget item no longer exists." };

  revalidateBudget(eventId);
  return { ok: true, message: `Removed “${data[0].name}”.` };
}

export async function moveBudgetItem(eventId: string, itemId: string, dir: "up" | "down"): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(itemId).success || !direction.safeParse(dir).success) {
    return { ok: false, error: "Unknown budget item." };
  }
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data: item } = await supabase
    .from("budget_items")
    .select("category_id")
    .eq("id", itemId)
    .eq("event_id", eventId)
    .eq("church_id", ctx.church.id)
    .maybeSingle();
  if (!item) return { ok: false, error: "This budget item no longer exists." };
  let q = supabase.from("budget_items").select("id").eq("event_id", eventId).order("sort_order").order("created_at");
  q = item.category_id ? q.eq("category_id", item.category_id) : q.is("category_id", null);
  const { data: siblings, error } = await q;
  if (error) return dbError(error, "We could not reorder the items.");

  const ids = siblings.map((s) => s.id);
  const at = ids.indexOf(itemId);
  const to = dir === "up" ? at - 1 : at + 1;
  if (at < 0 || to < 0 || to >= ids.length) return { ok: true };
  [ids[at], ids[to]] = [ids[to], ids[at]];
  const { error: reorderError } = await supabase.rpc("reorder_budget_items", { p_event_id: eventId, p_item_ids: ids });
  if (reorderError) return dbError(reorderError, "We could not reorder the items.");

  revalidateBudget(eventId);
  return { ok: true };
}

/** Re-prices an item from its linked catalog entry (after the catalog price changed). */
export async function applyCatalogPrice(eventId: string, itemId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(itemId).success) return { ok: false, error: "Unknown budget item." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const event = await budgetEvent(supabase, ctx, eventId);
  const { data: item } = await supabase
    .from("budget_items")
    .select("catalog_item_id")
    .eq("id", itemId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!event || !item) return { ok: false, error: "This budget item no longer exists." };
  if (!item.catalog_item_id) return { ok: false, error: "This item is not linked to a catalog price." };
  const price = await resolvePrice(supabase, ctx, event.currency, { priceMode: "catalog", unitPrice: null, catalogItemId: item.catalog_item_id });
  if ("error" in price) return { ok: false, error: price.error };

  const { error } = await supabase
    .from("budget_items")
    .update({ unit_price: price.unit_price, price_source: "catalog" })
    .eq("id", itemId)
    .eq("event_id", eventId);
  if (error) return dbError(error, "We could not update the price.");

  revalidateBudget(eventId);
  return { ok: true, message: "Price updated from the catalog." };
}

// ---------------------------------------------------------------------------
// Smart quantities
// ---------------------------------------------------------------------------

export async function addCalculatedItems(eventId: string, input: CalculatorRequest): Promise<ActionResult<{ count: number }>> {
  const parsed = calculatorRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const event = await budgetEvent(supabase, ctx, eventId);
  if (!event) return { ok: false, error: "This event no longer exists." };

  const { calculator, prices } = parsed.data;
  // Quantities are recalculated here from the inputs; the client's preview is not trusted.
  const result = runCalculator(calculator, parsed.data.inputs);
  if (!result.lines.length) return { ok: false, error: "These inputs do not produce any quantities. Check the numbers." };

  const { data: categories, error: catError } = await supabase
    .from("budget_categories")
    .select("id, key")
    .eq("church_id", ctx.church.id)
    .eq("is_active", true)
    .in("key", [...new Set(result.lines.map((l) => l.categoryKey))]);
  if (catError) return dbError(catError, "We could not add the items.");
  const categoryByKey = new Map(categories.map((c) => [c.key, c.id]));

  const assumptions = result.assumptions.join(" ");
  const rows = [];
  for (const line of result.lines) {
    const price = await resolvePrice(supabase, ctx, event.currency, prices[line.key] ?? { priceMode: "none", unitPrice: null, catalogItemId: "" });
    if ("error" in price) return { ok: false, error: `${line.name}: ${price.error}` };
    const categoryId = categoryByKey.get(line.categoryKey) ?? null;
    rows.push({
      church_id: ctx.church.id,
      event_id: eventId,
      category_id: categoryId,
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      unit_price: price.unit_price,
      price_source: price.price_source,
      catalog_item_id: price.catalog_item_id,
      supplier_id: price.catalogSupplierId,
      quantity_source: "calculated",
      calculator,
      calc_inputs: result.inputs as { [key: string]: Json },
      assumption_note: `${line.explanation}. ${assumptions}`.slice(0, 1000),
      sort_order: await nextSortOrder(supabase, eventId, categoryId),
      created_by: ctx.user.id,
    });
  }
  const { error } = await supabase.from("budget_items").insert(rows);
  if (error) return dbError(error, "We could not add the items.");

  revalidateBudget(eventId);
  const label = CALCULATORS[calculator].label.toLowerCase();
  return { ok: true, message: `Added ${rows.length} ${label} item${rows.length === 1 ? "" : "s"}.`, data: { count: rows.length } };
}

// ---------------------------------------------------------------------------
// Event categories
// ---------------------------------------------------------------------------

export async function addEventCategory(eventId: string, categoryId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data: top } = await supabase
    .from("event_budget_categories")
    .select("sort_order")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: false })
    .limit(1);
  const { error } = await supabase.from("event_budget_categories").insert({
    church_id: ctx.church.id,
    event_id: eventId,
    category_id: categoryId,
    sort_order: (top?.[0]?.sort_order ?? 0) + 1,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "This category is already in the budget." };
    if (error.code === "23503") return { ok: false, error: "That category or event no longer exists." };
    return dbError(error, "We could not add the category.");
  }
  revalidateBudget(eventId);
  return { ok: true, message: "Category added." };
}

export async function removeEventCategory(eventId: string, categoryId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { count } = await supabase
    .from("budget_items")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("category_id", categoryId);
  if (count) return { ok: false, error: "Move or remove this category's items first." };
  const { data, error } = await supabase
    .from("event_budget_categories")
    .delete()
    .eq("event_id", eventId)
    .eq("category_id", categoryId)
    .eq("church_id", ctx.church.id)
    .select("id");
  if (error) return dbError(error, "We could not remove the category.");
  if (!data.length) return { ok: false, error: "This category is not in the budget." };
  revalidateBudget(eventId);
  return { ok: true, message: "Category removed from this budget." };
}

export async function moveEventCategory(eventId: string, categoryId: string, dir: "up" | "down"): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(categoryId).success || !direction.safeParse(dir).success) {
    return { ok: false, error: "Unknown category." };
  }
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_budget_categories")
    .select("category_id")
    .eq("event_id", eventId)
    .eq("church_id", ctx.church.id)
    .order("sort_order")
    .order("created_at");
  if (error) return dbError(error, "We could not reorder the categories.");
  const ids = data.map((d) => d.category_id);
  const at = ids.indexOf(categoryId);
  const to = dir === "up" ? at - 1 : at + 1;
  if (at < 0 || to < 0 || to >= ids.length) return { ok: true };
  [ids[at], ids[to]] = [ids[to], ids[at]];
  const { error: rpcError } = await supabase.rpc("reorder_event_budget_categories", { p_event_id: eventId, p_category_ids: ids });
  if (rpcError) return dbError(rpcError, "We could not reorder the categories.");
  revalidateBudget(eventId);
  return { ok: true };
}

export async function applyTemplateCategories(eventId: string, templateId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(templateId).success) return { ok: false, error: "Unknown template." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_template_budget_categories", { p_event_id: eventId, p_template_id: templateId });
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "This event no longer exists." };
    return dbError(error, "We could not apply the template's categories.");
  }
  revalidateBudget(eventId);
  return {
    ok: true,
    message: data ? `Added ${data} categor${data === 1 ? "y" : "ies"} from the template.` : "The budget already has all of the template's categories.",
  };
}

// ---------------------------------------------------------------------------
// Currency and contingency
// ---------------------------------------------------------------------------

export async function saveEventBudgetSettings(eventId: string, input: EventBudgetSettingsInput): Promise<ActionResult> {
  const parsed = eventBudgetSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_event_budget_settings", {
    p_event_id: eventId,
    p_currency: v.currency,
    // The RPC treats null as "use the church default".
    p_contingency_pct: (v.useChurchContingency ? null : v.contingencyPct) as number,
  });
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "This event no longer exists." };
    return dbError(error, "We could not save the budget settings.");
  }
  revalidateBudget(eventId);
  return { ok: true, message: "Budget settings saved." };
}

// ---------------------------------------------------------------------------
// Approval workflow
// ---------------------------------------------------------------------------

export async function requestBudgetApproval(eventId: string, input: { notes: string }): Promise<ActionResult> {
  const parsed = approvalRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_budget_approval", { p_event_id: eventId, p_notes: parsed.data.notes });
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "This event no longer exists." };
    return dbError(error, "We could not submit the budget.");
  }
  revalidateBudget(eventId);
  revalidatePath("/notifications");
  return { ok: true, message: "Budget submitted for approval." };
}

export async function decideBudgetApproval(eventId: string, approvalId: string, input: ApprovalDecisionInput): Promise<ActionResult> {
  const parsed = approvalDecisionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(approvalId).success) return { ok: false, error: "Unknown budget request." };
  const ctx = await withPermission("budgets.approve");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_budget_approval", {
    p_approval_id: approvalId,
    p_status: parsed.data.decision,
    p_notes: parsed.data.notes,
  });
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "This budget request no longer exists." };
    return dbError(error, "We could not record the decision.");
  }
  revalidateBudget(eventId);
  revalidatePath("/events");
  return { ok: true, message: parsed.data.decision === "approved" ? "Budget approved." : "Budget rejected." };
}

export async function withdrawBudgetApproval(eventId: string, approvalId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(approvalId).success) return { ok: false, error: "Unknown budget request." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_approvals")
    .delete()
    .eq("id", approvalId)
    .eq("event_id", eventId)
    .eq("status", "pending")
    .select("id");
  if (error) return dbError(error, "We could not withdraw the request.");
  if (!data.length) return { ok: false, error: "Only the member who submitted a pending request can withdraw it." };
  revalidateBudget(eventId);
  return { ok: true, message: "Request withdrawn. The budget can be edited again." };
}
