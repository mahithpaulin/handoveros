import "server-only";

import { redirect } from "next/navigation";

import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type AuthenticatedDeveloper = {
  user: {
    id: string;
    email: string | null;
  };
  profile: Tables<"profiles"> | null;
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
};

export async function requireUser(): Promise<AuthenticatedDeveloper> {
  if (!hasSupabaseEnv()) {
    redirect("/setup");
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user: { id: user.id, email: user.email ?? null },
    profile,
    supabase,
  };
}

export async function getOptionalUser() {
  if (!hasSupabaseEnv()) return null;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
