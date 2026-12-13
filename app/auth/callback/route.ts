import { NextResponse } from "next/server";

import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";

function safeNext(value: string | null) {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value;
  return "/dashboard";
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  const error = searchParams.get("error");

  if (error || !code) {
    return NextResponse.redirect(`${origin}/login?error=confirm_failed`);
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.redirect(`${origin}/setup`);
  }

  const supabase = await createServerSupabaseClient();
  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(`${origin}/login?error=confirm_failed`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
