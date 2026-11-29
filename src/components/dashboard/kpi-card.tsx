import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon: LucideIcon;
  tone?: "default" | "danger" | "warning";
}) {
  return (
    <Card className="gap-3 px-5">
      <div className="flex items-center justify-between">
        <p className="text-[0.8rem] font-medium text-muted-foreground">{label}</p>
        <span
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-lg",
            tone === "danger" ? "bg-danger-soft text-destructive" : tone === "warning" ? "bg-warning-soft text-warning" : "bg-accent text-primary",
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="space-y-1">
        <p
          className={cn(
            "font-heading text-2xl font-semibold tracking-tight tabular-nums",
            tone === "danger" && "text-destructive",
          )}
        >
          {value}
        </p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
    </Card>
  );
}
