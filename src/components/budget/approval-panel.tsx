"use client";

import { format } from "date-fns";
import { CheckCircle2, Clock, Loader2, Send, Undo2, XCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { decideBudgetApproval, requestBudgetApproval, withdrawBudgetApproval } from "@/lib/actions/budget";
import type { Approval } from "@/lib/budget/data";
import { formatMoney } from "@/lib/format";

const STATUS = {
  pending: { label: "Awaiting approval", variant: "warning", icon: Clock },
  approved: { label: "Approved", variant: "success", icon: CheckCircle2 },
  rejected: { label: "Rejected", variant: "danger", icon: XCircle },
} as const;

type Props = {
  eventId: string;
  approvals: Approval[];
  currency: string;
  grandTotal: number;
  itemCount: number;
  unpricedCount: number;
  canManage: boolean;
  canApprove: boolean;
  userId: string;
  allowSelfApproval: boolean;
  closed: boolean;
};

export function ApprovalPanel(props: Props) {
  const { approvals, currency } = props;
  const pending = approvals.find((a) => a.status === "pending") ?? null;
  const history = approvals.filter((a) => a !== pending);

  return (
    <Card id="approval">
      <CardHeader>
        <CardTitle>Approval</CardTitle>
        <CardDescription>
          A submitted budget is locked until it is approved, rejected or withdrawn. Editing an approved item sends it back to draft.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {pending ? <PendingRequest {...props} request={pending} /> : <RequestControl {...props} />}
        {history.length > 0 && (
          <div className="grid gap-2">
            <p className="text-sm font-medium">History</p>
            <ol className="grid gap-2" data-testid="approval-history">
              {history.map((a) => {
                const s = STATUS[a.status];
                return (
                  <li key={a.id} className="rounded-lg border px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={s.variant}>
                        <s.icon />
                        {s.label}
                      </Badge>
                      <span className="font-medium tabular-nums">{formatMoney(a.amount, a.currency ?? currency)}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Requested by {a.requester ?? "a former member"} on {format(new Date(a.requestedAt), "d MMM yyyy")}
                      {a.decidedAt && ` · decided by ${a.decider ?? "a former member"} on ${format(new Date(a.decidedAt), "d MMM yyyy")}`}
                    </p>
                    {a.decisionNotes && <p className="mt-1 text-xs">“{a.decisionNotes}”</p>}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RequestControl({ eventId, currency, grandTotal, itemCount, unpricedCount, canManage, closed }: Props) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [pending, startTransition] = useTransition();
  const blocker = closed
    ? "This event is closed."
    : itemCount === 0
      ? "Add budget items before asking for approval."
      : unpricedCount > 0
        ? `${unpricedCount} item${unpricedCount === 1 ? " has" : "s have"} no price yet. Price every item before asking for approval.`
        : null;

  if (!canManage) {
    return <p className="text-sm text-muted-foreground">No approval request is open. Members who manage budgets can submit one.</p>;
  }

  const submit = () =>
    startTransition(async () => {
      const result = await requestBudgetApproval(eventId, { notes });
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        setNotes("");
      } else {
        toast.error(result.error);
      }
    });

  return (
    <div className="grid gap-2">
      {blocker && (
        <p className="text-sm text-muted-foreground" data-testid="approval-blocker">
          {blocker}
        </p>
      )}
      <Button className="w-fit" onClick={() => setOpen(true)} disabled={Boolean(blocker)}>
        <Send />
        Request approval
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request budget approval</DialogTitle>
            <DialogDescription>
              Approvers are notified. The budget of {formatMoney(grandTotal, currency)} (including contingency) is locked while they review it.
            </DialogDescription>
          </DialogHeader>
          <Field id="approval-notes" label="Note for the approver (optional)">
            <Textarea id="approval-notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Submit for approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PendingRequest({
  eventId,
  request,
  currency,
  canApprove,
  canManage,
  userId,
  allowSelfApproval,
}: Props & { request: Approval }) {
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ownRequest = request.requestedBy === userId;
  const mayDecide = canApprove && (!ownRequest || allowSelfApproval);

  const decide = () => {
    if (!decision) return;
    if (decision === "rejected" && !notes.trim()) {
      setError("Give a reason so the requester can fix the budget");
      return;
    }
    startTransition(async () => {
      const result = await decideBudgetApproval(eventId, request.id, { decision, notes });
      if (result.ok) {
        toast.success(result.message);
        setDecision(null);
        setNotes("");
      } else {
        toast.error(result.error);
      }
    });
  };

  const withdraw = () =>
    startTransition(async () => {
      const result = await withdrawBudgetApproval(eventId, request.id);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });

  return (
    <div className="grid gap-3 rounded-xl border border-warning/30 bg-warning-soft/40 p-4" data-testid="pending-approval">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="warning">
          <Clock />
          Awaiting approval
        </Badge>
        <span className="text-lg font-semibold tabular-nums">{formatMoney(request.amount, request.currency ?? currency)}</span>
      </div>
      <p className="text-sm text-muted-foreground">
        Submitted by {request.requester ?? "a former member"} on {format(new Date(request.requestedAt), "d MMM yyyy, HH:mm")}
        {request.subtotal !== null &&
          ` · subtotal ${formatMoney(request.subtotal, request.currency ?? currency)} + ${request.contingencyPct ?? 0}% contingency · ${request.itemCount ?? 0} items`}
      </p>
      {request.notes && <p className="text-sm">“{request.notes}”</p>}
      <div className="flex flex-wrap gap-2">
        {mayDecide && (
          <>
            <Button onClick={() => setDecision("approved")} disabled={pending}>
              <CheckCircle2 />
              Approve
            </Button>
            <Button variant="outline" onClick={() => setDecision("rejected")} disabled={pending}>
              <XCircle />
              Reject
            </Button>
          </>
        )}
        {canManage && ownRequest && (
          <Button variant="ghost" onClick={withdraw} disabled={pending}>
            {pending && !decision ? <Loader2 className="animate-spin" /> : <Undo2 />}
            Withdraw request
          </Button>
        )}
      </div>
      {canApprove && ownRequest && !allowSelfApproval && (
        <p className="text-xs text-muted-foreground">You submitted this request, so another approver must decide it.</p>
      )}
      {!canApprove && <p className="text-xs text-muted-foreground">A pastor, finance officer or administrator will review it.</p>}

      <Dialog
        open={decision !== null}
        onOpenChange={(o) => {
          if (!o) {
            setDecision(null);
            setError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{decision === "approved" ? "Approve this budget?" : "Reject this budget?"}</DialogTitle>
            <DialogDescription>
              {decision === "approved"
                ? `${formatMoney(request.amount, request.currency ?? currency)} becomes the event's approved budget.`
                : "The budget goes back to draft so the organizer can change it and submit again."}
            </DialogDescription>
          </DialogHeader>
          <Field
            id="decision-notes"
            label={decision === "rejected" ? "Reason" : "Note (optional)"}
            error={error ?? undefined}
          >
            <Textarea
              id="decision-notes"
              value={notes}
              maxLength={1000}
              rows={3}
              aria-invalid={Boolean(error)}
              onChange={(e) => {
                setNotes(e.target.value);
                setError(null);
              }}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecision(null)} disabled={pending}>
              Cancel
            </Button>
            <Button variant={decision === "rejected" ? "destructive" : "default"} onClick={decide} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {decision === "approved" ? "Approve budget" : "Reject budget"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
