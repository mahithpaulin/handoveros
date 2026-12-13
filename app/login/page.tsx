import type { Metadata } from "next";
import Link from "next/link";

import { AuthLayout } from "@/components/auth/auth-layout";
import { LoginForm } from "@/components/auth/login-form";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Sign in" };

const ERROR_MESSAGES: Record<string, string> = {
  confirm_failed: "That confirmation link is invalid or has expired.",
  auth_failed: "We could not complete sign in. Please try again.",
  account_exists: "An account with this email already exists. Sign in instead.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.next?.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/dashboard";
  const error = params.error ? ERROR_MESSAGES[params.error] : undefined;

  return (
    <AuthLayout
      title="Welcome back"
      description="Sign in to manage clients, projects and handovers."
      footer={
        <>
          New to HandoverOS?{" "}
          <Link href="/signup" className="font-medium text-foreground hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {error ? (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {params.notice === "email_confirmed" ? (
        <Alert variant="success" className="mb-5">
          <AlertDescription>
            Email confirmed. You can sign in now.
          </AlertDescription>
        </Alert>
      ) : null}
      <LoginForm nextPath={nextPath} />
    </AuthLayout>
  );
}
