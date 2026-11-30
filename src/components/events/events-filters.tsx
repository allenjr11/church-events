"use client";

import { Loader2, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { EventListParams, SortKey, WhenFilter } from "@/lib/events/data";
import { EVENT_STATUS, EVENT_TYPE_LABELS, PRIORITY_LABELS } from "@/lib/labels";

const ALL = "__all";

export function EventsFilters({
  params,
  sorts,
  whens,
}: {
  params: EventListParams;
  sorts: Record<SortKey, string>;
  whens: Record<WhenFilter, string>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.q);

  const push = (patch: Partial<Record<keyof EventListParams, string>>) => {
    const next = new URLSearchParams();
    const merged = { ...params, page: "", ...patch } as Record<string, string | number>;
    const defaults: Record<string, string> = { when: "upcoming", sort: "start_asc" };
    for (const [k, v] of Object.entries(merged)) {
      const value = String(v ?? "");
      if (value && value !== ALL && value !== defaults[k] && !(k === "page" && value === "1")) next.set(k, value);
    }
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  useEffect(() => {
    if (q.trim() === params.q) return;
    const t = setTimeout(() => push({ q: q.trim() }), 350);
    return () => clearTimeout(t);
    // Debounce on the search text only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = Boolean(params.q || params.status || params.type || params.priority || params.when !== "upcoming");

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, venue or theme"
          aria-label="Search events"
          className="h-9 pl-8"
        />
        {pending && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <FilterSelect label="When" value={params.when} onChange={(v) => push({ when: v })} options={whens} />
        <FilterSelect
          label="Status"
          value={params.status || ALL}
          onChange={(v) => push({ status: v })}
          options={{ [ALL]: "All statuses", ...Object.fromEntries(Object.entries(EVENT_STATUS).map(([k, s]) => [k, s.label])) }}
        />
        <FilterSelect
          label="Type"
          value={params.type || ALL}
          onChange={(v) => push({ type: v })}
          options={{ [ALL]: "All types", ...EVENT_TYPE_LABELS }}
        />
        <FilterSelect
          label="Priority"
          value={params.priority || ALL}
          onChange={(v) => push({ priority: v })}
          options={{ [ALL]: "Any priority", ...PRIORITY_LABELS }}
        />
        <FilterSelect label="Sort" value={params.sort} onChange={(v) => push({ sort: v })} options={sorts} />
        {active && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9"
            onClick={() => {
              setQ("");
              startTransition(() => router.replace(pathname, { scroll: false }));
            }}
          >
            <X />
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-9 w-full sm:w-auto sm:min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(options).map(([k, v]) => (
          <SelectItem key={k} value={k}>
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
