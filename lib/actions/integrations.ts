"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { disconnectIntegration } from "@/lib/integrations/credentials";
import { writeAuditLog } from "@/lib/security/audit";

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
