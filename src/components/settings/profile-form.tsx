"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateMyProfile } from "@/lib/actions/church";
import { profileSchema, type ProfileInput } from "@/lib/validation/church";

export function ProfileForm({ email, defaults }: { email: string; defaults: ProfileInput }) {
  const [pending, startTransition] = useTransition();
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: defaults });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await updateMyProfile(values);
      if (result.ok) {
        toast.success(result.message);
        form.reset(values);
      } else toast.error(result.error);
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field id="email" label="Email" hint="Used to sign in and to receive invitations.">
        <Input id="email" value={email} readOnly disabled />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="fullName" label="Full name" error={errors.fullName?.message}>
          <Input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} {...form.register("fullName")} />
        </Field>
        <Field id="phone" label="Phone" error={errors.phone?.message}>
          <Input id="phone" autoComplete="tel" {...form.register("phone")} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <Link href="/reset-password" className="text-sm font-medium text-primary hover:underline">
          Change password
        </Link>
        <Button type="submit" disabled={pending || !isDirty}>
          {pending && <Loader2 className="animate-spin" />}
          Save profile
        </Button>
      </div>
    </form>
  );
}
