"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { writeAuditLog } from "@/lib/security/audit";
import {
  projectInputSchema,
  projectStatusSchema,
} from "@/lib/validations/project";

export type ProjectFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
} | null;

const idSchema = z.string().uuid("Invalid project id.");

async function clientBelongsToDeveloper(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  clientId: string | undefined,
  developerId: string,
) {
  if (!clientId) return true;
  const { data } = await supabase
    .from("clients")
    .select("id")
    .eq("id", clientId)
    .eq("developer_id", developerId)
    .maybeSingle();
  return Boolean(data);
}

function parseProject(formData: FormData) {
  return projectInputSchema.safeParse({
    name: formData.get("name"),
    websiteUrl: formData.get("websiteUrl"),
    description: formData.get("description"),
    clientId: formData.get("clientId"),
    hostingProvider: formData.get("hostingProvider"),
    repositoryProvider: formData.get("repositoryProvider"),
    databaseProvider: formData.get("databaseProvider"),
    domainProvider: formData.get("domainProvider"),
    domainName: formData.get("domainName"),
    repoFullName: formData.get("repoFullName"),
    vercelProjectId: formData.get("vercelProjectId"),
    supabaseProjectRef: formData.get("supabaseProjectRef"),
  });
}

function fieldErrorsOf(error: z.ZodError) {
  return Object.fromEntries(
    error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
}

export async function createProjectAction(
  _previous: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  const { user, supabase } = await requireUser();
  const parsed = parseProject(formData);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form and try again.",
      fieldErrors: fieldErrorsOf(parsed.error),
    };
  }

  if (
    !(await clientBelongsToDeveloper(
      supabase,
      parsed.data.clientId,
      user.id,
    ))
  ) {
    return { error: "The selected client was not found." };
  }

  const { data, error } = await supabase
    .from("projects")
    .insert({
      developer_id: user.id,
      client_id: parsed.data.clientId ?? null,
      name: parsed.data.name,
      website_url: parsed.data.websiteUrl,
      description: parsed.data.description ?? null,
      hosting_provider: parsed.data.hostingProvider,
      repository_provider: parsed.data.repositoryProvider,
      database_provider: parsed.data.databaseProvider,
      domain_provider: parsed.data.domainProvider,
      domain_name: parsed.data.domainName ?? null,
      repo_full_name: parsed.data.repoFullName ?? null,
      vercel_project_id: parsed.data.vercelProjectId ?? null,
      supabase_project_ref: parsed.data.supabaseProjectRef ?? null,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "Could not register the project. Please try again." };
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "project.created",
    resourceType: "project",
    resourceId: data.id,
    metadata: { name: parsed.data.name },
  });

  revalidatePath("/dashboard/projects");
  revalidatePath("/dashboard");
  redirect(`/dashboard/projects/${data.id}`);
}

export async function updateProjectAction(
  _previous: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  const { user, supabase } = await requireUser();

  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid project." };

  const parsed = parseProject(formData);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form and try again.",
      fieldErrors: fieldErrorsOf(parsed.error),
    };
  }

  if (
    !(await clientBelongsToDeveloper(
      supabase,
      parsed.data.clientId,
      user.id,
    ))
  ) {
    return { error: "The selected client was not found." };
  }

  const { data, error } = await supabase
    .from("projects")
    .update({
      client_id: parsed.data.clientId ?? null,
      name: parsed.data.name,
      website_url: parsed.data.websiteUrl,
      description: parsed.data.description ?? null,
      hosting_provider: parsed.data.hostingProvider,
      repository_provider: parsed.data.repositoryProvider,
      database_provider: parsed.data.databaseProvider,
      domain_provider: parsed.data.domainProvider,
      domain_name: parsed.data.domainName ?? null,
      repo_full_name: parsed.data.repoFullName ?? null,
      vercel_project_id: parsed.data.vercelProjectId ?? null,
      supabase_project_ref: parsed.data.supabaseProjectRef ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id.data)
    .eq("developer_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { error: "Could not update the project." };
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "project.updated",
    resourceType: "project",
    resourceId: id.data,
  });

  revalidatePath("/dashboard/projects");
  revalidatePath(`/dashboard/projects/${id.data}`);
  redirect(`/dashboard/projects/${id.data}`);
}

export async function setProjectStatusAction(formData: FormData) {
  const { user, supabase } = await requireUser();

  const id = idSchema.safeParse(formData.get("id"));
  const status = projectStatusSchema.safeParse(formData.get("status"));
  if (!id.success || !status.success) redirect("/dashboard/projects");

  const { error } = await supabase
    .from("projects")
    .update({ status: status.data, updated_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("developer_id", user.id);

  if (!error) {
    await writeAuditLog({
      actorId: user.id,
      actorType: "developer",
      action: "project.status_changed",
      resourceType: "project",
      resourceId: id.data,
      metadata: { status: status.data },
    });
  }

  revalidatePath("/dashboard/projects");
  revalidatePath(`/dashboard/projects/${id.data}`);
  redirect(`/dashboard/projects/${id.data}`);
}
