import type { Metadata } from "next";
import { Suspense } from "react";

import { CategoryDialogButton, CategoryList, ChurchBudgetSettingsForm, type CategoryRow } from "@/components/budget/category-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { loadBudgetSettings } from "@/lib/budget/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Budget settings" };

export default function BudgetSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
      <BudgetSettings />
    </Suspense>
  );
}

async function BudgetSettings() {
  const ctx = await getChurchContext();
  const supabase = await createClient();
  const [settings, categories] = await Promise.all([
    loadBudgetSettings(ctx.church.id),
    supabase
      .from("budget_categories")
      .select("id, name, description, is_active, budget_items(count), price_catalog(count), expenses(count)")
      .eq("church_id", ctx.church.id)
      .order("sort_order")
      .order("name"),
  ]);
  if (categories.error) throw new Error(`Budget categories failed to load: ${categories.error.message}`);

  const rows: CategoryRow[] = categories.data.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    isActive: c.is_active,
    usage: (c.budget_items[0]?.count ?? 0) + (c.price_catalog[0]?.count ?? 0) + (c.expenses[0]?.count ?? 0),
  }));
  const canEditCategories = can(ctx, "budgets.manage");

  return (
    <div className="grid max-w-4xl gap-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div className="grid gap-1.5">
            <CardTitle>Budget categories</CardTitle>
            <CardDescription>
              The order here is the default order on new budgets. Categories in use can be archived but not deleted.
            </CardDescription>
          </div>
          {canEditCategories && <CategoryDialogButton />}
        </CardHeader>
        <CardContent>
          <CategoryList categories={rows} canEdit={canEditCategories} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Prices and approvals</CardTitle>
          <CardDescription>Church-wide rules for the price catalog and budget approval.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChurchBudgetSettingsForm
            canEdit={can(ctx, "church.manage")}
            defaults={{ priceStaleDays: settings.priceStaleDays, allowBudgetSelfApproval: settings.allowBudgetSelfApproval }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
