/** Budget arithmetic shared by the budget tab, the budgets overview and tests. */

export type BudgetLine = {
  id: string;
  categoryId: string | null;
  quantity: number;
  unitPrice: number | null;
  status: "draft" | "proposed" | "approved" | "rejected";
};

export type CategoryTotal = { categoryId: string | null; subtotal: number; itemCount: number; unpriced: number };

export type BudgetTotals = {
  categories: CategoryTotal[];
  subtotal: number;
  contingencyPct: number;
  contingency: number;
  grandTotal: number;
  itemCount: number;
  unpricedCount: number;
  rejectedCount: number;
  approved: number | null;
  actual: number;
  /** Approved budget minus actual (approved) spending; null until a budget is approved. */
  remaining: number | null;
  /** Current grand total minus the approved budget; null until a budget is approved. */
  changeSinceApproval: number | null;
};

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export function lineTotal(quantity: number, unitPrice: number | null) {
  return unitPrice === null ? null : round2(quantity * unitPrice);
}

export function computeBudget(input: {
  items: BudgetLine[];
  categoryOrder: string[];
  contingencyPct: number;
  approvedBudget: number | null;
  actualSpend: number;
}): BudgetTotals {
  const byCategory = new Map<string | null, CategoryTotal>();
  for (const id of input.categoryOrder) byCategory.set(id, { categoryId: id, subtotal: 0, itemCount: 0, unpriced: 0 });

  let subtotal = 0;
  let unpricedCount = 0;
  let rejectedCount = 0;
  let itemCount = 0;
  for (const item of input.items) {
    if (item.status === "rejected") {
      rejectedCount++;
      continue;
    }
    itemCount++;
    const key = item.categoryId;
    const bucket = byCategory.get(key) ?? { categoryId: key, subtotal: 0, itemCount: 0, unpriced: 0 };
    byCategory.set(key, bucket);
    bucket.itemCount++;
    const total = lineTotal(item.quantity, item.unitPrice);
    if (total === null) {
      bucket.unpriced++;
      unpricedCount++;
    } else {
      bucket.subtotal = round2(bucket.subtotal + total);
      subtotal = round2(subtotal + total);
    }
  }

  const contingency = round2((subtotal * input.contingencyPct) / 100);
  const grandTotal = round2(subtotal + contingency);
  const approved = input.approvedBudget;
  return {
    categories: [...byCategory.values()],
    subtotal,
    contingencyPct: input.contingencyPct,
    contingency,
    grandTotal,
    itemCount,
    unpricedCount,
    rejectedCount,
    approved,
    actual: round2(input.actualSpend),
    remaining: approved === null ? null : round2(approved - input.actualSpend),
    changeSinceApproval: approved === null ? null : round2(grandTotal - approved),
  };
}
