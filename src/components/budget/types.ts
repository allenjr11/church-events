import type { CatalogOption, SupplierOption } from "@/lib/budget/data";

/** Option lists the budget dialogs need, prepared on the server. */
export type BudgetPickers = {
  categories: { id: string; name: string }[];
  suppliers: SupplierOption[];
  catalog: CatalogOption[];
  currency: string;
  staleDays: number;
};
