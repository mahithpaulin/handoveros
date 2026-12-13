"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { writeAuditLog } from "@/lib/security/audit";
import { clientInputSchema } from "@/lib/validations/client";

export type ClientFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
} | null;

const idSchema = z.string().uuid("Invalid client id.");

export async function createClientAction(
  _previous: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const { user, supabase } = await requireUser();

  const parsed = clientInputSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    company: formData.get("company"),
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form and try again.",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      ),
    };
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({
      developer_id: user.id,
      full_name: parsed.data.fullName,
      email: parsed.data.email,
      company: parsed.data.company ?? null,
      notes: parsed.data.notes ?? null,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "Could not create the client. Please try again." };
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "client.created",
    resourceType: "client",
    resourceId: data.id,
    metadata: { email: parsed.data.email },
  });

  revalidatePath("/dashboard/clients");
  revalidatePath("/dashboard");
  redirect(`/dashboard/clients/${data.id}`);
}

export async function updateClientAction(
  _previous: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const { user, supabase } = await requireUser();

  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid client." };

  const parsed = clientInputSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    company: formData.get("company"),
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form and try again.",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      ),
    };
  }

  const { data, error } = await supabase
    .from("clients")
    .update({
      full_name: parsed.data.fullName,
      email: parsed.data.email,
      company: parsed.data.company ?? null,
      notes: parsed.data.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id.data)
    .eq("developer_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { error: "Could not update the client." };
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "client.updated",
    resourceType: "client",
    resourceId: id.data,
  });

  revalidatePath("/dashboard/clients");
  revalidatePath(`/dashboard/clients/${id.data}`);
  redirect(`/dashboard/clients/${id.data}`);
}

export async function deleteClientAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) redirect("/dashboard/clients");

  const { error } = await supabase
    .from("clients")
    .delete()
    .eq("id", id.data)
    .eq("developer_id", user.id);

  if (error) {
    if (error.code === "23503") {
      redirect(`/dashboard/clients/${id.data}?error=client_has_handovers`);
    }
    redirect(`/dashboard/clients/${id.data}?error=delete_failed`);
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "client.deleted",
    resourceType: "client",
    resourceId: id.data,
  });

  revalidatePath("/dashboard/clients");
  revalidatePath("/dashboard");
  redirect("/dashboard/clients");
}
