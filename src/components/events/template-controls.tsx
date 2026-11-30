"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Ellipsis, Eye, Loader2, Pencil, Trash2 } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteTemplate, updateTemplate } from "@/lib/actions/events";
import { templateSchema, type TemplateInput } from "@/lib/validation/event";

export function TemplatePreview({ name, description, footer, children }: { name: string; description: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Eye />
          Preview
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

export function TemplateMenu({ id, name, description }: { id: string; name: string; description: string | null }) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<TemplateInput>({ resolver: zodResolver(templateSchema), defaultValues: { name, description: description ?? "" } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await updateTemplate(id, values);
      if (result.ok) {
        toast.success(result.message);
        setEditOpen(false);
      } else {
        toast.error(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof TemplateInput, { message: m?.[0] }));
      }
    }),
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Manage ${name}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem
            onSelect={() => {
              form.reset({ name, description: description ?? "" });
              setEditOpen(true);
            }}
          >
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Edit template</DialogTitle>
              <DialogDescription>To change what the template contains, create an event from it, adjust it, and save that event as a new template.</DialogDescription>
            </DialogHeader>
            <Field id={`tpl-name-${id}`} label="Template name" error={errors.name?.message}>
              <Input id={`tpl-name-${id}`} aria-invalid={Boolean(errors.name)} {...form.register("name")} />
            </Field>
            <Field id={`tpl-desc-${id}`} label="Description" error={errors.description?.message} hint="Optional">
              <Textarea id={`tpl-desc-${id}`} rows={3} {...form.register("description")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={pending}>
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

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{name}”?</AlertDialogTitle>
            <AlertDialogDescription>Events already created from this template are not affected.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep template</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const result = await deleteTemplate(id);
                  if (result.ok) {
                    toast.success(result.message);
                    setDeleteOpen(false);
                  } else {
                    toast.error(result.error);
                  }
                });
              }}
            >
              {pending && <Loader2 className="animate-spin" />}
              Delete template
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
