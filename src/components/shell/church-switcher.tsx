"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { LogoMark } from "@/components/brand/logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchChurch } from "@/lib/actions/church";
import type { MembershipSummary } from "@/lib/auth/context";

export function ChurchSwitcher({
  activeChurchId,
  activeChurchName,
  roleName,
  memberships,
}: {
  activeChurchId: string;
  activeChurchName: string;
  roleName: string;
  memberships: MembershipSummary[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const select = (churchId: string, name: string) => {
    if (churchId === activeChurchId) return;
    startTransition(async () => {
      const result = await switchChurch(churchId);
      if (result.ok) {
        toast.success(`Switched to ${name}`);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted"
      >
        <LogoMark />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{activeChurchName}</span>
          <span className="block truncate text-xs text-muted-foreground">{roleName}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Your churches</DropdownMenuLabel>
        {memberships.map((m) => (
          <DropdownMenuItem key={m.churchId} onSelect={() => select(m.churchId, m.churchName)}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{m.churchName}</span>
              <span className="block text-xs text-muted-foreground">{m.roleName}</span>
            </span>
            {m.churchId === activeChurchId && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding">
            <Plus className="size-4" />
            Create another church
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
