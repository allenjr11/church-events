"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateChurchProfile } from "@/lib/actions/church";
import { CURRENCIES, churchProfileSchema, type ChurchProfileInput } from "@/lib/validation/church";

export function ChurchProfileForm({ defaults, canEdit }: { defaults: ChurchProfileInput; canEdit: boolean }) {
  const [pending, startTransition] = useTransition();
  const form = useForm<ChurchProfileInput>({ resolver: zodResolver(churchProfileSchema), defaultValues: defaults });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await updateChurchProfile(values);
      if (result.ok) {
        toast.success(result.message);
        form.reset(values);
      } else {
        toast.error(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([key, messages]) =>
          form.setError(key as keyof ChurchProfileInput, { message: messages?.[0] }),
        );
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <fieldset disabled={!canEdit || pending} className="grid gap-5 disabled:opacity-90">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="name" label="Church name" error={errors.name?.message}>
            <Input id="name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
          </Field>
          <Field id="location" label="Location" error={errors.location?.message}>
            <Input id="location" {...form.register("location")} />
          </Field>
          <Field id="address" label="Address" error={errors.address?.message} className="md:col-span-2">
            <Input id="address" {...form.register("address")} />
          </Field>
          <Field id="contactEmail" label="Contact email" error={errors.contactEmail?.message}>
            <Input id="contactEmail" type="email" {...form.register("contactEmail")} />
          </Field>
          <Field id="contactPhone" label="Contact phone" error={errors.contactPhone?.message}>
            <Input id="contactPhone" {...form.register("contactPhone")} />
          </Field>
        </div>
        <div className="grid gap-4 border-t pt-5 md:grid-cols-3">
          <Field id="currency" label="Currency" error={errors.currency?.message} hint="Used for all budgets and reports.">
            <Controller
              control={form.control}
              name="currency"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={!canEdit}>
                  <SelectTrigger id="currency" className="w-full">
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
          <Field
            id="defaultContingencyPct"
            label="Default contingency (%)"
            error={errors.defaultContingencyPct?.message}
            hint="Added on top of each budget subtotal."
          >
            <Input id="defaultContingencyPct" type="number" min={0} max={100} step="0.5" {...form.register("defaultContingencyPct")} />
          </Field>
          <Field
            id="defaultReservePct"
            label="Default reserve (%)"
            error={errors.defaultReservePct?.message}
            hint="Extra attendance / food reserve for new events."
          >
            <Input id="defaultReservePct" type="number" min={0} max={100} step="0.5" {...form.register("defaultReservePct")} />
          </Field>
        </div>
      </fieldset>
      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending || !isDirty}>
            {pending && <Loader2 className="animate-spin" />}
            Save changes
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Only members with the “Edit church profile” permission can change these details.</p>
      )}
    </form>
  );
}
