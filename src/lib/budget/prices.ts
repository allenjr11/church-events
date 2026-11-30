import { differenceInCalendarDays } from "date-fns";

export type PriceSource = "user_entered" | "catalog" | "estimate";

export const PRICE_SOURCE_LABELS: Record<PriceSource, string> = {
  user_entered: "Entered by user",
  catalog: "Price catalog",
  estimate: "Estimate",
};

export function priceAgeDays(updatedAt: string | Date, now: Date) {
  return Math.max(0, differenceInCalendarDays(now, typeof updatedAt === "string" ? new Date(updatedAt) : updatedAt));
}

export function isStale(updatedAt: string | Date, staleDays: number, now: Date) {
  return priceAgeDays(updatedAt, now) > staleDays;
}

export type PricedItem = {
  unitPrice: number | null;
  priceSource: PriceSource;
  pricedAt: string | null;
  catalog: { unitPrice: number; priceUpdatedAt: string; currency: string | null } | null;
};

export type PriceAlert =
  | { kind: "missing" }
  | { kind: "stale"; ageDays: number }
  | { kind: "catalog_changed"; catalogPrice: number }
  | { kind: "currency_mismatch"; catalogCurrency: string };

/** Problems with one item's price, most important first. */
export function priceAlerts(item: PricedItem, opts: { staleDays: number; currency: string; now: Date }): PriceAlert[] {
  if (item.unitPrice === null) return [{ kind: "missing" }];
  const alerts: PriceAlert[] = [];
  const c = item.catalog;
  if (!c) return alerts;
  if (c.currency && c.currency !== opts.currency) alerts.push({ kind: "currency_mismatch", catalogCurrency: c.currency });
  if (
    c.unitPrice !== item.unitPrice &&
    item.pricedAt &&
    new Date(c.priceUpdatedAt).getTime() > new Date(item.pricedAt).getTime()
  ) {
    alerts.push({ kind: "catalog_changed", catalogPrice: c.unitPrice });
  }
  if (item.priceSource === "catalog" && isStale(c.priceUpdatedAt, opts.staleDays, opts.now)) {
    alerts.push({ kind: "stale", ageDays: priceAgeDays(c.priceUpdatedAt, opts.now) });
  }
  return alerts;
}
