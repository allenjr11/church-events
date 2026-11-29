"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { changeMemberRole, removeMember } from "@/lib/actions/church";
import type { RoleKey } from "@/lib/auth/permissions";

export function RoleSelect({
  memberId,
  value,
  roles,
}: {
  memberId: string;
  value: string;
  roles: { key: string; name: string }[];
}) {
  const [pending, startTransition] = useTransition();
  const [current, setCurrent] = useState(value);

  const change = (roleKey: string) => {
    const previous = current;
    setCurrent(roleKey);
    startTransition(async () => {
      const result = await changeMemberRole({ memberId, roleKey: roleKey as RoleKey });
      if (result.ok) toast.success(result.message);
      else {
        setCurrent(previous);
        toast.error(result.error);
      }
    });
  };

  return (
    <Select value={current} onValueChange={change} disabled={pending}>
      <SelectTrigger size="sm" className="w-48" aria-label="Role">
        {pending && <Loader2 className="animate-spin" />}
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
  );
}

export function MemberActions({
  memberId,
  name,
  invited,
  isSelf,
}: {
  memberId: string;
  name: string;
  invited: boolean;
  isSelf: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const title = invited ? "Cancel this invitation?" : isSelf ? "Leave this church?" : `Remove ${name}?`;
  const description = invited
    ? `${name} will no longer be able to join with this invitation.`
    : isSelf
      ? "You will lose access to this church's events and data immediately."
      : `${name} will lose access to this church's events and data. Their past activity stays in the log.`;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={invited ? `Cancel invitation for ${name}` : `Remove ${name}`}>
          <Trash2 className="text-muted-foreground" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Keep</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const result = await removeMember(memberId);
                if (result.ok) {
                  toast.success(invited ? "Invitation cancelled." : result.message);
                  setOpen(false);
                } else {
                  toast.error(result.error);
                }
              });
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {invited ? "Cancel invitation" : isSelf ? "Leave church" : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
