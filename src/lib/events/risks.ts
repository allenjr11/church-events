import { differenceInCalendarDays, parseISO } from "date-fns";

export type Risk = { severity: "high" | "medium" | "low"; title: string; detail: string };

export type RiskInput = {
  status: string;
  startDate: string;
  endDate: string;
  today: string;
  location: string | null;
  organizerId: string | null;
  expectedAttendees: number;
  invitedGuests: number;
  requirementsCount: number;
  approvedBudget: number | null;
  actualSpend: number;
  pendingSpend: number;
  overdueTasks: number;
  formatMoney: (n: number) => string;
};

/** Plain, explainable warnings about an event's state. Nothing here is a score or an estimate. */
export function eventRisks(e: RiskInput): Risk[] {
  if (e.status === "cancelled" || e.status === "completed") return [];
  const daysToStart = differenceInCalendarDays(parseISO(e.startDate), parseISO(e.today));
  const over = e.endDate < e.today;
  const risks: Risk[] = [];

  if (over) {
    risks.push({ severity: "medium", title: "Event date has passed", detail: "Mark it completed, or reschedule it if it was postponed." });
  }
  if (!over && e.status === "draft" && daysToStart <= 30) {
    risks.push({
      severity: daysToStart <= 14 ? "high" : "medium",
      title: "Still a draft",
      detail: `Starts in ${Math.max(daysToStart, 0)} days but planning has not been confirmed.`,
    });
  }
  if (e.overdueTasks > 0) {
    risks.push({
      severity: "high",
      title: `${e.overdueTasks} overdue task${e.overdueTasks === 1 ? "" : "s"}`,
      detail: "Tasks past their due date that are not completed.",
    });
  }
  if (e.approvedBudget === null && !over && daysToStart <= 30) {
    risks.push({ severity: daysToStart <= 14 ? "high" : "medium", title: "No approved budget", detail: `Starts in ${Math.max(daysToStart, 0)} days without an approved budget.` });
  }
  if (e.approvedBudget !== null && e.actualSpend > e.approvedBudget) {
    risks.push({
      severity: "high",
      title: "Over budget",
      detail: `Approved spending of ${e.formatMoney(e.actualSpend)} exceeds the approved budget of ${e.formatMoney(e.approvedBudget)}.`,
    });
  }
  if (e.pendingSpend > 0) {
    risks.push({ severity: "low", title: "Expenses awaiting approval", detail: `${e.formatMoney(e.pendingSpend)} recorded but not yet approved.` });
  }
  if (!e.organizerId) risks.push({ severity: "medium", title: "No organizer", detail: "Assign someone accountable for the event." });
  if (!e.location) risks.push({ severity: "medium", title: "No venue", detail: "Set the venue so clashes with other events can be checked." });
  if (e.expectedAttendees + e.invitedGuests === 0) {
    risks.push({ severity: "low", title: "No attendance estimate", detail: "Quantities for food, water and chairs need a headcount." });
  }
  if (e.requirementsCount === 0) {
    risks.push({ severity: "low", title: "No requirements listed", detail: "List what the event needs so nothing is forgotten." });
  }

  const order = { high: 0, medium: 1, low: 2 };
  return risks.sort((a, b) => order[a.severity] - order[b.severity]);
}
