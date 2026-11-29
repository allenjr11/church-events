"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inviteMember } from "@/lib/actions/church";
import { inviteMemberSchema, type InviteMemberInput } from "@/lib/validation/church";

export function InviteMemberForm({ roles }: { roles: { key: string; name: string }[] }) {
  const [pending, startTransition] = useTransition();
  const form = useForm<InviteMemberInput>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: { email: "", roleKey: "viewer" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await inviteMember(values);
      if (result.ok) {
        toast.success(result.message);
        form.reset({ email: "", roleKey: values.roleKey });
      } else {
        toast.error(result.error);
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field id="invite-email" label="Email" error={errors.email?.message}>
        <Input id="invite-email" type="email" placeholder="name@church.org" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
      </Field>
      <Field id="invite-role" label="Role" error={errors.roleKey?.message}>
        <Controller
          control={form.control}
          name="roleKey"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="invite-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r.key} value={r.key}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <UserPlus />}
        Send invitation
      </Button>
    </form>
  );
}
