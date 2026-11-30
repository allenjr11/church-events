"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Ellipsis, LayoutTemplate, Loader2, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteEvent, saveEventAsTemplate, setEventStatus } from "@/lib/actions/events";
import { EVENT_STATUS } from "@/lib/labels";
import { EVENT_STATUSES, templateSchema, type TemplateInput } from "@/lib/validation/event";

type Status = (typeof EVENT_STATUSES)[number];

export function EventActions({ eventId, eventName, status }: { eventId: string; eventName: string; status: Status }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const changeStatus = (next: string) => {
    if (next === status) return;
    startTransition(async () => {
      const result = await setEventStatus(eventId, next);
      if (result.ok) toast.success(`Moved to ${EVENT_STATUS[next as Status].label}.`);
      else toast.error(result.error);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Status: {EVENT_STATUS[status].label}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Change status</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={status} onValueChange={changeStatus}>
            {EVENT_STATUSES.map((s) => (
              <DropdownMenuRadioItem key={s} value={s}>
                {EVENT_STATUS[s].label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button asChild>
        <Link href={`/events/${eventId}/edit`}>
          <Pencil />
          Edit
        </Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="More actions">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setTemplateOpen(true)}>
            <LayoutTemplate />
            Save as template
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
            <Trash2 />
            Delete event
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SaveTemplateDialog eventId={eventId} eventName={eventName} open={templateOpen} onOpenChange={setTemplateOpen} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{eventName}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Its requirements, budget items, tasks, procurement list and attendance are deleted too. This cannot be undone.
              Events with recorded expenses cannot be deleted; cancel them instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep event</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const result = await deleteEvent(eventId);
                  if (result.ok) {
                    toast.success(result.message);
                    setDeleteOpen(false);
                    router.push("/events");
                  } else {
                    toast.error(result.error);
                  }
                });
              }}
            >
              {pending && <Loader2 className="animate-spin" />}
              Delete event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SaveTemplateDialog({
  eventId,
  eventName,
  open,
  onOpenChange,
}: {
  eventId: string;
  eventName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<TemplateInput>({
    resolver: zodResolver(templateSchema),
    defaultValues: { name: eventName, description: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await saveEventAsTemplate(eventId, values);
      if (result.ok) {
        toast.success(result.message, {
          action: { label: "View templates", onClick: () => router.push("/events/templates") },
        });
        onOpenChange(false);
        form.reset({ name: eventName, description: "" });
      } else {
        toast.error(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof TemplateInput, { message: m?.[0] }));
      }
    }),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Save as template</DialogTitle>
            <DialogDescription>
              Reuse this event&apos;s type, timing, requirements, assumptions, departments, budget categories and task timeline
              for future events. Dates and quantities are recalculated when the template is used.
            </DialogDescription>
          </DialogHeader>
          <Field id="template-name" label="Template name" error={errors.name?.message}>
            <Input id="template-name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
          </Field>
          <Field id="template-description" label="Description" error={errors.description?.message} hint="Optional">
            <Textarea id="template-description" rows={3} {...form.register("description")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Save template
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
