import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function loadHandoverReportData(sessionId: string) {
  const supabase = await createServerSupabaseClient();

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();

  if (!session) return null;

  const [
    { data: project },
    { data: client },
    { data: tasks },
    { data: accounts },
    { data: documents },
    { data: events },
  ] = await Promise.all([
    supabase.from("projects").select("*").eq("id", session.project_id).maybeSingle(),
    supabase.from("clients").select("*").eq("id", session.client_id).maybeSingle(),
    supabase
      .from("transfer_tasks")
      .select("*")
      .eq("handover_session_id", session.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("handover_accounts")
      .select("*")
      .eq("handover_session_id", session.id)
      .order("provider", { ascending: true }),
    supabase
      .from("handover_documents")
      .select("*")
      .eq("handover_session_id", session.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("transfer_events")
      .select("*")
      .eq("handover_session_id", session.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (!project) return null;

  return {
    session,
    project,
    client: client ?? null,
    tasks: tasks ?? [],
    accounts: accounts ?? [],
    documents: documents ?? [],
    events: events ?? [],
  };
}
