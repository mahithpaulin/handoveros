import { NextResponse } from "next/server";

import { createAdminSupabaseClient, hasAdminEnv } from "@/lib/supabase/admin";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  if (!hasSupabaseEnv() || !hasAdminEnv()) {
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { data: document } = await supabase
    .from("handover_documents")
    .select("id, storage_path, file_name")
    .eq("id", id)
    .maybeSingle();

  if (!document || !document.storage_path) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const admin = createAdminSupabaseClient();
  const { data: signed } = await admin.storage
    .from("handover-documents")
    .createSignedUrl(document.storage_path, 60, {
      download: document.file_name,
    });

  if (!signed?.signedUrl) {
    return NextResponse.json(
      { error: "Could not create a download link." },
      { status: 500 },
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}
