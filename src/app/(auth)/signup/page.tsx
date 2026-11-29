import type { Metadata } from "next";
import Link from "next/link";

import { SignUpForm } from "@/components/auth/signup-form";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <>
      <AuthHeading
        title="Create your account"
        description="Start a workspace for your church, or join one you have been invited to."
      />
      <SignUpForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
