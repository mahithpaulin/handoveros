import { redirect } from "next/navigation";

import { AuthLayout } from "@/components/auth/auth-layout";
import { PortalLoginForm } from "@/components/portal/portal-login-form";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PortalLoginPage() {
  if (hasSupabaseEnv()) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/portal");
  }

  return (
    <AuthLayout
      title="Client portal"
      description="Sign in to track your website handover and confirm ownership."
    >
      <PortalLoginForm />
    </AuthLayout>
  );
}
