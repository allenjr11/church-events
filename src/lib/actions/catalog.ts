"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { dbError, invalid, type ActionResult } from "@/lib/action-result";
import { can, resolveChurchContext, type ChurchContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import {
  budgetSettingsSchema,
  catalogItemSchema,
  categorySchema,
  supplierSchema,
  type BudgetSettingsInput,
  type CatalogItemInput,
  type CategoryInput,
  type SupplierInput,
} from "@/lib/validation/budget";

const FORBIDDEN: ActionResult<never> = { ok: false, error: "You do not have permission to do that." };
const uuid = z.uuid();

async function withPermission(permission: "catalog.manage" | "budgets.manage" | "church.manage"): Promise<ChurchContext | null> {
  const ctx = await resolveChurchContext();
  return can(ctx, permission) ? ctx : null;
}

function revalidateCatalog() {
  revalidatePath("/price-catalog");
  revalidatePath("/events", "layout");
}

// ---------------------------------------------------------------------------
// Price catalog
// ---------------------------------------------------------------------------

export async function saveCatalogItem(input: CatalogItemInput, itemId?: string): Promise<ActionResult> {
  const parsed = catalogItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (itemId !== undefined && !uuid.safeParse(itemId).success) return { ok: false, error: "Unknown catalog item." };
  const ctx = await withPermission("catalog.manage");
  if (!ctx) return FORBIDDEN;

  const v = parsed.data;
  const row = {
    item_name: v.itemName,
    category_id: v.categoryId || null,
    unit: v.unit,
    unit_price: v.unitPrice,
    currency: v.currency,
    supplier_id: v.supplierId || null,
    notes: v.notes || null,
  };
  const supabase = await createClient();
  const { data, error } = itemId
    ? await supabase.from("price_catalog").update(row).eq("id", itemId).eq("church_id", ctx.church.id).select("id")
    : await supabase.from("price_catalog").insert({ ...row, church_id: ctx.church.id }).select("id");
  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "This item already has a price for that unit.", fieldErrors: { itemName: ["Already in the catalog"] } };
    }
    if (error.code === "23503") return { ok: false, error: "The chosen category or supplier no longer exists." };
    return dbError(error, "We could not save the price.");
  }
  if (!data.length) return { ok: false, error: "This catalog item no longer exists." };

  revalidateCatalog();
  return { ok: true, message: itemId ? "Price updated." : `Added “${v.itemName}” to the catalog.` };
}

export async function confirmCatalogPrice(itemId: string): Promise<ActionResult> {
  if (!uuid.safeParse(itemId).success) return { ok: false, error: "Unknown catalog item." };
  const ctx = await withPermission("catalog.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("price_catalog")
    .update({ price_updated_at: new Date().toISOString() })
    .eq("id", itemId)
    .eq("church_id", ctx.church.id)
    .select("item_name");
  if (error) return dbError(error, "We could not confirm the price.");
  if (!data.length) return { ok: false, error: "This catalog item no longer exists." };

  revalidateCatalog();
  return { ok: true, message: `Confirmed the price of “${data[0].item_name}” as current.` };
}

export async function deleteCatalogItem(itemId: string): Promise<ActionResult> {
  if (!uuid.safeParse(itemId).success) return { ok: false, error: "Unknown catalog item." };
  const ctx = await withPermission("catalog.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("price_catalog")
    .delete()
    .eq("id", itemId)
    .eq("church_id", ctx.church.id)
    .select("item_name");
  if (error) return dbError(error, "We could not delete the price.");
  if (!data.length) return { ok: false, error: "This catalog item no longer exists." };

  revalidateCatalog();
  return { ok: true, message: `Deleted “${data[0].item_name}”. Budget items keep the price they already have.` };
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

export async function saveSupplier(input: SupplierInput, supplierId?: string): Promise<ActionResult> {
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (supplierId !== undefined && !uuid.safeParse(supplierId).success) return { ok: false, error: "Unknown supplier." };
  const ctx = await withPermission("catalog.manage");
  if (!ctx) return FORBIDDEN;

  const v = parsed.data;
  const row = { name: v.name, contact_person: v.contactPerson || null, phone: v.phone || null, email: v.email || null };
  const supabase = await createClient();
  const { data, error } = supplierId
    ? await supabase.from("suppliers").update(row).eq("id", supplierId).eq("church_id", ctx.church.id).select("id")
    : await supabase.from("suppliers").insert({ ...row, church_id: ctx.church.id }).select("id");
  if (error) {
    if (error.code === "23505") return { ok: false, error: "A supplier with this name already exists.", fieldErrors: { name: ["Already exists"] } };
    return dbError(error, "We could not save the supplier.");
  }
  if (!data.length) return { ok: false, error: "This supplier no longer exists." };

  revalidateCatalog();
  return { ok: true, message: supplierId ? "Supplier updated." : `Added supplier “${v.name}”.` };
}

export async function setSupplierActive(supplierId: string, active: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(supplierId).success) return { ok: false, error: "Unknown supplier." };
  const ctx = await withPermission("catalog.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .update({ is_active: Boolean(active) })
    .eq("id", supplierId)
    .eq("church_id", ctx.church.id)
    .select("name");
  if (error) return dbError(error, "We could not update the supplier.");
  if (!data.length) return { ok: false, error: "This supplier no longer exists." };

  revalidateCatalog();
  return { ok: true, message: active ? `Restored “${data[0].name}”.` : `Archived “${data[0].name}”. Existing prices keep the supplier.` };
}

// ---------------------------------------------------------------------------
// Church budget categories and settings
// ---------------------------------------------------------------------------

function revalidateCategories() {
  revalidatePath("/settings/budget");
  revalidatePath("/events", "layout");
  revalidatePath("/price-catalog");
}

export async function saveCategory(input: CategoryInput, categoryId?: string): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (categoryId !== undefined && !uuid.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const row = { name: parsed.data.name, description: parsed.data.description || null };
  let result;
  if (categoryId) {
    result = await supabase.from("budget_categories").update(row).eq("id", categoryId).eq("church_id", ctx.church.id).select("id");
  } else {
    const { data: top } = await supabase
      .from("budget_categories")
      .select("sort_order")
      .eq("church_id", ctx.church.id)
      .order("sort_order", { ascending: false })
      .limit(1);
    result = await supabase
      .from("budget_categories")
      .insert({ ...row, church_id: ctx.church.id, sort_order: (top?.[0]?.sort_order ?? 0) + 1 })
      .select("id");
  }
  if (result.error) {
    if (result.error.code === "23505") return { ok: false, error: "A category with this name already exists.", fieldErrors: { name: ["Already exists"] } };
    return dbError(result.error, "We could not save the category.");
  }
  if (!result.data.length) return { ok: false, error: "This category no longer exists." };

  revalidateCategories();
  return { ok: true, message: categoryId ? "Category renamed." : `Added category “${parsed.data.name}”.` };
}

export async function setCategoryActive(categoryId: string, active: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_categories")
    .update({ is_active: Boolean(active) })
    .eq("id", categoryId)
    .eq("church_id", ctx.church.id)
    .select("name");
  if (error) return dbError(error, "We could not update the category.");
  if (!data.length) return { ok: false, error: "This category no longer exists." };

  revalidateCategories();
  return {
    ok: true,
    message: active ? `Restored “${data[0].name}”.` : `Archived “${data[0].name}”. Budgets that use it keep it; new budgets will not offer it.`,
  };
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  if (!uuid.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const [items, expenses, catalog] = await Promise.all([
    supabase.from("budget_items").select("id", { count: "exact", head: true }).eq("category_id", categoryId),
    supabase.from("expenses").select("id", { count: "exact", head: true }).eq("category_id", categoryId),
    supabase.from("price_catalog").select("id", { count: "exact", head: true }).eq("category_id", categoryId),
  ]);
  if ((items.count ?? 0) + (expenses.count ?? 0) + (catalog.count ?? 0) > 0) {
    return { ok: false, error: "This category is used by budget items, expenses or catalog prices. Archive it instead." };
  }
  const { data, error } = await supabase
    .from("budget_categories")
    .delete()
    .eq("id", categoryId)
    .eq("church_id", ctx.church.id)
    .select("name");
  if (error) return dbError(error, "We could not delete the category.");
  if (!data.length) return { ok: false, error: "This category no longer exists." };

  revalidateCategories();
  return { ok: true, message: `Deleted “${data[0].name}”.` };
}

export async function moveCategory(categoryId: string, dir: "up" | "down"): Promise<ActionResult> {
  if (!uuid.safeParse(categoryId).success || !z.enum(["up", "down"]).safeParse(dir).success) return { ok: false, error: "Unknown category." };
  const ctx = await withPermission("budgets.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_categories")
    .select("id")
    .eq("church_id", ctx.church.id)
    .order("sort_order")
    .order("name");
  if (error) return dbError(error, "We could not reorder the categories.");
  const ids = data.map((d) => d.id);
  const at = ids.indexOf(categoryId);
  const to = dir === "up" ? at - 1 : at + 1;
  if (at < 0 || to < 0 || to >= ids.length) return { ok: true };
  [ids[at], ids[to]] = [ids[to], ids[at]];
  const { error: rpcError } = await supabase.rpc("reorder_budget_categories", { p_church_id: ctx.church.id, p_category_ids: ids });
  if (rpcError) return dbError(rpcError, "We could not reorder the categories.");

  revalidateCategories();
  return { ok: true };
}

export async function saveBudgetSettings(input: BudgetSettingsInput): Promise<ActionResult> {
  const parsed = budgetSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await withPermission("church.manage");
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { error } = await supabase
    .from("churches")
    .update({ price_stale_days: parsed.data.priceStaleDays, allow_budget_self_approval: parsed.data.allowBudgetSelfApproval })
    .eq("id", ctx.church.id);
  if (error) return dbError(error, "We could not save the budget settings.");

  revalidatePath("/settings/budget");
  revalidateCatalog();
  return { ok: true, message: "Budget settings saved." };
}
