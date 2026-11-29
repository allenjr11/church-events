"use client";

import { format, parseISO } from "date-fns";
import { CalendarRange, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RANGE_PRESETS, type DashboardRange, type RangePreset } from "@/lib/dashboard/range";
import { cn } from "@/lib/utils";

const QUICK: Exclude<RangePreset, "custom">[] = ["recent", "week", "month", "year"];

export function RangeFilter({ range }: { range: DashboardRange }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const customInvalid = !from || !to || to < from;

  const go = (params: Record<string, string>) =>
    startTransition(() => router.push(`${pathname}?${new URLSearchParams(params).toString()}`, { scroll: false }));

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <div className="flex flex-wrap items-center gap-1 rounded-xl border bg-card p-1 shadow-card">
        {QUICK.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => go(key === "recent" ? {} : { range: key })}
            aria-pressed={range.preset === key}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              range.preset === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {RANGE_PRESETS[key]}
          </button>
        ))}
        <Popover
          open={open}
          onOpenChange={(next) => {
            if (next) {
              setFrom(range.from);
              setTo(range.to);
            }
            setOpen(next);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-pressed={range.preset === "custom"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                range.preset === "custom" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <CalendarRange className="size-3.5" />
              Custom
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72">
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (customInvalid) return;
                setOpen(false);
                go({ range: "custom", from, to });
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="range-from" className="text-xs">From</Label>
                  <Input id="range-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="range-to" className="text-xs">To</Label>
                  <Input id="range-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
                </div>
              </div>
              {from && to && to < from && <p className="text-xs text-destructive">The end date must be after the start date.</p>}
              <Button type="submit" disabled={customInvalid}>Apply range</Button>
            </form>
          </PopoverContent>
        </Popover>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {pending && <Loader2 className="size-3 animate-spin" />}
        Events starting {format(parseISO(range.from), "d MMM yyyy")} – {format(parseISO(range.to), "d MMM yyyy")}
      </p>
    </div>
  );
}
