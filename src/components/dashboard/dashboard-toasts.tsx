"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** One-off confirmations passed via query string after a redirect; strips the flag afterwards. */
export function DashboardToasts({ welcome, passwordUpdated }: { welcome: boolean; passwordUpdated: boolean }) {
  useEffect(() => {
    if (!welcome && !passwordUpdated) return;
    if (welcome) toast.success("Your church workspace is ready.");
    if (passwordUpdated) toast.success("Your password has been updated.");
    // Rewrite the URL without navigating: a router navigation could replay a stale cached render.
    const url = new URL(window.location.href);
    url.searchParams.delete("welcome");
    url.searchParams.delete("passwordUpdated");
    window.history.replaceState(window.history.state, "", url);
  }, [welcome, passwordUpdated]);

  return null;
}
