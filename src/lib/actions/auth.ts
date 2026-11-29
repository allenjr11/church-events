"use server";

import { redirect } from "next/navigation";

import { invalid, type ActionResult } from "@/lib/action-result";
import { siteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type SignInInput,
  type SignUpInput,
} from "@/lib/validation/auth";

export async function signIn(input: SignInInput, next?: string | null): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { ok: false, error: "Confirm your email address first. Check your inbox for the link." };
    }
    if (error.status === 429) {
      return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
    }
    return { ok: false, error: "Incorrect email or password." };
  }

  redirect(safeNextPath(next, "/dashboard"));
}

export async function signUp(input: SignUpInput): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/dashboard`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      return { ok: false, error: "An account with this email already exists. Sign in instead." };
    }
    if (error.code === "weak_password") {
      return { ok: false, error: "Choose a stronger password." };
    }
    console.error("signUp failed", error);
    return { ok: false, error: "We could not create your account. Please try again." };
  }

  // With email confirmation disabled Supabase returns a session immediately.
  if (data.session) redirect("/dashboard");

  return {
    ok: true,
    message: `We sent a confirmation link to ${parsed.data.email}. Open it to finish creating your account.`,
  };
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password`,
  });
  if (error && error.status === 429) {
    return { ok: false, error: "Too many requests. Wait a few minutes and try again." };
  }

  // Same response whether or not the account exists, so emails cannot be enumerated.
  return {
    ok: true,
    message: "If an account exists for that email, a password reset link is on its way.",
  };
}

export async function updatePassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { ok: false, error: "Choose a password different from your current one." };
    }
    return { ok: false, error: "Your reset link has expired. Request a new one." };
  }

  redirect("/dashboard?passwordUpdated=1");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
