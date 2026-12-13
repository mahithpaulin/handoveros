"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import {
  disconnectIntegration,
  saveIntegrationCredentials,
} from "@/lib/integrations/credentials";
import { listSupabaseOrganizations } from "@/lib/integrations/supabase/client";
import { writeAuditLog } from "@/lib/security/audit";
import { consumeRateLimit } from "@/lib/security/rate-limit";

const providerSchema = z.enum(["vercel", "github", "supabase"]);

export async function disconnectIntegrationAction(formData: FormData) {
  const { user } = await requireUser();
  const provider = providerSchema.safeParse(formData.get("provider"));
  if (!provider.success) redirect("/dashboard/integrations");

  await disconnectIntegration(user.id, provider.data);

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "integration.disconnected",
    resourceType: "integration",
    resourceId: user.id,
    metadata: { provider: provider.data },
  });

  revalidatePath("/dashboard/integrations");
  redirect(`/dashboard/integrations?disconnected=${provider.data}`);
}


export type SupabaseTokenState = {
  error?: string;
  notice?: string;
} | null;

export async function connectSupabaseTokenAction(
  _previous: SupabaseTokenState,
  formData: FormData,
): Promise<SupabaseTokenState> {
  const { user } = await requireUser();

  const limit = await consumeRateLimit(
    `supabase-token:${user.id}`,
    10,
    15 * 60,
  );
  if (!limit.allowed) {
    return { error: "Too many attempts. Wait a few minutes and try again." };
  }

  const token = z
    .string()
    .trim()
    .min(20, "Enter a Supabase Management API token.")
    .max(300, "That token is too long.")
    .safeParse(formData.get("token"));

  if (!token.success) {
    return { error: token.error.issues[0]?.message ?? "Invalid token." };
  }

  let organizations;
  try {
    organizations = await listSupabaseOrganizations(token.data);
  } catch {
    return {
      error:
        "Supabase rejected the token or could not be reached. Create a new token at supabase.com/dashboard/account/tokens and try again.",
    };
  }

  if (organizations.length === 0) {
    return {
      error:
        "That token cannot see any organizations. It needs access to both the source and destination organization.",
    };
  }

  await saveIntegrationCredentials({
    developerId: user.id,
    provider: "supabase",
    credentials: { access_token: token.data },
    accountLabel: `Management API · ${organizations.length} organization${
      organizations.length === 1 ? "" : "s"
    }`,
    scopes: null,
    metadata: {
      organization_slugs: organizations
        .map((organization) => organization.slug)
        .slice(0, 25),
    },
  });

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "integration.supabase_token_saved",
    resourceType: "integration",
    resourceId: user.id,
    metadata: { organization_count: organizations.length },
  });

  revalidatePath("/dashboard/integrations");
  return { notice: "Supabase Management API token saved." };
}
