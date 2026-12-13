import "server-only";

import { redirect } from "next/navigation";

import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";

export async function requireClient() {
  if (!hasSupabaseEnv()) {
    redirect("/setup");
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/portal/login");
  }

  return {
    user: { id: user.id, email: user.email ?? null },
    supabase,
  };
}
