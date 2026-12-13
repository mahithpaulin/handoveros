import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { buildZip, type ZipEntry } from "@/lib/delivery/zip";
import { buildHandoverReport } from "@/lib/reports/handover-report";
import { loadHandoverReportData } from "@/lib/reports/load-handover-report";
import {
  createAdminSupabaseClient,
  hasAdminEnv,
} from "@/lib/supabase/admin";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PACKAGE_BYTES = 40 * 1024 * 1024;
const MAX_DOCUMENTS = 50;

function safeFileName(value: string) {
  return value.replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 120) || "document";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Invalid handover id." }, { status: 400 });
  }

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

  const data = await loadHandoverReportData(id);
  if (!data) {
    return NextResponse.json({ error: "Handover not found." }, { status: 404 });
  }

  if (data.documents.length > MAX_DOCUMENTS) {
    return NextResponse.json(
      { error: `This handover has more than ${MAX_DOCUMENTS} documents.` },
      { status: 413 },
    );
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

  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [
    {
      name: "report.json",
      data: encoder.encode(
        JSON.stringify(
          { ...report, integrity: { algorithm: "sha256", digest } },
          null,
          2,
        ),
      ),
    },
  ];

  const admin = createAdminSupabaseClient();
  const included: string[] = [];
  const missing: string[] = [];
  let totalBytes = 0;

  for (const [index, document] of data.documents.entries()) {
    if (!document.storage_path) {
      missing.push(document.file_name);
      continue;
    }

    const { data: stored, error } = await admin.storage
      .from("handover-documents")
      .download(document.storage_path);

    if (error || !stored) {
      return NextResponse.json(
        { error: `Could not read document: ${document.file_name}` },
        { status: 502 },
      );
    }

    const bytes = new Uint8Array(await stored.arrayBuffer());
    totalBytes += bytes.byteLength;

    if (totalBytes > MAX_PACKAGE_BYTES) {
      return NextResponse.json(
        {
          error:
            "The delivery package is larger than 40 MB. Download documents individually.",
        },
        { status: 413 },
      );
    }

    const name = `documents/${String(index + 1).padStart(2, "0")}-${safeFileName(document.file_name)}`;
    entries.push({ name, data: bytes });
    included.push(`${name} (${bytes.byteLength} bytes)`);
  }

  const readme = [
    "HandoverOS delivery package",
    "",
    `Generated: ${report.generated_at}`,
    `Handover: ${report.handover.id}`,
    `Project: ${report.project.name} (${report.project.website_url})`,
    `Status: ${report.summary.status}`,
    `Report content SHA-256: ${digest}`,
    "",
    "Contents",
    "- report.json: full structured handover report",
    ...included.map((line) => `- ${line}`),
    ...(missing.length > 0
      ? ["", "Documents without stored files:", ...missing.map((name) => `- ${name}`)]
      : []),
    "",
    "Important limitations",
    ...report.caveats.map((caveat) => `- ${caveat}`),
    "",
    "This package is not proof of legal ownership. Verify the outcome with each",
    "provider and keep your own records.",
    "",
  ].join("\n");

  entries.push({
    name: "README.txt",
    data: encoder.encode(readme),
  });

  const zip = buildZip(entries);
  if (zip.byteLength > MAX_PACKAGE_BYTES) {
    return NextResponse.json(
      { error: "The delivery package is larger than 40 MB." },
      { status: 413 },
    );
  }

  return new Response(zip.buffer, {
    headers: {
      "content-type": "application/zip",
      "content-length": String(zip.byteLength),
      "cache-control": "no-store",
      "content-disposition": `attachment; filename="handover-package-${id.slice(0, 8)}.zip"`,
    },
  });
}
