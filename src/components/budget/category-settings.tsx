"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveRestore, ArrowDown, ArrowUp, Archive, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Field, FormError } from "@/components/form/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { deleteCategory, moveCategory, saveBudgetSettings, saveCategory, setCategoryActive } from "@/lib/actions/catalog";
import { budgetSettingsSchema, categorySchema, type BudgetSettingsInput, type CategoryInput } from "@/lib/validation/budget";

export type CategoryRow = { id: string; name: string; description: string | null; isActive: boolean; usage: number };

export function CategoryList({ categories, canEdit }: { categories: CategoryRow[]; canEdit: boolean }) {
  return (
    <ul className="divide-y rounded-xl border" data-testid="category-list">
      {categories.map((c, i) => (
        <CategoryItem key={c.id} category={c} canEdit={canEdit} isFirst={i === 0} isLast={i === categories.length - 1} />
      ))}
    </ul>
  );
}

function CategoryItem({ category: c, canEdit, isFirst, isLast }: { category: CategoryRow; canEdit: boolean; isFirst: boolean; isLast: boolean }) {
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const r = await fn();
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium">
          {c.name}
          {!c.isActive && <Badge variant="muted">Archived</Badge>}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[c.description, c.usage ? `In use by ${c.usage} budget item${c.usage === 1 ? "" : "s"}, prices or expenses` : "Not used yet"].filter(Boolean).join(" · ")}
        </p>
      </div>
      {canEdit && (
        <div className="flex items-center gap-0.5">
          {pending && <Loader2 className="mr-1 size-4 animate-spin text-muted-foreground" />}
          <Button variant="ghost" size="icon-sm" aria-label={`Move ${c.name} up`} disabled={pending || isFirst} onClick={() => run(() => moveCategory(c.id, "up"))}>
            <ArrowUp />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Move ${c.name} down`} disabled={pending || isLast} onClick={() => run(() => moveCategory(c.id, "down"))}>
            <ArrowDown />
          </Button>
          <CategoryDialogButton categoryId={c.id} defaults={{ name: c.name, description: c.description ?? "" }} />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${c.isActive ? "Archive" : "Restore"} ${c.name}`}
            disabled={pending}
            onClick={() => run(() => setCategoryActive(c.id, !c.isActive))}
          >
            {c.isActive ? <Archive /> : <ArchiveRestore />}
          </Button>
          {c.usage === 0 ? (
            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} disabled={pending} onClick={() => run(() => deleteCategory(c.id))}>
              <Trash2 />
            </Button>
          ) : (
            <span className="size-7" aria-hidden />
          )}
        </div>
      )}
    </li>
  );
}

export function CategoryDialogButton({ categoryId, defaults }: { categoryId?: string; defaults?: CategoryInput }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CategoryInput>({ resolver: zodResolver(categorySchema), defaultValues: defaults ?? { name: "", description: "" } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setFormError(null);
      const result = await saveCategory(values, categoryId);
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        if (!categoryId) form.reset();
      } else {
        setFormError(result.error);
        if (result.fieldErrors?.name?.[0]) form.setError("name", { message: result.fieldErrors.name[0] });
      }
    }),
  );

  return (
    <>
      {categoryId ? (
        <Button variant="ghost" size="icon-sm" aria-label={`Rename ${defaults?.name ?? "category"}`} onClick={() => setOpen(true)}>
          <Pencil />
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus />
          Add category
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{categoryId ? "Edit category" : "Add category"}</DialogTitle>
              <DialogDescription>Categories group budget items and catalog prices for every event.</DialogDescription>
            </DialogHeader>
            <FormError message={formError} />
            <Field id="category-name" label="Name" error={errors.name?.message}>
              <Input id="category-name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
            </Field>
            <Field id="category-description" label="Description" error={errors.description?.message}>
              <Input id="category-description" {...form.register("description")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                Save category
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ChurchBudgetSettingsForm({ defaults, canEdit }: { defaults: BudgetSettingsInput; canEdit: boolean }) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<BudgetSettingsInput>({ resolver: zodResolver(budgetSettingsSchema), defaultValues: defaults });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setFormError(null);
      const result = await saveBudgetSettings(values);
      if (result.ok) {
        toast.success(result.message);
        form.reset(values);
      } else {
        setFormError(result.error);
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormError message={formError} />
      <Field
        id="stale-days"
        label="Price is stale after (days)"
        error={errors.priceStaleDays?.message}
        hint="Catalog prices older than this are flagged on the catalog and on every budget that uses them."
      >
        <Input
          id="stale-days"
          type="number"
          min={7}
          max={730}
          step={1}
          className="w-32"
          disabled={!canEdit}
          aria-invalid={Boolean(errors.priceStaleDays)}
          {...form.register("priceStaleDays", { valueAsNumber: true })}
        />
      </Field>
      <div className="flex items-start gap-2">
        <Controller
          control={form.control}
          name="allowBudgetSelfApproval"
          render={({ field }) => (
            <Checkbox id="self-approval" disabled={!canEdit} checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" />
          )}
        />
        <Label htmlFor="self-approval" className="grid gap-0.5 text-sm font-normal">
          Let approvers approve budgets they submitted themselves
          <span className="text-xs text-muted-foreground">Off by default so every budget is checked by a second person.</span>
        </Label>
      </div>
      {canEdit && (
        <Button type="submit" className="w-fit" disabled={pending || !isDirty}>
          {pending && <Loader2 className="animate-spin" />}
          Save settings
        </Button>
      )}
    </form>
  );
}
