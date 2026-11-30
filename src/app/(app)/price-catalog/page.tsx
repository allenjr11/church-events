import { formatDistanceToNowStrict } from "date-fns";
import { AlertTriangle, SearchX, Tags } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { AddCatalogItemButton, CatalogFilters, CatalogRowActions, SupplierActiveToggle, SupplierDialogButton } from "@/components/budget/catalog-controls";
import { EmptyState, PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { loadBudgetSettings, loadCatalog, loadChurchCategories, loadSuppliers, parseCatalogParams } from "@/lib/budget/data";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Price catalog" };

export default function PriceCatalogPage({ searchParams }: PageProps<"/price-catalog">) {
  return (
    <>
      <PageHeader
        title="Price catalog"
        description="Known prices from suppliers and past purchases. Budgets can use them, and old prices are flagged for checking."
        actions={
          <Suspense fallback={<Skeleton className="h-8 w-28" />}>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const ctx = await getChurchContext();
  if (!can(ctx, "catalog.manage")) return null;
  const [categories, suppliers] = await Promise.all([loadChurchCategories(ctx), loadSuppliers(ctx)]);
  return (
    <AddCatalogItemButton
      currency={ctx.church.currency}
      categories={categories.filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name }))}
      suppliers={suppliers.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}

async function Catalog({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await getChurchContext();
  const params = parseCatalogParams(await searchParams);
  const settings = await loadBudgetSettings(ctx.church.id);
  const [{ rows, staleCount }, categories, suppliers] = await Promise.all([
    loadCatalog(ctx, params, settings.priceStaleDays),
    loadChurchCategories(ctx),
    loadSuppliers(ctx),
  ]);
  const canEdit = can(ctx, "catalog.manage");
  const categoryOptions = categories.filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name }));
  const supplierOptions = suppliers.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }));
  const filtered = Boolean(params.q || params.category || params.stale);

  return (
    <div className="grid gap-6">
      {staleCount > 0 && (
        <p className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-sm" data-testid="stale-alert">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {staleCount} price{staleCount === 1 ? " is" : "s are"} older than {settings.priceStaleDays} days. Check with the supplier, then update the
          price or mark it as still valid.
        </p>
      )}
      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CatalogFilters params={params} categories={categoryOptions} />
        </CardHeader>
        {rows.length === 0 ? (
          <CardContent className="py-6">
            {filtered ? (
              <EmptyState icon={<SearchX className="size-5" />} title="No matching prices" description="Try another search or clear the filters." />
            ) : (
              <EmptyState
                icon={<Tags className="size-5" />}
                title="No prices yet"
                description="Add prices you have from suppliers so budgets can use them instead of guesses."
              />
            )}
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm" data-testid="catalog-table">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Item</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 text-right font-medium">Price</th>
                  <th className="px-3 py-2.5 font-medium">Updated</th>
                  <th className="px-3 py-2.5 text-right font-medium">Used by</th>
                  {canEdit && <th className="px-3 py-2.5" aria-label="Actions" />}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id} data-testid="catalog-row">
                    <td className="px-5 py-3">
                      <span className="font-medium">{r.itemName}</span>
                      {(r.supplier || r.notes) && (
                        <span className="block text-xs text-muted-foreground">{[r.supplier, r.notes].filter(Boolean).join(" · ")}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{r.category ?? "—"}</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatMoney(r.unitPrice, r.currency ?? ctx.church.currency)}
                      <span className="text-muted-foreground"> / {r.unit}</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={cn(r.stale && "text-warning")}>{formatDistanceToNowStrict(new Date(r.priceUpdatedAt), { addSuffix: true })}</span>
                      {r.stale && (
                        <Badge variant="warning" className="ml-2">
                          Stale
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{r.usedBy || "—"}</td>
                    {canEdit && (
                      <td className="px-3 py-2">
                        <CatalogRowActions item={r} stale={r.stale} categories={categoryOptions} suppliers={supplierOptions} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b py-4">
          <div className="grid gap-1.5">
            <CardTitle>Suppliers</CardTitle>
            <CardDescription>Archived suppliers stay on old prices and budgets but cannot be picked for new ones.</CardDescription>
          </div>
          {canEdit && <SupplierDialogButton label="Add supplier" />}
        </CardHeader>
        {suppliers.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No suppliers yet.</p>
        ) : (
          <ul className="divide-y" data-testid="supplier-list">
            {suppliers.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {s.name}
                    {!s.isActive && <Badge variant="muted">Archived</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[s.contactPerson, s.phone, s.email, `${s.prices} price${s.prices === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <SupplierDialogButton
                      label="Edit"
                      supplierId={s.id}
                      defaults={{ name: s.name, contactPerson: s.contactPerson ?? "", phone: s.phone ?? "", email: s.email ?? "" }}
                    />
                    <SupplierActiveToggle supplierId={s.id} active={s.isActive} name={s.name} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
