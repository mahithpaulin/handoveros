import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { ClientForm } from "@/components/dashboard/client-form";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "New client" };

export default async function NewClientPage() {
  await requireUser();

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link href="/dashboard/clients">
          <ArrowLeft className="size-3.5" />
          Clients
        </Link>
      </Button>
      <PageHeader
        title="Add a client"
        description="We use this email to verify the client before they can view or approve a handover."
      />
      <Card className="max-w-3xl">
        <CardContent className="pt-6">
          <ClientForm />
        </CardContent>
      </Card>
    </>
  );
}
