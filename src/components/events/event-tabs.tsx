"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type Tab = { label: string; segment?: string; stage?: number };

/** Workspace tabs from the spec; tabs whose module is not built yet show the roadmap stage that delivers it. */
const TABS: Tab[] = [
  { label: "Overview", segment: "" },
  { label: "Plan", segment: "plan" },
  { label: "Budget", segment: "budget" },
  { label: "Timeline", stage: 4 },
  { label: "Tasks", stage: 4 },
  { label: "Procurement", stage: 5 },
  { label: "Departments", stage: 4 },
  { label: "Attendance", segment: "attendance" },
  { label: "Expenses", stage: 5 },
  { label: "Reports", stage: 7 },
];

export function EventTabs({ eventId }: { eventId: string }) {
  const pathname = usePathname();
  const base = `/events/${eventId}`;

  return (
    <nav aria-label="Event sections" className="-mx-1 flex gap-1 overflow-x-auto border-b px-1">
      {TABS.map((tab) => {
        if (tab.segment === undefined) {
          return (
            <Tooltip key={tab.label}>
              <TooltipTrigger asChild>
                <span
                  aria-disabled="true"
                  tabIndex={0}
                  className="-mb-px inline-flex cursor-not-allowed items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap text-muted-foreground/60 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {tab.label}
                  <span className="rounded bg-muted px-1 py-px text-[0.6rem] font-medium text-muted-foreground">S{tab.stage}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>Not built yet. Arrives in roadmap stage {tab.stage}.</TooltipContent>
            </Tooltip>
          );
        }
        const href = tab.segment ? `${base}/${tab.segment}` : base;
        const active = pathname === href;
        return (
          <Link
            key={tab.label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
