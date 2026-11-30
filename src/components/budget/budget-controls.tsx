"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  FolderPlus,
  LayoutTemplate,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ActionResult } from "@/lib/action-result";
import {
  addEventCategory,
  applyTemplateCategories,
  deleteBudgetItem,
  moveBudgetItem,
  moveEventCategory,
  removeEventCategory,
  saveEventBudgetSettings,
  applyCatalogPrice,
} from "@/lib/actions/budget";
import type { BudgetItem } from "@/lib/budget/data";
import { CURRENCIES } from "@/lib/validation/church";
import { eventBudgetSettingsSchema, type BudgetItemInput, type EventBudgetSettingsInput } from "@/lib/validation/budget";
import { ItemDialog } from "./item-dialog";
import type { BudgetPickers } from "./types";

function useAction() {
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult<unknown>>, after?: () => void) =>
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        if (result.message) toast.success(result.message);
        after?.();
      } else {
        toast.error(result.error);
      }
    });
  return [pending, run] as const;
}

export function itemDefaults(item: BudgetItem): BudgetItemInput {
  const priceMode = item.unitPrice === null ? "none" : item.priceSource === "catalog" && item.catalog ? "catalog" : item.priceSource === "estimate" ? "estimate" : "user_entered";
  return {
    categoryId: item.categoryId ?? "",
    name: item.name,
    description: item.description ?? "",
    quantity: item.quantity,
    unit: item.unit ?? "",
    supplierId: item.supplier?.id ?? "",
    notes: item.notes ?? "",
    priceMode,
    unitPrice: priceMode === "catalog" ? null : item.unitPrice,
    catalogItemId: priceMode === "catalog" ? item.catalog!.id : "",
  };
}

export function AddItemButton({
  eventId,
  pickers,
  categoryId = "",
  variant = "default",
  label = "Add item",
  disabled,
}: {
  eventId: string;
  pickers: BudgetPickers;
  categoryId?: string;
  variant?: "default" | "outline" | "ghost";
  label?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const defaults: BudgetItemInput = {
    categoryId,
    name: "",
    description: "",
    quantity: 1,
    unit: "",
    supplierId: "",
    notes: "",
    priceMode: "none",
    unitPrice: null,
    catalogItemId: "",
  };
  return (
    <>
      <Button variant={variant} size={variant === "ghost" ? "sm" : "default"} onClick={() => setOpen(true)} disabled={disabled}>
        <Plus />
        {label}
      </Button>
      {open && <ItemDialog eventId={eventId} pickers={pickers} open={open} onOpenChange={setOpen} defaults={defaults} />}
    </>
  );
}

export function ItemActions({
  eventId,
  item,
  pickers,
  isFirst,
  isLast,
  canRefreshPrice,
}: {
  eventId: string;
  item: BudgetItem;
  pickers: BudgetPickers;
  isFirst: boolean;
  isLast: boolean;
  canRefreshPrice: boolean;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, run] = useAction();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.name}`} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Ellipsis />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          {canRefreshPrice && (
            <DropdownMenuItem onSelect={() => run(() => applyCatalogPrice(eventId, item.id))}>
              <RefreshCw />
              Use current catalog price
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={isFirst} onSelect={() => run(() => moveBudgetItem(eventId, item.id, "up"))}>
            <ArrowUp />
            Move up
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isLast} onSelect={() => run(() => moveBudgetItem(eventId, item.id, "down"))}>
            <ArrowDown />
            Move down
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
            <Trash2 />
            Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {editOpen && (
        <ItemDialog
          eventId={eventId}
          pickers={pickers}
          open={editOpen}
          onOpenChange={setEditOpen}
          itemId={item.id}
          defaults={itemDefaults(item)}
          explanation={item.quantitySource === "calculated" ? item.explanation : null}
        />
      )}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{item.name}”?</AlertDialogTitle>
            <AlertDialogDescription>The item and its price are removed from this budget.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep item</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                run(() => deleteBudgetItem(eventId, item.id), () => setDeleteOpen(false));
              }}
            >
              {pending && <Loader2 className="animate-spin" />}
              Remove item
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function CategoryActions({
  eventId,
  categoryId,
  name,
  isFirst,
  isLast,
  isEmpty,
}: {
  eventId: string;
  categoryId: string;
  name: string;
  isFirst: boolean;
  isLast: boolean;
  isEmpty: boolean;
}) {
  const [pending, run] = useAction();
  return (
    <div className="flex items-center gap-0.5">
      {pending && <Loader2 className="mr-1 size-4 animate-spin text-muted-foreground" />}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${name} up`}
        disabled={pending || isFirst}
        onClick={() => run(() => moveEventCategory(eventId, categoryId, "up"))}
      >
        <ArrowUp />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${name} down`}
        disabled={pending || isLast}
        onClick={() => run(() => moveEventCategory(eventId, categoryId, "down"))}
      >
        <ArrowDown />
      </Button>
      {isEmpty && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${name} from this budget`}
          disabled={pending}
          onClick={() => run(() => removeEventCategory(eventId, categoryId))}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

export function AddCategoryControl({ eventId, options }: { eventId: string; options: { id: string; name: string }[] }) {
  const [value, setValue] = useState("");
  const [pending, run] = useAction();
  if (!options.length) return null;
  return (
    <div className="flex items-end gap-2">
      <Field id="add-category" label="Add a category" className="flex-1">
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger id="add-category" className="w-full">
            <SelectValue placeholder="Choose a category" />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Button variant="outline" disabled={!value || pending} onClick={() => run(() => addEventCategory(eventId, value), () => setValue(""))}>
        {pending ? <Loader2 className="animate-spin" /> : <FolderPlus />}
        Add
      </Button>
    </div>
  );
}

export function ApplyTemplateControl({
  eventId,
  templates,
}: {
  eventId: string;
  templates: { id: string; name: string; isSystem: boolean; categoryCount: number }[];
}) {
  const [value, setValue] = useState("");
  const [pending, run] = useAction();
  const usable = templates.filter((t) => t.categoryCount > 0);
  if (!usable.length) return null;
  return (
    <div className="flex items-end gap-2">
      <Field id="apply-template" label="Use a template's categories" className="flex-1">
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger id="apply-template" className="w-full">
            <SelectValue placeholder="Choose a template" />
          </SelectTrigger>
          <SelectContent>
            {usable.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name} ({t.categoryCount}){t.isSystem ? "" : " · church template"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Button variant="outline" disabled={!value || pending} onClick={() => run(() => applyTemplateCategories(eventId, value), () => setValue(""))}>
        {pending ? <Loader2 className="animate-spin" /> : <LayoutTemplate />}
        Apply
      </Button>
    </div>
  );
}

export function BudgetSettingsForm({
  eventId,
  defaults,
  churchContingency,
  disabled,
}: {
  eventId: string;
  defaults: EventBudgetSettingsInput;
  churchContingency: number;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const form = useForm<EventBudgetSettingsInput>({ resolver: zodResolver(eventBudgetSettingsSchema), defaultValues: defaults });
  const { errors } = form.formState;
  const useChurch = useWatch({ control: form.control, name: "useChurchContingency" });
  const currency = useWatch({ control: form.control, name: "currency" });

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await saveEventBudgetSettings(eventId, values);
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
      } else {
        toast.error(result.error);
      }
    }),
  );

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} disabled={disabled}>
        <Pencil />
        Currency & contingency
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Currency & contingency</DialogTitle>
              <DialogDescription>Contingency = subtotal × percentage, added on top of the subtotal.</DialogDescription>
            </DialogHeader>
            <Field
              id="budget-currency"
              label="Currency"
              hint={currency !== defaults.currency ? "Changing currency does not convert existing prices. Re-check every price." : undefined}
            >
              <Controller
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="budget-currency" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <div className="flex items-center gap-2">
              <Controller
                control={form.control}
                name="useChurchContingency"
                render={({ field }) => (
                  <Checkbox id="use-church-contingency" checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                )}
              />
              <Label htmlFor="use-church-contingency" className="text-sm font-normal">
                Use the church default ({churchContingency}%)
              </Label>
            </div>
            {!useChurch && (
              <Field id="budget-contingency" label="Contingency (%)" error={errors.contingencyPct?.message}>
                <Input
                  id="budget-contingency"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  aria-invalid={Boolean(errors.contingencyPct)}
                  {...form.register("contingencyPct", { valueAsNumber: true })}
                />
              </Field>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
