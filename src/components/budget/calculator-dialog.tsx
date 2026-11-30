"use client";

import { Calculator, Info, Loader2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addCalculatedItems } from "@/lib/actions/budget";
import {
  CALCULATOR_KEYS,
  CALCULATORS,
  calculatorDefaults,
  runCalculator,
  type CalculatorKey,
  type CalcInputs,
  type EventPlanningFacts,
} from "@/lib/budget/calculators";
import { lineTotal } from "@/lib/budget/totals";
import { formatMoney, formatNumber } from "@/lib/format";
import type { PriceChoice } from "@/lib/validation/budget";
import { NO_PRICE, PriceField, type PriceErrors } from "./price-field";
import type { BudgetPickers } from "./types";

export function CalculatorDialog({
  eventId,
  facts,
  pickers,
  categoryNames,
  disabled,
}: {
  eventId: string;
  facts: EventPlanningFacts;
  pickers: BudgetPickers;
  /** Church category names by key, to show where each line will be filed. */
  categoryNames: Record<string, string>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<CalculatorKey>("food");
  const [inputs, setInputs] = useState<CalcInputs>(() => calculatorDefaults("food", facts));
  const [prices, setPrices] = useState<Record<string, PriceChoice>>({});
  const [priceErrors, setPriceErrors] = useState<Record<string, PriceErrors>>({});
  const [pending, startTransition] = useTransition();
  const def = CALCULATORS[key];
  const result = useMemo(() => runCalculator(key, inputs), [key, inputs]);

  const choose = (next: CalculatorKey) => {
    setKey(next);
    setInputs(calculatorDefaults(next, facts));
    setPrices({});
    setPriceErrors({});
  };

  const submit = () => {
    const errors: Record<string, PriceErrors> = {};
    for (const line of result.lines) {
      const p = prices[line.key] ?? NO_PRICE;
      if ((p.priceMode === "user_entered" || p.priceMode === "estimate") && p.unitPrice == null) errors[line.key] = { unitPrice: "Enter the price, or choose “No price yet”" };
      if (p.priceMode === "catalog" && !p.catalogItemId) errors[line.key] = { catalogItemId: "Choose a catalog price" };
    }
    setPriceErrors(errors);
    if (Object.keys(errors).length) return;
    startTransition(async () => {
      const res = await addCalculatedItems(eventId, {
        calculator: key,
        inputs: result.inputs,
        prices: Object.fromEntries(result.lines.map((l) => [l.key, prices[l.key] ?? NO_PRICE])),
      });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        choose(key);
      } else {
        toast.error(res.error);
      }
    });
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={disabled}>
        <Calculator />
        Smart quantities
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Smart quantities</DialogTitle>
            <DialogDescription>
              Quantities start from this event&apos;s attendance and planning assumptions. Change any input; the explanation is saved with each
              line. Prices are never filled in for you.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <Field id="calc-kind" label="Calculate">
              <Select value={key} onValueChange={(v) => choose(v as CalculatorKey)}>
                <SelectTrigger id="calc-kind" className="w-full sm:w-72">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CALCULATOR_KEYS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {CALCULATORS[k].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <p className="text-sm text-muted-foreground">{def.description}</p>

            <fieldset className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Calculator inputs">
              {def.fields.map((f) => (
                <Field key={f.key} id={`calc-${f.key}`} label={`${f.label} (${f.unit})`} hint={f.hint}>
                  <Input
                    id={`calc-${f.key}`}
                    type="number"
                    min={0}
                    max={f.max}
                    step={f.integer ? 1 : f.step}
                    inputMode="decimal"
                    value={Number.isFinite(inputs[f.key]) ? inputs[f.key] : ""}
                    onChange={(e) => setInputs((prev) => ({ ...prev, [f.key]: e.target.value === "" ? 0 : Number(e.target.value) }))}
                  />
                </Field>
              ))}
            </fieldset>

            <div className="grid gap-3" data-testid="calc-preview">
              <p className="text-sm font-medium">Budget lines</p>
              {result.lines.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
                  These inputs do not produce any quantities yet.
                </p>
              ) : (
                result.lines.map((line) => {
                  const price = prices[line.key] ?? NO_PRICE;
                  const unitPrice =
                    price.priceMode === "catalog"
                      ? (pickers.catalog.find((c) => c.id === price.catalogItemId)?.unitPrice ?? null)
                      : price.priceMode === "none"
                        ? null
                        : (price.unitPrice ?? null);
                  const total = lineTotal(line.quantity, unitPrice);
                  return (
                    <div key={line.key} className="grid gap-3 rounded-xl border bg-muted/20 p-4" data-testid={`calc-line-${line.key}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-medium">
                          {line.name}:{" "}
                          <span className="tabular-nums">
                            {formatNumber(line.quantity)} {line.unit}
                          </span>
                        </p>
                        <Badge variant="muted">{categoryNames[line.categoryKey] ?? "Uncategorised"}</Badge>
                      </div>
                      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Calculator className="mt-px size-3.5 shrink-0 text-primary" />
                        {line.explanation}
                      </p>
                      <PriceField
                        id={`calc-${line.key}`}
                        value={price}
                        onChange={(v) => {
                          setPrices((prev) => ({ ...prev, [line.key]: v }));
                          setPriceErrors((prev) => ({ ...prev, [line.key]: {} }));
                        }}
                        catalog={pickers.catalog}
                        currency={pickers.currency}
                        staleDays={pickers.staleDays}
                        unit={line.unit}
                        errors={priceErrors[line.key]}
                      />
                      <p className="text-right text-sm text-muted-foreground">
                        Line total:{" "}
                        <span className="font-semibold text-foreground">{total === null ? "needs a price" : formatMoney(total, pickers.currency)}</span>
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            <div className="rounded-xl bg-accent/50 p-4 text-sm" data-testid="calc-assumptions">
              <p className="mb-1.5 flex items-center gap-1.5 font-medium">
                <Info className="size-4 text-primary" /> Assumptions
              </p>
              <ul className="ml-5 list-disc space-y-0.5 text-muted-foreground">
                {result.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="button" onClick={submit} disabled={pending || result.lines.length === 0}>
              {pending && <Loader2 className="animate-spin" />}
              Add {result.lines.length || ""} line{result.lines.length === 1 ? "" : "s"} to budget
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
