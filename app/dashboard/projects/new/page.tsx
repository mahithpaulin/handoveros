import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { ProjectForm } from "@/components/dashboard/project-form";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  const { supabase } = await requireUser();

  const { data: clients } = await supabase
    .from("clients")
    .select("id, full_name, email")
    .order("full_name", { ascending: true });

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link href="/dashboard/projects">
          <ArrowLeft className="size-3.5" />
          Projects
        </Link>
      </Button>
      <PageHeader
        title="Register a website"
        description="Store the ownership map for this website. Nothing changes at a provider until a handover is started and approved."
      />
      <ProjectForm clients={clients ?? []} />
    </>
  );
}
