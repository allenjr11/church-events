import { formatDistanceToNowStrict } from "date-fns";
import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState, PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { BUDGET_SCOPES, loadBudgetsOverview, type BudgetScope } from "@/lib/budget/data";
import { formatDateRange, formatMoney, todayIn } from "@/lib/format";
import { EVENT_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Budgets" };

export default function BudgetsPage({ searchParams }: PageProps<"/budgets">) {
  return (
    <>
      <PageHeader title="Budgets" description="Planned, approved and spent amounts for every event, and budgets waiting for approval." />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Budgets searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Budgets({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await getChurchContext();
  const raw = (await searchParams).scope;
  const scope: BudgetScope = typeof raw === "string" && raw in BUDGET_SCOPES ? (raw as BudgetScope) : "active";
  const rows = await loadBudgetsOverview(ctx, scope, todayIn(ctx.church.timezone));
  const pending = rows.filter((r) => r.pending);
  const canApprove = can(ctx, "budgets.approve");

  // Sums only make sense per currency.
  const byCurrency = new Map<string, { planned: number; approved: number; spent: number }>();
  for (const r of rows) {
    const t = byCurrency.get(r.currency) ?? { planned: 0, approved: 0, spent: 0 };
    t.planned += r.totals.grandTotal;
    t.approved += r.totals.approved ?? 0;
    t.spent += r.totals.actual;
    byCurrency.set(r.currency, t);
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-3" data-testid="budgets-summary">
        {[...byCurrency].map(([currency, t]) => (
          <Card key={currency} className="gap-1 py-4 sm:col-span-3">
            <CardContent className="grid gap-3 px-4 sm:grid-cols-3">
              <Stat label={`Planned (${currency})`} value={formatMoney(t.planned, currency)} />
              <Stat label="Approved" value={formatMoney(t.approved, currency)} />
              <Stat label="Spent" value={formatMoney(t.spent, currency)} />
            </CardContent>
          </Card>
        ))}
      </div>

      {pending.length > 0 && (
        <Card id="pending">
          <CardHeader>
            <CardTitle>Waiting for approval</CardTitle>
            <CardDescription>{canApprove ? "Open a budget to approve or reject it." : "An approver will review these budgets."}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-xl border" data-testid="pending-budgets">
              {pending.map((r) => (
                <li key={r.id}>
                  <Link href={`/events/${r.id}/budget#approval`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-muted/40">
                    <span>
                      <span className="font-medium">{r.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        Submitted {formatDistanceToNowStrict(new Date(r.pending!.requestedAt), { addSuffix: true })}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatMoney(r.pending!.amount, r.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b py-4">
          <CardTitle>Event budgets</CardTitle>
          <nav aria-label="Budget scope" className="flex gap-1">
            {Object.entries(BUDGET_SCOPES).map(([key, label]) => (
              <Link
                key={key}
                href={key === "active" ? "/budgets" : `/budgets?scope=${key}`}
                aria-current={scope === key ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1 text-sm",
                  scope === key ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        </CardHeader>
        {rows.length === 0 ? (
          <CardContent className="py-6">
            <EmptyState icon={<Wallet className="size-5" />} title="No events here" description="Budgets appear here once events are created." />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm" data-testid="budgets-table">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Event</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 text-right font-medium">Planned</th>
                  <th className="px-3 py-2.5 text-right font-medium">Approved</th>
                  <th className="px-3 py-2.5 text-right font-medium">Spent</th>
                  <th className="px-3 py-2.5 text-right font-medium">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const status = EVENT_STATUS[r.status];
                  const t = r.totals;
                  return (
                    <tr key={r.id}>
                      <td className="px-5 py-3">
                        <Link href={`/events/${r.id}/budget`} className="font-medium hover:underline">
                          {r.name}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {formatDateRange(r.startDate, r.endDate)}
                          {t.unpricedCount > 0 && ` · ${t.unpricedCount} unpriced`}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{t.itemCount ? formatMoney(t.grandTotal, r.currency) : "—"}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{t.approved === null ? "—" : formatMoney(t.approved, r.currency)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{t.actual ? formatMoney(t.actual, r.currency) : "—"}</td>
                      <td className={cn("px-3 py-3 text-right tabular-nums", t.remaining !== null && t.remaining < 0 && "font-semibold text-destructive")}>
                        {t.remaining === null ? "—" : formatMoney(t.remaining, r.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
