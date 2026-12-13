import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { ProjectForm } from "@/components/dashboard/project-form";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireUser();
  const { id } = await params;

  const { data: project, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !project) notFound();

  const { data: clients } = await supabase
    .from("clients")
    .select("id, full_name, email")
    .order("full_name", { ascending: true });

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link href={`/dashboard/projects/${project.id}`}>
          <ArrowLeft className="size-3.5" />
          {project.name}
        </Link>
      </Button>
      <PageHeader
        title="Edit project"
        description="Update the ownership map. Existing handover evidence is never rewritten."
      />
      <ProjectForm project={project} clients={clients ?? []} />
    </>
  );
}
