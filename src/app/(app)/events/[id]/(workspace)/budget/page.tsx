import { differenceInCalendarDays, parseISO } from "date-fns";
import { AlertTriangle, Calculator, Lock, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ApprovalPanel } from "@/components/budget/approval-panel";
import {
  AddCategoryControl,
  AddItemButton,
  ApplyTemplateControl,
  BudgetSettingsForm,
  CategoryActions,
  ItemActions,
} from "@/components/budget/budget-controls";
import { CalculatorDialog } from "@/components/budget/calculator-dialog";
import type { BudgetPickers } from "@/components/budget/types";
import { EmptyState } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext, type ChurchContext } from "@/lib/auth/context";
import type { EventPlanningFacts } from "@/lib/budget/calculators";
import { loadEventBudget, type BudgetItem, type EventBudget } from "@/lib/budget/data";
import { PRICE_SOURCE_LABELS, priceAlerts, type PriceAlert } from "@/lib/budget/prices";
import { defaultAssumptions, plannedAttendance, readAssumptions } from "@/lib/events/assumptions";
import { getEvent, type EventDetail } from "@/lib/events/data";
import type { EventBudgetSettingsInput } from "@/lib/validation/budget";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Budget" };

const ITEM_STATUS = {
  draft: { label: "Draft", variant: "muted" },
  proposed: { label: "Submitted", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
} as const;

export default function BudgetPage({ params }: PageProps<"/events/[id]/budget">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
      <Budget params={params} />
    </Suspense>
  );
}

function planningFacts(ctx: ChurchContext, event: EventDetail): EventPlanningFacts {
  const a = readAssumptions(event.assumptions, defaultAssumptions(ctx.church));
  const days = event.duration_days ?? differenceInCalendarDays(parseISO(event.end_date), parseISO(event.start_date)) + 1;
  return {
    plannedAttendance: plannedAttendance(
      { expectedAttendees: event.expected_attendees, invitedGuests: event.invited_guests, vipCount: event.vip_count, speakersCount: event.speakers_count, days },
      a,
    ),
    days,
    volunteers: a.staffVolunteers,
    vipAndSpeakers: event.vip_count + event.speakers_count,
    mealsPerPerson: a.mealsPerPerson,
    volunteerMealsPerDay: a.staffMealsPerDay,
    waterBottlesPerPerson: a.waterBottlesPerPerson,
    softDrinksPerPerson: a.softDrinksPerPerson,
    teaServingsPerPerson: a.teaServingsPerPerson,
    foodReservePct: a.foodReservePct,
    extraAttendancePct: a.extraAttendancePct,
    transportPeople: a.transportPeople,
    vehicleCapacity: a.vehicleCapacity,
  };
}

async function Budget({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getChurchContext();
  const { id } = await params;
  const event = await getEvent(ctx.church.id, id);
  const b = await loadEventBudget(ctx, event);
  const { totals, currency } = b;
  const money = (n: number) => formatMoney(n, currency);
  const now = new Date();

  const pending = b.approvals.find((a) => a.status === "pending") ?? null;
  const closed = event.status === "completed" || event.status === "cancelled";
  const canManage = can(ctx, "budgets.manage");
  const editable = canManage && !pending && !closed;

  const categoryName = new Map(b.categories.map((c) => [c.id, c.name]));
  const activeCategories = b.categories.filter((c) => c.is_active);
  const pickers: BudgetPickers = {
    categories: activeCategories.map((c) => ({ id: c.id, name: c.name })),
    suppliers: b.suppliers,
    catalog: b.catalog,
    currency,
    staleDays: b.settings.priceStaleDays,
  };

  const alertsByItem = new Map<string, PriceAlert[]>(
    b.items.map((i) => [i.id, priceAlerts(i, { staleDays: b.settings.priceStaleDays, currency, now })]),
  );
  const countAlerts = (kind: PriceAlert["kind"]) => [...alertsByItem.values()].filter((list) => list.some((a) => a.kind === kind)).length;
  const staleCount = countAlerts("stale");
  const changedCount = countAlerts("catalog_changed");
  const mismatchCount = countAlerts("currency_mismatch");
  const overspent = totals.remaining !== null && totals.remaining < 0;

  const itemsByCategory = new Map<string, BudgetItem[]>();
  for (const item of b.items) {
    const key = item.categoryId ?? "";
    itemsByCategory.set(key, [...(itemsByCategory.get(key) ?? []), item]);
  }
  const sections = totals.categories.map((c) => ({ ...c, key: c.categoryId ?? "" }));
  for (const key of itemsByCategory.keys()) {
    if (!sections.some((s) => s.key === key)) sections.push({ categoryId: key || null, key, subtotal: 0, itemCount: 0, unpriced: 0 });
  }
  const layoutIds = new Set(b.categoryOrder);
  const addable = activeCategories.filter((c) => !layoutIds.has(c.id)).map((c) => ({ id: c.id, name: c.name }));
  const keyToName = Object.fromEntries(b.categories.map((c) => [c.key, c.name]));

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" data-testid="budget-summary">
        <Kpi label="Subtotal" value={money(totals.subtotal)} hint={`${formatNumber(totals.itemCount)} items`} />
        <Kpi label={`Contingency (${formatNumber(totals.contingencyPct)}%)`} value={money(totals.contingency)} hint={b.usesChurchContingency ? "Church default" : "Set for this event"} />
        <Kpi label="Grand total" value={money(totals.grandTotal)} hint={`Currency ${currency}`} strong />
        <Kpi
          label="Approved budget"
          value={totals.approved === null ? "Not approved" : money(totals.approved)}
          hint={
            totals.changeSinceApproval
              ? `${totals.changeSinceApproval > 0 ? "+" : "−"}${money(Math.abs(totals.changeSinceApproval))} since approval`
              : totals.approved === null
                ? "Request approval when ready"
                : "Matches the current budget"
          }
        />
        <Kpi
          label="Remaining"
          value={totals.remaining === null ? "—" : money(totals.remaining)}
          hint={`${money(totals.actual)} spent (approved expenses)`}
          tone={overspent ? "danger" : undefined}
        />
      </div>

      <BudgetAlerts
        items={[
          pending && { tone: "info", icon: Lock, text: "This budget is awaiting approval and is locked. Withdraw the request to make changes." },
          totals.unpricedCount > 0 && {
            tone: "warning",
            icon: AlertTriangle,
            text: `${totals.unpricedCount} item${totals.unpricedCount === 1 ? " has" : "s have"} no price yet and ${totals.unpricedCount === 1 ? "is" : "are"} not in the totals.`,
          },
          staleCount > 0 && {
            tone: "warning",
            icon: AlertTriangle,
            text: `${staleCount} catalog price${staleCount === 1 ? " is" : "s are"} older than ${b.settings.priceStaleDays} days. Confirm ${staleCount === 1 ? "it" : "them"} with the supplier.`,
          },
          changedCount > 0 && {
            tone: "info",
            icon: AlertTriangle,
            text: `${changedCount} item${changedCount === 1 ? "'s" : "s'"} catalog price changed after it was added. Use “Use current catalog price” to update.`,
          },
          mismatchCount > 0 && {
            tone: "warning",
            icon: AlertTriangle,
            text: `${mismatchCount} item${mismatchCount === 1 ? " uses" : "s use"} a catalog price in another currency.`,
          },
          totals.changeSinceApproval !== null &&
            totals.changeSinceApproval !== 0 &&
            !pending && {
              tone: "warning",
              icon: AlertTriangle,
              text: `The budget changed by ${money(totals.changeSinceApproval)} since it was approved. Request approval again to update the approved budget.`,
            },
          overspent && {
            tone: "danger",
            icon: AlertTriangle,
            text: `Approved spending is ${money(Math.abs(totals.remaining!))} over the approved budget.`,
          },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <AddItemButton eventId={event.id} pickers={pickers} disabled={!editable} />
              <CalculatorDialog eventId={event.id} facts={planningFacts(ctx, event)} pickers={pickers} categoryNames={keyToName} disabled={!editable} />
              <span className="ml-auto">
                <BudgetSettingsForm
                  eventId={event.id}
                  disabled={!editable}
                  churchContingency={ctx.church.defaultContingencyPct}
                  defaults={{
                    currency: currency as EventBudgetSettingsInput["currency"],
                    useChurchContingency: b.usesChurchContingency,
                    contingencyPct: totals.contingencyPct,
                  }}
                />
              </span>
            </div>
          )}

          {sections.length === 0 ? (
            <Card>
              <CardContent className="py-6">
                <EmptyState
                  icon={<Wallet className="size-5" />}
                  title="No budget yet"
                  description="Add items one by one, use smart quantities from the event's attendance, or start from a template's categories."
                />
              </CardContent>
            </Card>
          ) : (
            sections.map((s, idx) => (
              <CategorySection
                key={s.key}
                eventId={event.id}
                name={s.categoryId ? (categoryName.get(s.categoryId) ?? "Unknown category") : "Uncategorised"}
                section={s}
                items={itemsByCategory.get(s.key) ?? []}
                alerts={alertsByItem}
                money={money}
                pickers={pickers}
                editable={editable}
                actual={b.actualByCategory[s.key] ?? 0}
                inLayout={Boolean(s.categoryId && layoutIds.has(s.categoryId))}
                isFirst={idx === 0}
                isLast={idx === sections.filter((x) => x.categoryId && layoutIds.has(x.categoryId)).length - 1}
              />
            ))
          )}
        </div>

        <div className="grid content-start gap-6">
          <ApprovalPanel
            eventId={event.id}
            approvals={b.approvals}
            currency={currency}
            grandTotal={totals.grandTotal}
            itemCount={totals.itemCount}
            unpricedCount={totals.unpricedCount}
            canManage={canManage}
            canApprove={can(ctx, "budgets.approve")}
            userId={ctx.user.id}
            allowSelfApproval={b.settings.allowBudgetSelfApproval}
            closed={closed}
          />
          {editable && (
            <Card>
              <CardHeader>
                <CardTitle>Categories</CardTitle>
                <CardDescription>Reorder categories with the arrows on each section. Empty categories can be removed.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <AddCategoryControl eventId={event.id} options={addable} />
                <ApplyTemplateControl
                  eventId={event.id}
                  templates={b.templates.map((t) => ({ id: t.id, name: t.name, isSystem: t.isSystem, categoryCount: t.categoryKeys.filter((k) => k !== "contingency").length }))}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, hint, strong, tone }: { label: string; value: string; hint: string; strong?: boolean; tone?: "danger" }) {
  return (
    <Card className={cn("gap-1 py-4", strong && "border-primary/30 bg-accent/40")}>
      <CardContent className="grid gap-1 px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn("text-lg font-semibold tabular-nums", tone === "danger" && "text-destructive")}>{value}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

type AlertLine = { tone: "info" | "warning" | "danger"; icon: typeof AlertTriangle; text: string };

function BudgetAlerts({ items }: { items: (AlertLine | false | null)[] }) {
  const list = items.filter((x): x is AlertLine => Boolean(x));
  if (!list.length) return null;
  return (
    <ul className="grid gap-2" data-testid="budget-alerts">
      {list.map((a) => (
        <li
          key={a.text}
          className={cn(
            "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
            a.tone === "danger" && "border-destructive/20 bg-danger-soft text-destructive",
            a.tone === "warning" && "border-warning/20 bg-warning-soft",
            a.tone === "info" && "border-info/20 bg-info-soft",
          )}
        >
          <a.icon className="mt-0.5 size-4 shrink-0" />
          {a.text}
        </li>
      ))}
    </ul>
  );
}

function CategorySection({
  eventId,
  name,
  section,
  items,
  alerts,
  money,
  pickers,
  editable,
  actual,
  inLayout,
  isFirst,
  isLast,
}: {
  eventId: string;
  name: string;
  section: EventBudget["totals"]["categories"][number];
  items: BudgetItem[];
  alerts: Map<string, PriceAlert[]>;
  money: (n: number) => string;
  pickers: BudgetPickers;
  editable: boolean;
  actual: number;
  inLayout: boolean;
  isFirst: boolean;
  isLast: boolean;
}) {
  return (
    <Card className="gap-0 py-0" data-testid="budget-category" aria-label={name}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b py-3">
        <div>
          <CardTitle className="text-base">{name}</CardTitle>
          <CardDescription>
            {money(section.subtotal)}
            {section.unpriced > 0 && ` · ${section.unpriced} without a price`}
            {actual > 0 && ` · ${money(actual)} spent`}
          </CardDescription>
        </div>
        {editable && (
          <div className="flex items-center gap-1">
            {section.categoryId && (
              <AddItemButton eventId={eventId} pickers={pickers} categoryId={section.categoryId} variant="ghost" label="Item" />
            )}
            {inLayout && section.categoryId && (
              <CategoryActions eventId={eventId} categoryId={section.categoryId} name={name} isFirst={isFirst} isLast={isLast} isEmpty={items.length === 0} />
            )}
          </div>
        )}
      </CardHeader>
      {items.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted-foreground">No items in this category yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] table-fixed text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-5 py-2 font-medium">Item</th>
                <th className="w-32 px-3 py-2 text-right font-medium">Quantity</th>
                <th className="w-36 px-3 py-2 text-right font-medium">Unit price</th>
                <th className="w-36 px-3 py-2 text-right font-medium">Total</th>
                <th className="w-28 px-3 py-2 font-medium">Status</th>
                {editable && <th className="w-12 px-2 py-2" aria-label="Actions" />}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item, i) => {
                const itemAlerts = alerts.get(item.id) ?? [];
                const status = ITEM_STATUS[item.status];
                return (
                  <tr key={item.id} data-testid="budget-item" className={cn(item.status === "rejected" && "opacity-60")}>
                    <td className="px-5 py-3 align-top">
                      <span className="font-medium">{item.name}</span>
                      {(item.description || item.supplier) && (
                        <span className="block text-xs text-muted-foreground">
                          {[item.description, item.supplier && `Supplier: ${item.supplier.name}`].filter(Boolean).join(" · ")}
                        </span>
                      )}
                      {item.quantitySource === "calculated" && item.explanation && (
                        <span className="mt-1 flex items-start gap-1 text-xs text-muted-foreground" data-testid="item-explanation">
                          <Calculator className="mt-px size-3 shrink-0 text-primary" />
                          {item.explanation}
                        </span>
                      )}
                      {itemAlerts.length > 0 && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {itemAlerts.map((a) => (
                            <AlertBadge key={a.kind} alert={a} money={money} />
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right align-top whitespace-nowrap tabular-nums">
                      {formatNumber(item.quantity)} {item.unit}
                    </td>
                    <td className="px-3 py-3 text-right align-top">
                      {item.unitPrice === null ? (
                        <span className="text-muted-foreground">No price</span>
                      ) : (
                        <>
                          <span className="whitespace-nowrap tabular-nums">{money(item.unitPrice)}</span>
                          <span className="block text-xs text-muted-foreground">{PRICE_SOURCE_LABELS[item.priceSource]}</span>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right align-top font-semibold whitespace-nowrap tabular-nums">
                      {item.unitPrice === null ? "—" : money(Math.round(item.quantity * item.unitPrice * 100) / 100)}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </td>
                    {editable && (
                      <td className="px-2 py-2 text-right align-top">
                        <ItemActions
                          eventId={eventId}
                          item={item}
                          pickers={pickers}
                          isFirst={i === 0}
                          isLast={i === items.length - 1}
                          canRefreshPrice={itemAlerts.some((a) => a.kind === "catalog_changed")}
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function AlertBadge({ alert, money }: { alert: PriceAlert; money: (n: number) => string }) {
  switch (alert.kind) {
    case "missing":
      return <Badge variant="warning">Needs a price</Badge>;
    case "stale":
      return <Badge variant="warning">Price {alert.ageDays} days old</Badge>;
    case "catalog_changed":
      return <Badge variant="info">Catalog now {money(alert.catalogPrice)}</Badge>;
    case "currency_mismatch":
      return <Badge variant="danger">Catalog price in {alert.catalogCurrency}</Badge>;
  }
}
