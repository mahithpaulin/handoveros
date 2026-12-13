import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Setup required" };

const ENV_VARS: { key: string; description: string }[] = [
  {
    key: "NEXT_PUBLIC_SUPABASE_URL",
    description: "Supabase project URL (Project Settings → API).",
  },
  {
    key: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    description: "Supabase anon/publishable key. Safe for the browser.",
  },
  {
    key: "SUPABASE_SERVICE_ROLE_KEY",
    description:
      "Server-only key used for job processing and verified identity linking. Never expose it.",
  },
  {
    key: "NEXT_PUBLIC_SITE_URL",
    description: "Public origin, e.g. https://handoveros.example.com.",
  },
  {
    key: "INVITATION_SIGNING_SECRET",
    description: "32+ random characters used to sign client invitation links.",
  },
  {
    key: "PROVIDER_TOKEN_ENCRYPTION_KEY",
    description: "Base64-encoded 32-byte key for AES-256-GCM provider secrets.",
  },
  {
    key: "CRON_SECRET",
    description: "Bearer secret for the database-backed transfer worker.",
  },
  {
    key: "VERCEL_CLIENT_ID / VERCEL_CLIENT_SECRET",
    description: "Phase 3 Vercel OAuth app credentials.",
  },
  {
    key: "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET",
    description: "Phase 4 GitHub OAuth app credentials.",
  },
  {
    key: "SUPABASE_MANAGEMENT_API_TOKEN",
    description: "Phase 5 Supabase Management API token (optional until then).",
  },
];

function isConfigured(key: string) {
  if (key.includes(" / ")) {
    return key.split(" / ").every((part) => Boolean(process.env[part]));
  }
  return Boolean(process.env[key]);
}

export default function SetupPage() {
  const missing = ENV_VARS.filter((item) => !isConfigured(item.key));
  const ready = missing.length === 0;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 py-10 lg:px-8">
      <Logo />
      <main className="mt-12 flex-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {ready ? "Environment configured" : "Finish connecting HandoverOS"}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          HandoverOS requires Supabase for authentication, persistence and
          background jobs. Apply the migrations in{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-xs">
            supabase/migrations
          </code>{" "}
          before signing in.
        </p>

        <div className="mt-8 space-y-2">
          {ENV_VARS.map((item) => {
            const configured = isConfigured(item.key);
            return (
              <div
                key={item.key}
                className="flex flex-col gap-1 rounded-lg border border-border/80 bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <code className="text-xs font-medium">{item.key}</code>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>
                <span
                  className={
                    configured
                      ? "text-xs font-medium text-success"
                      : "text-xs font-medium text-muted-foreground"
                  }
                >
                  {configured ? "Set" : "Missing"}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/">Back to home</Link>
          </Button>
          <Button asChild>
            <Link href="/login">Try sign in</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
