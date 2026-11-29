"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createChurch } from "@/lib/actions/church";
import { CURRENCIES, createChurchSchema, type CreateChurchInput } from "@/lib/validation/church";

export function CreateChurchForm() {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CreateChurchInput>({
    resolver: zodResolver(createChurchSchema),
    defaultValues: { name: "", location: "", currency: "TZS", contactEmail: "", contactPhone: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await createChurch(values);
      if (!result.ok) return setFormError(result.error);
      // Full load: the client router may hold app-shell segments rendered before this church existed.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard?welcome=1");
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormError message={formError} />
      <Field id="name" label="Church name" error={errors.name?.message}>
        <Input id="name" placeholder="e.g. Grace Community Church" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <Field id="location" label="Location" error={errors.location?.message}>
          <Input id="location" placeholder="City, region" {...form.register("location")} />
        </Field>
        <Field id="currency" label="Currency" error={errors.currency?.message}>
          <Controller
            control={form.control}
            name="currency"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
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
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="contactEmail" label="Contact email" error={errors.contactEmail?.message}>
          <Input id="contactEmail" type="email" placeholder="Optional" {...form.register("contactEmail")} />
        </Field>
        <Field id="contactPhone" label="Contact phone" error={errors.contactPhone?.message}>
          <Input id="contactPhone" placeholder="Optional" {...form.register("contactPhone")} />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        We set up the standard roles, 13 departments and 18 budget categories for you. You can change them later.
      </p>
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Create church workspace
      </Button>
    </form>
  );
}
