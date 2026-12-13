import {
  ArrowRight,
  BadgeCheck,
  FileCheck2,
  Fingerprint,
  Link2,
  LockKeyhole,
  Server,
} from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getOptionalUser } from "@/lib/auth/require-user";

const features = [
  {
    icon: Link2,
    title: "One secure invitation",
    description:
      "Generate a signed, expiring link. The client verifies their identity and sees only their handover.",
  },
  {
    icon: Fingerprint,
    title: "Guided authentication",
    description:
      "Vercel, GitHub and Supabase access is explained step by step. No passwords are ever collected by HandoverOS.",
  },
  {
    icon: BadgeCheck,
    title: "Verified, not assumed",
    description:
      "A transfer request is not a completed transfer. Every service is independently verified after handover.",
  },
  {
    icon: FileCheck2,
    title: "Complete audit trail",
    description:
      "Progress, retries, approvals and provider evidence are recorded and exported in a handover report.",
  },
];

const providers = [
  { name: "Vercel", mode: "OAuth + claim link" },
  { name: "GitHub", mode: "OAuth + transfer approval" },
  { name: "Supabase", mode: "Management API + guided transfer" },
  { name: "Domain", mode: "Registrar guidance + DNS checks" },
];

export default async function HomePage() {
  const user = await getOptionalUser();

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 lg:px-8">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <Button asChild size="sm">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/signup">Get started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-border/60">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-primary/10 via-background to-background"
          />
          <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center px-4 py-20 text-center lg:px-8 lg:py-28">
            <Badge variant="secondary" className="mb-6 gap-1.5">
              <LockKeyhole className="size-3" />
              Ownership handover for web studios
            </Badge>
            <h1 className="max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
              Hand over the website.
              <span className="block text-muted-foreground">Keep the trust.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg">
              HandoverOS turns provider-by-provider ownership transfer into one
              guided experience for your client — with verified outcomes and a
              report you can both keep.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href={user ? "/dashboard" : "/signup"}>
                  {user ? "Open dashboard" : "Start a handover"}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/login">Developer sign in</Link>
              </Button>
            </div>
            <p className="mt-5 text-xs text-muted-foreground">
              No client passwords. No automatic deletion. No unverified
              “completed” states.
            </p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 lg:px-8 lg:py-24">
          <div className="grid gap-4 sm:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-xl border border-border/80 bg-card p-6"
                >
                  <div className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </div>
                  <h2 className="text-base font-semibold">{feature.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-y border-border/60 bg-secondary/30">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 lg:px-8 lg:py-20">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">
                  Honest automation
                </h2>
                <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
                  Every provider operation is labelled automated, approval
                  required, or manual. We never pretend a manual step is
                  automatic.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/setup">
                  <Server className="size-3.5" />
                  Deployment setup
                </Link>
              </Button>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {providers.map((provider) => (
                <div
                  key={provider.name}
                  className="rounded-lg border border-border/80 bg-card p-4"
                >
                  <p className="text-sm font-semibold">{provider.name}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {provider.mode}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <Logo compact />
        <p>Built for careful handovers. Verify everything.</p>
      </footer>
    </div>
  );
}
