const encoder = new TextEncoder();

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const LEFT_MARGIN = 50;
const TOP_Y = 760;
const BOTTOM_Y = 60;

function ascii(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeText(value: string) {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapLine(text: string, maxChars: number) {
  const source = ascii(text);
  if (!source) return [""];

  const words = source.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let index = 0; index < word.length; index += maxChars) {
        lines.push(word.slice(index, index + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function pageContent(title: string[] | null, body: string[]) {
  const commands = ["BT"];
  let leading = 15;

  if (title && title.length > 0) {
    commands.push("/F2 18 Tf", `${LEFT_MARGIN} ${TOP_Y} Td`);
    title.forEach((line, index) => {
      if (index > 0) commands.push("0 -22 Td");
      commands.push(`(${escapeText(line)}) Tj`);
    });
    commands.push("0 -30 Td");
  } else {
    commands.push(`${LEFT_MARGIN} ${TOP_Y} Td`);
  }

  commands.push("/F1 11 Tf", `${leading} TL`);
  for (const line of body) {
    commands.push(`(${escapeText(line)}) Tj`, "T*");
  }
  commands.push("ET");
  return commands.join("\n");
}

function chunkBody(lines: string[]) {
  const pages: string[][] = [];
  let current: string[] = [];
  let capacity = 41;

  for (const line of lines) {
    current.push(line);
    if (current.length >= capacity) {
      pages.push(current);
      current = [];
      capacity = 45;
    }
  }

  if (current.length > 0) pages.push(current);
  return pages.length > 0 ? pages : [[]];
}

function buildObjects(title: string, lines: string[]) {
  const wrappedTitle = wrapLine(title, 46);
  const wrappedLines = lines.flatMap((line) => wrapLine(line, 92));
  const pageBodies = chunkBody(wrappedLines);
  const objects: Uint8Array[] = [];

  const pageIds = pageBodies.map((_, index) => 5 + index * 2);
  const kids = pageIds.map((id) => `${id} 0 R`).join(" ");

  objects.push(encoder.encode("<< /Type /Catalog /Pages 2 0 R >>"));
  objects.push(
    encoder.encode(`<< /Type /Pages /Kids [${kids}] /Count ${pageBodies.length} >>`),
  );
  objects.push(
    encoder.encode(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ),
  );
  objects.push(
    encoder.encode(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ),
  );

  pageBodies.forEach((body, index) => {
    const contentId = pageIds[index] + 1;
    const content = encoder.encode(
      pageContent(index === 0 ? wrappedTitle : null, body),
    );

    objects.push(
      encoder.encode(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
      ),
    );
    objects.push(
      encoder.encode(
        `<< /Length ${content.length} >>\nstream\n${new TextDecoder("latin1").decode(content)}\nendstream`,
      ),
    );
  });

  return objects;
}

function padOffset(value: number) {
  return value.toString().padStart(10, "0");
}

export function buildPdf(title: string, lines: string[]) {
  const objects = buildObjects(title, lines);
  const parts: Uint8Array[] = [
    encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"),
  ];
  const offsets: number[] = [];
  let offset = parts[0].length;

  objects.forEach((object, index) => {
    offsets.push(offset);
    const prefix = encoder.encode(`${index + 1} 0 obj\n`);
    const suffix = encoder.encode("\nendobj\n");
    parts.push(prefix, object, suffix);
    offset += prefix.length + object.length + suffix.length;
  });

  const xrefOffset = offset;
  const xrefLines = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.map((value) => `${padOffset(value)} 00000 n `),
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
    "",
  ];
  parts.push(encoder.encode(xrefLines.join("\n")));

  const total = parts.reduce((size, part) => size + part.length, 0);
  const output = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}
