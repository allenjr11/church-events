"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { useState } from "react";

import { Field } from "@/components/form/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CatalogOption } from "@/lib/budget/data";
import { isStale } from "@/lib/budget/prices";
import { formatMoney } from "@/lib/format";
import { PRICE_MODE_LABELS, PRICE_MODES, type PriceChoice, type PriceMode } from "@/lib/validation/budget";

export type PriceErrors = { unitPrice?: string; catalogItemId?: string };

/** Choose where a line's price comes from. The app never fills in a price on its own. */
export function PriceField({
  id,
  value,
  onChange,
  catalog,
  currency,
  staleDays,
  errors,
  unit,
  onCatalogPick,
}: {
  id: string;
  value: PriceChoice;
  onChange: (value: PriceChoice) => void;
  catalog: CatalogOption[];
  currency: string;
  staleDays: number;
  errors?: PriceErrors;
  unit?: string;
  onCatalogPick?: (item: CatalogOption) => void;
}) {
  const usable = catalog.filter((c) => !c.currency || c.currency === currency);
  const sorted = unit
    ? [...usable].sort((a, b) => Number(b.unit.toLowerCase() === unit.toLowerCase()) - Number(a.unit.toLowerCase() === unit.toLowerCase()))
    : usable;
  const picked = usable.find((c) => c.id === value.catalogItemId);
  const [now] = useState(() => new Date());

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field id={`${id}-mode`} label="Price source">
        <Select
          value={value.priceMode}
          onValueChange={(mode) => onChange({ ...value, priceMode: mode as PriceMode })}
        >
          <SelectTrigger id={`${id}-mode`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRICE_MODES.map((m) => (
              <SelectItem key={m} value={m} disabled={m === "catalog" && usable.length === 0}>
                {PRICE_MODE_LABELS[m]}
                {m === "catalog" && usable.length === 0 ? " (catalog is empty)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {(value.priceMode === "user_entered" || value.priceMode === "estimate") && (
        <Field
          id={`${id}-price`}
          label={`Unit price (${currency})`}
          error={errors?.unitPrice}
          hint={value.priceMode === "estimate" ? "Shown as an estimate until someone confirms it." : undefined}
        >
          <Input
            id={`${id}-price`}
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            aria-invalid={Boolean(errors?.unitPrice)}
            value={value.unitPrice ?? ""}
            onChange={(e) => onChange({ ...value, unitPrice: e.target.value === "" ? null : Number(e.target.value) })}
          />
        </Field>
      )}

      {value.priceMode === "catalog" && (
        <Field
          id={`${id}-catalog`}
          label="Catalog price"
          error={errors?.catalogItemId}
          hint={
            picked
              ? `${formatMoney(picked.unitPrice, currency)} per ${picked.unit}, updated ${formatDistanceToNowStrict(new Date(picked.priceUpdatedAt), { addSuffix: true })}${
                  isStale(picked.priceUpdatedAt, staleDays, now) ? " (stale: confirm with the supplier)" : ""
                }`
              : undefined
          }
        >
          <Select
            value={value.catalogItemId || undefined}
            onValueChange={(cid) => {
              onChange({ ...value, catalogItemId: cid, unitPrice: null });
              const item = usable.find((c) => c.id === cid);
              if (item) onCatalogPick?.(item);
            }}
          >
            <SelectTrigger id={`${id}-catalog`} className="w-full" aria-invalid={Boolean(errors?.catalogItemId)}>
              <SelectValue placeholder="Choose an item" />
            </SelectTrigger>
            <SelectContent>
              {sorted.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.itemName} · {formatMoney(c.unitPrice, currency)}/{c.unit}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    </div>
  );
}

export const NO_PRICE: PriceChoice = { priceMode: "none", unitPrice: null, catalogItemId: "" };
