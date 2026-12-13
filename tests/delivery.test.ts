import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { buildPdf } from "../lib/delivery/pdf";
import { buildZip } from "../lib/delivery/zip";

const decoder = new TextDecoder();

test("buildZip creates a readable stored archive", () => {
  const first = new TextEncoder().encode("hello");
  const second = new TextEncoder().encode("world");
  const zip = buildZip([
    { name: "report.json", data: first },
    { name: "documents/readme.txt", data: second },
  ]);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(14, true), 0x3610a686);
  assert.equal(view.getUint16(8, true), 0);

  const eocdOffset = zip.byteLength - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  const nameLength = view.getUint16(26, true);
  assert.equal(decoder.decode(zip.slice(30, 30 + nameLength)), "report.json");
});

test("buildZip rejects unsafe names", () => {
  assert.throws(() =>
    buildZip([{ name: "../secret", data: new Uint8Array([1]) }]),
  );
  assert.throws(() =>
    buildZip([{ name: "/absolute", data: new Uint8Array([1]) }]),
  );
});

test("buildPdf produces a valid header, objects and trailer", () => {
  const pdf = buildPdf("Handover report: example.com", [
    "Status: completed",
    "All checks passed.",
  ]);
  const text = decoder.decode(pdf);

  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.includes("/Type /Catalog"));
  assert.ok(text.includes("/Type /Page"));
  assert.ok(text.includes("xref"));
  assert.ok(text.includes("trailer"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.ok(text.includes("Handover report: example.com"));
});

test("buildPdf escapes parentheses in text", () => {
  const pdf = buildPdf("Report (draft)", ["Domain: example.com (manual)"]);
  const text = decoder.decode(pdf);
  assert.ok(text.includes("\\(draft\\)"));
  assert.ok(text.includes("\\(manual\\)"));
});

test("writes archive fixtures for external format validation", () => {
  const zipPath = join(tmpdir(), "handover-test.zip");
  const pdfPath = join(tmpdir(), "handover-test.pdf");

  writeFileSync(
    zipPath,
    Buffer.from(
      buildZip([
        { name: "report.json", data: new TextEncoder().encode('{"ok":true}') },
        { name: "README.txt", data: new TextEncoder().encode("handover") },
      ]),
    ),
  );
  writeFileSync(
    pdfPath,
    Buffer.from(
      buildPdf("Handover report: fixture", [
        "Status: completed",
        "This fixture is validated with qpdf.",
      ]),
    ),
  );

  assert.ok(zipPath.endsWith("handover-test.zip"));
  assert.ok(pdfPath.endsWith("handover-test.pdf"));
});
