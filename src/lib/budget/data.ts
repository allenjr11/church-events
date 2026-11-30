import "server-only";

import { cache } from "react";

import type { ChurchContext } from "@/lib/auth/context";
import type { EventDetail } from "@/lib/events/data";
import { loadTemplates } from "@/lib/events/data";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { isStale } from "./prices";
import { computeBudget, type BudgetLine } from "./totals";

type Tables = Database["public"]["Tables"];
type Enums = Database["public"]["Enums"];

export type BudgetSettings = { priceStaleDays: number; allowBudgetSelfApproval: boolean };

export const loadBudgetSettings = cache(async (churchId: string): Promise<BudgetSettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("churches")
    .select("price_stale_days, allow_budget_self_approval")
    .eq("id", churchId)
    .single();
  if (error) throw new Error(`Budget settings failed to load: ${error.message}`);
  return { priceStaleDays: data.price_stale_days, allowBudgetSelfApproval: data.allow_budget_self_approval };
});

export type ChurchCategory = Pick<Tables["budget_categories"]["Row"], "id" | "key" | "name" | "description" | "sort_order" | "is_active">;

export async function loadChurchCategories(ctx: ChurchContext): Promise<ChurchCategory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_categories")
    .select("id, key, name, description, sort_order, is_active")
    .eq("church_id", ctx.church.id)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(`Budget categories failed to load: ${error.message}`);
  return data;
}

export type SupplierOption = { id: string; name: string };

export type CatalogOption = {
  id: string;
  itemName: string;
  unit: string;
  unitPrice: number;
  currency: string | null;
  categoryId: string | null;
  supplierId: string | null;
  priceUpdatedAt: string;
};

async function loadPickers(ctx: ChurchContext) {
  const supabase = await createClient();
  const [suppliers, catalog] = await Promise.all([
    supabase.from("suppliers").select("id, name").eq("church_id", ctx.church.id).eq("is_active", true).order("name"),
    supabase
      .from("price_catalog")
      .select("id, item_name, unit, unit_price, currency, category_id, supplier_id, price_updated_at")
      .eq("church_id", ctx.church.id)
      .order("item_name")
      .limit(1000),
  ]);
  if (suppliers.error) throw new Error(suppliers.error.message);
  if (catalog.error) throw new Error(catalog.error.message);
  return {
    suppliers: suppliers.data as SupplierOption[],
    catalog: catalog.data.map(
      (c): CatalogOption => ({
        id: c.id,
        itemName: c.item_name,
        unit: c.unit,
        unitPrice: Number(c.unit_price),
        currency: c.currency,
        categoryId: c.category_id,
        supplierId: c.supplier_id,
        priceUpdatedAt: c.price_updated_at,
      }),
    ),
  };
}

export type BudgetItem = {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  quantity: number;
  unit: string | null;
  unitPrice: number | null;
  total: number | null;
  priceSource: Enums["price_source"];
  pricedAt: string | null;
  quantitySource: "calculated" | "manual";
  calculator: string | null;
  explanation: string | null;
  status: Enums["budget_item_status"];
  notes: string | null;
  supplier: { id: string; name: string } | null;
  catalog: { id: string; itemName: string; unit: string; unitPrice: number; currency: string | null; priceUpdatedAt: string } | null;
};

export type Approval = {
  id: string;
  status: Enums["approval_status"];
  amount: number;
  subtotal: number | null;
  contingencyPct: number | null;
  currency: string | null;
  itemCount: number | null;
  notes: string | null;
  decisionNotes: string | null;
  requestedAt: string;
  decidedAt: string | null;
  requestedBy: string | null;
  requester: string | null;
  decider: string | null;
};

export async function loadEventBudget(ctx: ChurchContext, event: EventDetail) {
  const supabase = await createClient();
  const [layout, items, approvals, expenses, categories, pickers, templates, settings] = await Promise.all([
    supabase
      .from("event_budget_categories")
      .select("category_id, sort_order")
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id)
      .order("sort_order"),
    supabase
      .from("budget_items")
      .select(
        "id, category_id, name, description, quantity, unit, unit_price, total, price_source, priced_at, quantity_source, calculator, assumption_note, status, notes, supplier:suppliers!budget_items_supplier_id_church_id_fkey(id, name), catalog:price_catalog!budget_items_catalog_item_id_church_id_fkey(id, item_name, unit, unit_price, currency, price_updated_at)",
      )
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("budget_approvals")
      .select(
        "id, status, amount, subtotal, contingency_pct, currency, item_count, notes, decision_notes, requested_at, decided_at, requested_by, requester:profiles!budget_approvals_requested_by_fkey(full_name, email), decider:profiles!budget_approvals_decided_by_fkey(full_name, email)",
      )
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id)
      .order("requested_at", { ascending: false }),
    supabase
      .from("expenses")
      .select("amount, category_id")
      .eq("event_id", event.id)
      .eq("church_id", ctx.church.id)
      .eq("approval_status", "approved"),
    loadChurchCategories(ctx),
    loadPickers(ctx),
    loadTemplates(ctx),
    loadBudgetSettings(ctx.church.id),
  ]);
  for (const r of [layout, items, approvals, expenses]) {
    if (r.error) throw new Error(`Budget failed to load: ${r.error.message}`);
  }

  const budgetItems: BudgetItem[] = items.data!.map((i) => ({
    id: i.id,
    categoryId: i.category_id,
    name: i.name,
    description: i.description,
    quantity: Number(i.quantity),
    unit: i.unit,
    unitPrice: i.unit_price === null ? null : Number(i.unit_price),
    total: i.total === null ? null : Number(i.total),
    priceSource: i.price_source,
    pricedAt: i.priced_at,
    quantitySource: i.quantity_source as BudgetItem["quantitySource"],
    calculator: i.calculator,
    explanation: i.assumption_note,
    status: i.status,
    notes: i.notes,
    supplier: i.supplier,
    catalog: i.catalog && {
      id: i.catalog.id,
      itemName: i.catalog.item_name,
      unit: i.catalog.unit,
      unitPrice: Number(i.catalog.unit_price),
      currency: i.catalog.currency,
      priceUpdatedAt: i.catalog.price_updated_at,
    },
  }));

  const actualByCategory = new Map<string | null, number>();
  let actual = 0;
  for (const x of expenses.data!) {
    actual += Number(x.amount);
    actualByCategory.set(x.category_id, (actualByCategory.get(x.category_id) ?? 0) + Number(x.amount));
  }

  const contingencyPct = Number(event.contingency_pct ?? ctx.church.defaultContingencyPct);
  const categoryOrder = layout.data!.map((l) => l.category_id);
  const totals = computeBudget({
    items: budgetItems.map((i): BudgetLine => ({ id: i.id, categoryId: i.categoryId, quantity: i.quantity, unitPrice: i.unitPrice, status: i.status })),
    categoryOrder,
    contingencyPct,
    approvedBudget: event.approved_budget === null ? null : Number(event.approved_budget),
    actualSpend: actual,
  });

  return {
    currency: event.currency ?? ctx.church.currency,
    usesChurchContingency: event.contingency_pct === null,
    categoryOrder,
    items: budgetItems,
    totals,
    actualByCategory: Object.fromEntries([...actualByCategory].map(([k, v]) => [k ?? "", v])),
    approvals: approvals.data!.map(
      (a): Approval => ({
        id: a.id,
        status: a.status,
        amount: Number(a.amount),
        subtotal: a.subtotal === null ? null : Number(a.subtotal),
        contingencyPct: a.contingency_pct === null ? null : Number(a.contingency_pct),
        currency: a.currency,
        itemCount: a.item_count,
        notes: a.notes,
        decisionNotes: a.decision_notes,
        requestedAt: a.requested_at,
        decidedAt: a.decided_at,
        requestedBy: a.requested_by,
        requester: a.requester ? a.requester.full_name || a.requester.email : null,
        decider: a.decider ? a.decider.full_name || a.decider.email : null,
      }),
    ),
    categories,
    ...pickers,
    templates: templates.map((t) => ({ id: t.id, name: t.name, isSystem: t.isSystem, categoryKeys: t.config.budgetCategories })),
    settings,
  };
}

export type EventBudget = Awaited<ReturnType<typeof loadEventBudget>>;

// ---------------------------------------------------------------------------
// Budgets overview (all events)
// ---------------------------------------------------------------------------

export const BUDGET_SCOPES = { active: "Upcoming & ongoing", past: "Past", all: "All events" } as const;
export type BudgetScope = keyof typeof BUDGET_SCOPES;

export async function loadBudgetsOverview(ctx: ChurchContext, scope: BudgetScope, today: string) {
  const supabase = await createClient();
  let query = supabase
    .from("events")
    .select(
      "id, name, status, start_date, end_date, currency, contingency_pct, approved_budget, budget_items(quantity, unit_price, status, category_id), budget_approvals(id, status, amount, requested_at)",
    )
    .eq("church_id", ctx.church.id)
    .neq("status", "cancelled");
  if (scope === "active") query = query.gte("end_date", today);
  if (scope === "past") query = query.lt("end_date", today);
  const [events, expenses] = await Promise.all([
    query.order("start_date", { ascending: scope !== "past" }).limit(500),
    supabase.from("expenses").select("event_id, amount").eq("church_id", ctx.church.id).eq("approval_status", "approved"),
  ]);
  if (events.error) throw new Error(`Budgets failed to load: ${events.error.message}`);
  if (expenses.error) throw new Error(`Budgets failed to load: ${expenses.error.message}`);

  const spent = new Map<string, number>();
  for (const x of expenses.data) if (x.event_id) spent.set(x.event_id, (spent.get(x.event_id) ?? 0) + Number(x.amount));

  return events.data.map((e) => {
    const totals = computeBudget({
      items: e.budget_items.map((i, idx) => ({
        id: String(idx),
        categoryId: i.category_id,
        quantity: Number(i.quantity),
        unitPrice: i.unit_price === null ? null : Number(i.unit_price),
        status: i.status,
      })),
      categoryOrder: [],
      contingencyPct: Number(e.contingency_pct ?? ctx.church.defaultContingencyPct),
      approvedBudget: e.approved_budget === null ? null : Number(e.approved_budget),
      actualSpend: spent.get(e.id) ?? 0,
    });
    const pending = e.budget_approvals.find((a) => a.status === "pending") ?? null;
    return {
      id: e.id,
      name: e.name,
      status: e.status,
      startDate: e.start_date,
      endDate: e.end_date,
      currency: e.currency ?? ctx.church.currency,
      totals,
      pending: pending && { id: pending.id, amount: Number(pending.amount), requestedAt: pending.requested_at },
    };
  });
}

// ---------------------------------------------------------------------------
// Price catalog
// ---------------------------------------------------------------------------

export type CatalogParams = { q: string; category: string; stale: boolean };

export function parseCatalogParams(raw: Record<string, string | string[] | undefined>): CatalogParams {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const category = one(raw.category);
  return {
    q: one(raw.q).trim().slice(0, 100),
    category: /^[0-9a-f-]{36}$/i.test(category) || category === "none" ? category : "",
    stale: one(raw.stale) === "1",
  };
}

export type CatalogRow = CatalogOption & {
  notes: string | null;
  category: string | null;
  supplier: string | null;
  usedBy: number;
  stale: boolean;
};

export async function loadCatalog(ctx: ChurchContext, p: CatalogParams, staleDays: number) {
  const supabase = await createClient();
  let query = supabase
    .from("price_catalog")
    .select(
      "id, item_name, unit, unit_price, currency, category_id, supplier_id, notes, price_updated_at, category:budget_categories!price_catalog_category_id_church_id_fkey(name), supplier:suppliers!price_catalog_supplier_id_church_id_fkey(name), budget_items(count)",
    )
    .eq("church_id", ctx.church.id);
  if (p.q) {
    const term = p.q.replace(/[%_,()\\]/g, " ").trim();
    if (term) query = query.or(`item_name.ilike.%${term}%,notes.ilike.%${term}%`);
  }
  if (p.category === "none") query = query.is("category_id", null);
  else if (p.category) query = query.eq("category_id", p.category);
  const cutoff = new Date(Date.now() - staleDays * 86_400_000).toISOString();
  if (p.stale) query = query.lt("price_updated_at", cutoff);

  const [rows, totalStale] = await Promise.all([
    query.order("item_name").limit(1000),
    supabase.from("price_catalog").select("id", { count: "exact", head: true }).eq("church_id", ctx.church.id).lt("price_updated_at", cutoff),
  ]);
  if (rows.error) throw new Error(`Price catalog failed to load: ${rows.error.message}`);
  const now = new Date();
  return {
    rows: rows.data.map(
      (c): CatalogRow => ({
        id: c.id,
        itemName: c.item_name,
        unit: c.unit,
        unitPrice: Number(c.unit_price),
        currency: c.currency,
        categoryId: c.category_id,
        supplierId: c.supplier_id,
        priceUpdatedAt: c.price_updated_at,
        notes: c.notes,
        category: c.category?.name ?? null,
        supplier: c.supplier?.name ?? null,
        usedBy: c.budget_items[0]?.count ?? 0,
        stale: isStale(c.price_updated_at, staleDays, now),
      }),
    ),
    staleCount: totalStale.count ?? 0,
  };
}

export async function loadSuppliers(ctx: ChurchContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("id, name, contact_person, phone, email, is_active, price_catalog(count)")
    .eq("church_id", ctx.church.id)
    .order("name");
  if (error) throw new Error(`Suppliers failed to load: ${error.message}`);
  return data.map((s) => ({
    id: s.id,
    name: s.name,
    contactPerson: s.contact_person,
    phone: s.phone,
    email: s.email,
    isActive: s.is_active,
    prices: s.price_catalog[0]?.count ?? 0,
  }));
}
