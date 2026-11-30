import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { describeReasons, type Conflict } from "@/lib/events/conflicts";
import { cn } from "@/lib/utils";

/**
 * Conflicts seen from one event's point of view (`selfId`), or between pairs of events
 * when `selfId` is omitted (calendar).
 */
export function ConflictList({
  conflicts,
  selfId,
  linkOthers = true,
  className,
}: {
  conflicts: Conflict[];
  selfId?: string;
  linkOthers?: boolean;
  className?: string;
}) {
  if (!conflicts.length) return null;
  const sorted = [...conflicts].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "warning" ? -1 : 1));

  return (
    <ul className={cn("space-y-2", className)} data-testid="conflict-list">
      {sorted.map((c) => {
        const warning = c.severity === "warning";
        const Icon = warning ? TriangleAlert : Info;
        const otherIndex = selfId ? (c.eventIds[0] === selfId ? 1 : 0) : null;
        const label =
          otherIndex === null ? (
            <>
              <EventLink id={c.eventIds[0]} name={c.names[0]} link={linkOthers} /> and{" "}
              <EventLink id={c.eventIds[1]} name={c.names[1]} link={linkOthers} />
            </>
          ) : (
            <>
              Overlaps with <EventLink id={c.eventIds[otherIndex]} name={c.names[otherIndex]} link={linkOthers} />
            </>
          );
        return (
          <li
            key={c.eventIds.join(":")}
            className={cn(
              "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm",
              warning ? "border-warning/30 bg-warning-soft" : "border-info/20 bg-info-soft",
            )}
          >
            <Icon className={cn("mt-0.5 size-4 shrink-0", warning ? "text-warning" : "text-info")} />
            <div className="min-w-0">
              <p className="text-foreground">{label}</p>
              <p className="text-xs text-muted-foreground">
                {warning ? "Shared: " : ""}
                {describeReasons(c.reasons)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function EventLink({ id, name, link }: { id: string; name: string; link: boolean }) {
  if (!link || id === "new") return <span className="font-medium">{name}</span>;
  return (
    <Link href={`/events/${id}`} className="font-medium text-foreground underline-offset-2 hover:underline">
      {name}
    </Link>
  );
}

export function ConflictSummary({ conflicts }: { conflicts: Conflict[] }) {
  const warnings = conflicts.filter((c) => c.severity === "warning").length;
  if (!conflicts.length) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", warnings ? "text-warning" : "text-info")}>
      <CircleAlert className="size-3.5" />
      {warnings ? `${warnings} resource clash${warnings === 1 ? "" : "es"}` : `${conflicts.length} overlap${conflicts.length === 1 ? "" : "s"}`}
    </span>
  );
}
