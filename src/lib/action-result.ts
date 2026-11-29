import type { z } from "zod";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export function invalid(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
}

/** Maps Postgres/PostgREST errors to messages that are safe and useful to show. */
export function dbError(error: { code?: string; message: string }, fallback: string): ActionResult<never> {
  if (error.code === "42501") return { ok: false, error: "You do not have permission to do that." };
  if (error.code === "P0001" || error.code === "22023" || error.code === "23505") {
    return { ok: false, error: error.message };
  }
  console.error(fallback, error);
  return { ok: false, error: fallback };
}
