import { NextResponse } from "next/server";

import { safeEqual } from "@/lib/security/crypto";
import { createAdminSupabaseClient, hasAdminEnv } from "@/lib/supabase/admin";
import "@/lib/transfer-engine/handlers";
import { claimAndProcessTasks } from "@/lib/transfer-engine/queue";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;

  return safeEqual(header.slice("Bearer ".length), secret);
}

async function handle(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured." },
      { status: 503 },
    );
  }

  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  if (!hasAdminEnv()) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 },
    );
  }

  try {
    const result = await claimAndProcessTasks(5);

    if (result.claimed > 0) {
      await createAdminSupabaseClient().from("audit_logs").insert({
        actor_type: "system",
        action: "worker.tick",
        resource_type: "transfer_tasks",
        metadata: { claimed: result.claimed },
      });
    }

    return NextResponse.json({ ok: true, claimed: result.claimed });
  } catch (error) {
    console.error("[worker] tick failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: "Worker tick failed." },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
