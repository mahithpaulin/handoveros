import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { buildPdf } from "@/lib/delivery/pdf";
import {
  buildHandoverReport,
  reportToLines,
} from "@/lib/reports/handover-report";
import { loadHandoverReportData } from "@/lib/reports/load-handover-report";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Invalid handover id." }, { status: 400 });
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const data = await loadHandoverReportData(id);
  if (!data) {
    return NextResponse.json({ error: "Handover not found." }, { status: 404 });
  }

  const report = buildHandoverReport({
    generatedAt: new Date().toISOString(),
    session: data.session,
    project: data.project,
    client: data.client,
    tasks: data.tasks,
    accounts: data.accounts,
    documents: data.documents,
    events: data.events,
  });

  const digest = createHash("sha256")
    .update(JSON.stringify(report))
    .digest("hex");
  const format = new URL(request.url).searchParams.get("format") ?? "pdf";
  const safeName = `handover-report-${id.slice(0, 8)}`;

  if (format === "json") {
    return NextResponse.json(
      { ...report, integrity: { algorithm: "sha256", digest } },
      {
        headers: {
          "cache-control": "no-store",
          "content-disposition": `attachment; filename="${safeName}.json"`,
        },
      },
    );
  }

  const pdf = buildPdf(
    `Handover report: ${data.project.name}`,
    [...reportToLines(report), "", `SHA-256: ${digest}`],
  );

  return new Response(pdf.buffer, {
    headers: {
      "content-type": "application/pdf",
      "content-length": String(pdf.byteLength),
      "cache-control": "no-store",
      "content-disposition": `attachment; filename="${safeName}.pdf"`,
    },
  });
}
