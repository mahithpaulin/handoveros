import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { ClientForm } from "@/components/dashboard/client-form";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit client" };

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireUser();
  const { id } = await params;

  const { data: client, error } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !client) notFound();

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link href={`/dashboard/clients/${client.id}`}>
          <ArrowLeft className="size-3.5" />
          {client.full_name}
        </Link>
      </Button>
      <PageHeader
        title="Edit client"
        description="Changing the email does not update an already-issued invitation. Issue a new invitation instead."
      />
      <Card className="max-w-3xl">
        <CardContent className="pt-6">
          <ClientForm client={client} />
        </CardContent>
      </Card>
    </>
  );
}
