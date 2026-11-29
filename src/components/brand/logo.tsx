import { Church } from "lucide-react";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-card",
        className,
      )}
    >
      <Church className="size-5" strokeWidth={1.75} />
    </span>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={inverted ? "bg-white/15 text-white shadow-none" : undefined} />
      <span className="leading-tight">
        <span className={cn("block font-heading text-[0.95rem] font-semibold", inverted ? "text-white" : "text-foreground")}>
          Church Events
        </span>
        <span className={cn("block text-xs", inverted ? "text-white/70" : "text-muted-foreground")}>
          Planning &amp; management
        </span>
      </span>
    </span>
  );
}
