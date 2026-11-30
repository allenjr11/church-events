"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BadgeCheck, Ellipsis, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Field, FormError } from "@/components/form/field";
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
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { confirmCatalogPrice, deleteCatalogItem, saveCatalogItem, saveSupplier, setSupplierActive } from "@/lib/actions/catalog";
import type { CatalogParams } from "@/lib/budget/data";
import { catalogItemSchema, supplierSchema, type CatalogItemInput, type SupplierInput } from "@/lib/validation/budget";
import { CURRENCIES } from "@/lib/validation/church";

const NONE = "__none";
const ALL = "__all";

type Option = { id: string; name: string };

function applyFieldErrors<T extends Record<string, unknown>>(
  result: ActionResult,
  setError: (name: keyof T & string, e: { message: string }) => void,
) {
  if (!result.ok && result.fieldErrors) {
    for (const [k, v] of Object.entries(result.fieldErrors)) if (v?.[0]) setError(k as keyof T & string, { message: v[0] });
  }
}

export function CatalogFilters({ params, categories }: { params: CatalogParams; categories: Option[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.q);

  const push = (patch: Partial<Record<keyof CatalogParams, string>>) => {
    const merged = { q: params.q, category: params.category, stale: params.stale ? "1" : "", ...patch };
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(merged)) if (v && v !== ALL) next.set(k, v);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  useEffect(() => {
    if (q.trim() === params.q) return;
    const t = setTimeout(() => push({ q: q.trim() }), 350);
    return () => clearTimeout(t);
    // Debounce on the search text only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = Boolean(params.q || params.category || params.stale);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search items or notes"
          aria-label="Search the price catalog"
          className="h-9 pl-8"
        />
        {pending && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      <Select value={params.category || ALL} onValueChange={(v) => push({ category: v })}>
        <SelectTrigger aria-label="Category" className="h-9 w-full sm:w-52">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All categories</SelectItem>
          <SelectItem value="none">No category</SelectItem>
          {categories.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex items-center gap-2 px-1">
        <Checkbox id="stale-only" checked={params.stale} onCheckedChange={(v) => push({ stale: v === true ? "1" : "" })} />
        <Label htmlFor="stale-only" className="text-sm font-normal whitespace-nowrap">
          Stale only
        </Label>
      </div>
      {active && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9"
          onClick={() => {
            setQ("");
            startTransition(() => router.replace(pathname, { scroll: false }));
          }}
        >
          <X />
          Clear
        </Button>
      )}
    </div>
  );
}

export function CatalogItemDialog({
  open,
  onOpenChange,
  itemId,
  defaults,
  categories,
  suppliers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemId?: string;
  defaults: CatalogItemInput;
  categories: Option[];
  suppliers: Option[];
}) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CatalogItemInput>({ resolver: zodResolver(catalogItemSchema), defaultValues: defaults });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setFormError(null);
      const result = await saveCatalogItem(values, itemId);
      if (result.ok) {
        toast.success(result.message);
        onOpenChange(false);
      } else {
        setFormError(result.error);
        applyFieldErrors<CatalogItemInput>(result, form.setError);
      }
    }),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{itemId ? "Edit price" : "Add a price"}</DialogTitle>
            <DialogDescription>Record a price you got from a supplier or a recent purchase. Saving a new price resets its age.</DialogDescription>
          </DialogHeader>
          <FormError message={formError} />
          <Field id="cat-name" label="Item" error={errors.itemName?.message}>
            <Input id="cat-name" aria-invalid={Boolean(errors.itemName)} {...form.register("itemName")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="cat-unit" label="Unit" error={errors.unit?.message}>
              <Input id="cat-unit" placeholder="plates" aria-invalid={Boolean(errors.unit)} {...form.register("unit")} />
            </Field>
            <Field id="cat-price" label="Unit price" error={errors.unitPrice?.message}>
              <Input
                id="cat-price"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                aria-invalid={Boolean(errors.unitPrice)}
                {...form.register("unitPrice", { setValueAs: (v) => (v === "" || v === null ? undefined : Number(v)) })}
              />
            </Field>
            <Field id="cat-currency" label="Currency">
              <Controller
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="cat-currency" className="w-full">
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
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <OptionSelect control={form.control} name="categoryId" id="cat-category" label="Category" options={categories} empty="No category" />
            <OptionSelect control={form.control} name="supplierId" id="cat-supplier" label="Supplier" options={suppliers} empty="No supplier" />
          </div>
          <Field id="cat-notes" label="Notes" error={errors.notes?.message}>
            <Textarea id="cat-notes" rows={2} placeholder="e.g. Includes delivery within Dar es Salaam" {...form.register("notes")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {itemId ? "Save price" : "Add price"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OptionSelect({
  control,
  name,
  id,
  label,
  options,
  empty,
}: {
  control: ReturnType<typeof useForm<CatalogItemInput>>["control"];
  name: "categoryId" | "supplierId";
  id: string;
  label: string;
  options: Option[];
  empty: string;
}) {
  return (
    <Field id={id} label={label}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{empty}</SelectItem>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </Field>
  );
}

export function AddCatalogItemButton({ currency, categories, suppliers }: { currency: string; categories: Option[]; suppliers: Option[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        Add price
      </Button>
      {open && (
        <CatalogItemDialog
          open={open}
          onOpenChange={setOpen}
          categories={categories}
          suppliers={suppliers}
          defaults={{
            itemName: "",
            categoryId: "",
            unit: "",
            unitPrice: undefined as unknown as number,
            currency: currency as CatalogItemInput["currency"],
            supplierId: "",
            notes: "",
          }}
        />
      )}
    </>
  );
}

export function CatalogRowActions({
  item,
  categories,
  suppliers,
  stale,
}: {
  item: { id: string; itemName: string; unit: string; unitPrice: number; currency: string | null; categoryId: string | null; supplierId: string | null; notes: string | null; usedBy: number };
  categories: Option[];
  suppliers: Option[];
  stale: boolean;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message);
        after?.();
      } else toast.error(r.error);
    });

  return (
    <div className="flex items-center justify-end gap-1">
      {stale && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => confirmCatalogPrice(item.id))}>
          {pending ? <Loader2 className="animate-spin" /> : <BadgeCheck />}
          Still valid
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.itemName}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil />
            Edit price
          </DropdownMenuItem>
          {!stale && (
            <DropdownMenuItem onSelect={() => run(() => confirmCatalogPrice(item.id))}>
              <BadgeCheck />
              Confirm price is current
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {editOpen && (
        <CatalogItemDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          itemId={item.id}
          categories={categories}
          suppliers={suppliers}
          defaults={{
            itemName: item.itemName,
            categoryId: item.categoryId ?? "",
            unit: item.unit,
            unitPrice: item.unitPrice,
            currency: (item.currency ?? "TZS") as CatalogItemInput["currency"],
            supplierId: item.supplierId ?? "",
            notes: item.notes ?? "",
          }}
        />
      )}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{item.itemName}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {item.usedBy
                ? `${item.usedBy} budget item${item.usedBy === 1 ? " keeps its" : "s keep their"} price but will no longer be linked to the catalog.`
                : "No budget uses this price."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                run(() => deleteCatalogItem(item.id), () => setDeleteOpen(false));
              }}
            >
              {pending && <Loader2 className="animate-spin" />}
              Delete price
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function SupplierDialogButton({
  supplierId,
  defaults,
  label,
}: {
  supplierId?: string;
  defaults?: SupplierInput;
  label: "Add supplier" | "Edit";
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SupplierInput>({
    resolver: zodResolver(supplierSchema),
    defaultValues: defaults ?? { name: "", contactPerson: "", phone: "", email: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setFormError(null);
      const result = await saveSupplier(values, supplierId);
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        if (!supplierId) form.reset();
      } else {
        setFormError(result.error);
        applyFieldErrors<SupplierInput>(result, form.setError);
      }
    }),
  );

  return (
    <>
      {label === "Add supplier" ? (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus />
          Add supplier
        </Button>
      ) : (
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${defaults?.name ?? "supplier"}`} onClick={() => setOpen(true)}>
          <Pencil />
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{supplierId ? "Edit supplier" : "Add supplier"}</DialogTitle>
              <DialogDescription>Suppliers can be linked to catalog prices and budget items.</DialogDescription>
            </DialogHeader>
            <FormError message={formError} />
            <Field id="sup-name" label="Name" error={errors.name?.message}>
              <Input id="sup-name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="sup-contact" label="Contact person" error={errors.contactPerson?.message}>
                <Input id="sup-contact" {...form.register("contactPerson")} />
              </Field>
              <Field id="sup-phone" label="Phone" error={errors.phone?.message}>
                <Input id="sup-phone" type="tel" {...form.register("phone")} />
              </Field>
            </div>
            <Field id="sup-email" label="Email" error={errors.email?.message}>
              <Input id="sup-email" type="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                Save supplier
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SupplierActiveToggle({ supplierId, active, name }: { supplierId: string; active: boolean; name: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      aria-label={`${active ? "Archive" : "Restore"} ${name}`}
      onClick={() =>
        startTransition(async () => {
          const r = await setSupplierActive(supplierId, !active);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
    >
      {pending && <Loader2 className="animate-spin" />}
      {active ? "Archive" : "Restore"}
    </Button>
  );
}
