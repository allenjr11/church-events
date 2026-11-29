import { LogOut } from "lucide-react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/actions/auth";

export function SignOutButton({ variant = "outline" }: { variant?: ComponentProps<typeof Button>["variant"] }) {
  return (
    <form action={signOut}>
      <Button type="submit" variant={variant}>
        <LogOut />
        Sign out
      </Button>
    </form>
  );
}
