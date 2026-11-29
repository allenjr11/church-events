import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

// Landing point for email links (sign-up confirmation, password recovery, invites).
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"), "/dashboard");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let failed = true;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failed = Boolean(error);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    failed = Boolean(error);
  }

  const url = request.nextUrl.clone();
  url.search = "";
  if (failed) {
    url.pathname = "/login";
    url.searchParams.set("error", "link_invalid");
  } else {
    const target = new URL(next, request.nextUrl.origin);
    url.pathname = target.pathname;
    target.searchParams.forEach((value, key) => url.searchParams.set(key, value));
  }
  return NextResponse.redirect(url);
}
