"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveBudgetItem } from "@/lib/actions/budget";
import { lineTotal } from "@/lib/budget/totals";
import { formatMoney } from "@/lib/format";
import { budgetItemSchema, type BudgetItemInput } from "@/lib/validation/budget";
import { PriceField } from "./price-field";
import type { BudgetPickers } from "./types";

const NONE = "__none";

export function ItemDialog({
  eventId,
  pickers,
  open,
  onOpenChange,
  itemId,
  defaults,
  explanation,
}: {
  eventId: string;
  pickers: BudgetPickers;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemId?: string;
  defaults: BudgetItemInput;
  explanation?: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const form = useForm<BudgetItemInput>({ resolver: zodResolver(budgetItemSchema), defaultValues: defaults });
  const { errors } = form.formState;
  const [quantity, priceMode, unitPrice, catalogItemId, unit] = useWatch({
    control: form.control,
    name: ["quantity", "priceMode", "unitPrice", "catalogItemId", "unit"],
  });
  const catalogPrice = pickers.catalog.find((c) => c.id === catalogItemId)?.unitPrice ?? null;
  const effectivePrice = priceMode === "catalog" ? catalogPrice : priceMode === "none" ? null : (unitPrice ?? null);
  const preview = Number.isFinite(quantity) ? lineTotal(Number(quantity), effectivePrice) : null;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await saveBudgetItem(eventId, values, itemId);
      if (result.ok) {
        toast.success(result.message);
        onOpenChange(false);
        if (!itemId) form.reset(defaults);
      } else {
        toast.error(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof BudgetItemInput, { message: m?.[0] }));
      }
    }),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-label={itemId ? "Edit budget item" : "Add budget item"}>
          <DialogHeader>
            <DialogTitle>{itemId ? "Edit budget item" : "Add budget item"}</DialogTitle>
            <DialogDescription>
              Total = quantity × unit price. Leave the price empty if you do not know it yet; it is flagged until someone prices it.
            </DialogDescription>
          </DialogHeader>
          {explanation && (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">How the quantity was calculated:</span> {explanation}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="item-name" label="Item" error={errors.name?.message}>
              <Input id="item-name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
            </Field>
            <Field id="item-category" label="Category" error={errors.categoryId?.message}>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
                    <SelectTrigger id="item-category" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Uncategorised</SelectItem>
                      {pickers.categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="item-quantity" label="Quantity" error={errors.quantity?.message}>
              <Input
                id="item-quantity"
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                aria-invalid={Boolean(errors.quantity)}
                {...form.register("quantity", { valueAsNumber: true })}
              />
            </Field>
            <Field id="item-unit" label="Unit" error={errors.unit?.message} hint="e.g. plates, bottles, days">
              <Input id="item-unit" {...form.register("unit")} />
            </Field>
          </div>

          <PriceField
            id="item"
            value={{ priceMode, unitPrice: unitPrice ?? null, catalogItemId }}
            onChange={(v) => {
              form.setValue("priceMode", v.priceMode, { shouldDirty: true });
              form.setValue("unitPrice", v.unitPrice ?? null, { shouldDirty: true });
              form.setValue("catalogItemId", v.catalogItemId ?? "", { shouldDirty: true });
              form.clearErrors(["unitPrice", "catalogItemId"]);
            }}
            onCatalogPick={(c) => {
              if (!form.getValues("name").trim()) form.setValue("name", c.itemName);
              if (!form.getValues("unit").trim()) form.setValue("unit", c.unit);
              if (!form.getValues("categoryId") && c.categoryId && pickers.categories.some((x) => x.id === c.categoryId)) {
                form.setValue("categoryId", c.categoryId);
              }
              if (!form.getValues("supplierId") && c.supplierId) form.setValue("supplierId", c.supplierId);
            }}
            catalog={pickers.catalog}
            currency={pickers.currency}
            staleDays={pickers.staleDays}
            unit={unit}
            errors={{ unitPrice: errors.unitPrice?.message, catalogItemId: errors.catalogItemId?.message }}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="item-supplier" label="Supplier" hint="Optional">
              <Controller
                control={form.control}
                name="supplierId"
                render={({ field }) => (
                  <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
                    <SelectTrigger id="item-supplier" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>No supplier</SelectItem>
                      {pickers.suppliers.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="item-description" label="Description" error={errors.description?.message} hint="Optional">
              <Input id="item-description" {...form.register("description")} />
            </Field>
          </div>
          <Field id="item-notes" label="Notes" error={errors.notes?.message} hint="Optional">
            <Textarea id="item-notes" rows={2} {...form.register("notes")} />
          </Field>

          <DialogFooter className="items-center sm:justify-between">
            <p className="text-sm text-muted-foreground" data-testid="item-total-preview">
              Line total: <span className="font-semibold text-foreground">{preview === null ? "needs a price" : formatMoney(preview, pickers.currency)}</span>
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                {itemId ? "Save item" : "Add item"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
