"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { writeAuditLog } from "@/lib/security/audit";

export type ProfileFormState = {
  error?: string;
  success?: string;
} | null;

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  companyName: z
    .preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.string().trim().max(120).optional(),
    )
    .optional(),
});

export async function updateProfileAction(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const { user, supabase } = await requireUser();

  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    companyName: formData.get("companyName"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid details." };
  }

  const { error } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      email: user.email,
      full_name: parsed.data.fullName,
      company_name: parsed.data.companyName ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    return { error: "Could not save your profile." };
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "profile.updated",
    resourceType: "profile",
    resourceId: user.id,
  });

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/settings");
  return { success: "Profile saved." };
}
