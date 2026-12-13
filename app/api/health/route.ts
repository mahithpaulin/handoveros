import { NextResponse } from "next/server";

import { createAdminSupabaseClient, hasAdminEnv } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const env = {
    supabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    supabaseAnonKey: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    serviceRole: hasAdminEnv(),
    invitationSigning: Boolean(process.env.INVITATION_SIGNING_SECRET),
    tokenEncryption: Boolean(process.env.PROVIDER_TOKEN_ENCRYPTION_KEY),
    cronSecret: Boolean(process.env.CRON_SECRET),
  };

  let database: "ok" | "unavailable" | "not_configured" = "not_configured";

  if (hasSupabaseEnv() && hasAdminEnv()) {
    try {
      const admin = createAdminSupabaseClient();
      const { error } = await admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .limit(1);
      database = error ? "unavailable" : "ok";
    } catch {
      database = "unavailable";
    }
  }

  const healthy = database === "ok";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      database,
      environment: env,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
