"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV_SECTIONS } from "./nav-config";

/** The pathname is unknown while prerendering dynamic routes, so the links render without an active item until it streams in. */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavLinks pathname="" onNavigate={onNavigate} />}>
      <ActiveNavLinks onNavigate={onNavigate} />
    </Suspense>
  );
}

function ActiveNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return <NavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-5">
      {NAV_SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="mb-1.5 px-3 text-[0.68rem] font-semibold tracking-wider text-muted-foreground/80 uppercase">
            {section.title}
          </p>
          <ul className="space-y-0.5">
            {section.items.map(({ label, href, icon: Icon, stage }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              if (stage) {
                return (
                  <li key={href}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          aria-disabled="true"
                          tabIndex={0}
                          className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/60 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="flex-1 truncate">{label}</span>
                          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium text-muted-foreground">
                            Stage {stage}
                          </span>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="right">Not built yet. Arrives in roadmap stage {stage}.</TooltipContent>
                    </Tooltip>
                  </li>
                );
              }
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
                    <span className="truncate">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
