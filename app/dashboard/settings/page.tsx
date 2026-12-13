import { KeyRound, ShieldCheck, UserRound } from "lucide-react";

import { SettingsForm } from "@/components/dashboard/settings-form";
import { PageHeader } from "@/components/shared/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";

const SECURITY_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "INVITATION_SIGNING_SECRET",
  "PROVIDER_TOKEN_ENCRYPTION_KEY",
  "CRON_SECRET",
];

export default async function SettingsPage() {
  const { user, profile } = await requireUser();

  return (
    <>
      <PageHeader
        title="Settings"
        description="Your developer profile and deployment security posture."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <UserRound className="size-4 text-muted-foreground" />
                Profile
              </CardTitle>
              <CardDescription>
                Shown in handover reports and the client portal.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsForm profile={profile} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <KeyRound className="size-4 text-muted-foreground" />
                Account
              </CardTitle>
              <CardDescription>
                Authentication is managed by Supabase Auth.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="font-medium">{user.email ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">User ID</p>
                <p className="font-mono text-xs">{user.id}</p>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Password resets and email changes are completed through the
                Supabase-hosted authentication flow. HandoverOS never handles
                client passwords.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="size-4 text-muted-foreground" />
              Security posture
            </CardTitle>
            <CardDescription>
              Server-only configuration status. Values are never displayed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5">
              {SECURITY_ENV.map((key) => {
                const configured = Boolean(process.env[key]);
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <code className="truncate">{key}</code>
                    <span
                      className={
                        configured
                          ? "shrink-0 font-medium text-success"
                          : "shrink-0 font-medium text-muted-foreground"
                      }
                    >
                      {configured ? "Set" : "Missing"}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 space-y-2 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
              <p>Provider credentials are encrypted with AES-256-GCM.</p>
              <p>Invitation links are signed, hashed at rest and expiring.</p>
              <p>Ownership changes require explicit client approval.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
