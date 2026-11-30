"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCustomType, deleteCustomType } from "@/lib/actions/events";
import { customTypeSchema, type CustomTypeInput } from "@/lib/validation/event";

export function CustomTypeForm() {
  const [pending, startTransition] = useTransition();
  const form = useForm<CustomTypeInput>({ resolver: zodResolver(customTypeSchema), defaultValues: { name: "", description: "" } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await createCustomType(values);
      if (result.ok) {
        toast.success(result.message);
        form.reset();
      } else {
        toast.error(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof CustomTypeInput, { message: m?.[0] }));
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field id="custom-type-name" label="Name" error={errors.name?.message}>
        <Input id="custom-type-name" placeholder="e.g. Marriage seminar" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
      </Field>
      <Field id="custom-type-description" label="Description" hint="Optional" error={errors.description?.message}>
        <Textarea id="custom-type-description" rows={2} {...form.register("description")} />
      </Field>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        Add event type
      </Button>
    </form>
  );
}

export function DeleteCustomTypeButton({ id, name, used }: { id: string; name: string; used: number }) {
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${name}`}>
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove “{name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            It will no longer be offered when creating events.
            {used > 0 && ` The ${used} event${used === 1 ? "" : "s"} already using it keep their type.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Keep</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await deleteCustomType(id);
                if (result.ok) toast.success(result.message);
                else toast.error(result.error);
              })
            }
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
