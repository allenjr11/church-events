"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <span className="mb-4 inline-flex size-12 items-center justify-center rounded-xl bg-danger-soft text-destructive">
        <TriangleAlert className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We could not load this page. Check your connection and try again. If it keeps happening, share this reference
        with your administrator{error.digest ? `: ${error.digest}` : "."}
      </p>
      <Button className="mt-6" onClick={reset}>
        <RotateCcw />
        Try again
      </Button>
    </div>
  );
}
