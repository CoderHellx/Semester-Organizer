/**
 * Turn an uploaded syllabus file into plain text, entirely in the browser.
 * Nothing is uploaded anywhere.
 */

const BLOCK_TAGS = new Set([
  "P", "DIV", "TR", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BR", "TABLE", "UL", "OL", "HR", "SECTION",
]);

/** Plain text from an HTML string (e.g. a saved Bilkent STARS syllabus page). */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, noscript, head").forEach((el) => el.remove());

  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const block = BLOCK_TAGS.has(el.tagName);
    if (block) parts.push("\n");
    el.childNodes.forEach(walk);
    if (el.tagName === "TD" || el.tagName === "TH") parts.push(" | ");
    if (block) parts.push("\n");
  };
  walk(doc.body);
  return tidy(parts.join(""));
}

/** Collapse whitespace and drop lines that are just table separators. */
export function tidy(text: string): string {
  return text
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").replace(/(\s*\|\s*)+$/g, "").replace(/^(\s*\|\s*)+/g, "").trim())
    .filter((l) => l.length > 0 && !/^[|\s]+$/.test(l))
    .join("\n");
}

async function pdfToText(file: File): Promise<string> {
  // Loaded lazily so the big PDF library only downloads when someone uploads a PDF.
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let line = "";
    const lines: string[] = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = "";
      } else {
        line += " ";
      }
    }
    if (line) lines.push(line);
    pages.push(lines.join("\n"));
  }
  const text = tidy(pages.join("\n"));
  if (text.length < 50) {
    throw new Error(
      "This PDF has almost no text. It may be a scanned image. Try copying the text from it, or paste it from the course website.",
    );
  }
  return text;
}

export async function fileToText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdfToText(file);
  const raw = await file.text();
  if (/\.html?$/.test(name) || file.type === "text/html" || /<html|<body|<table/i.test(raw.slice(0, 2000))) {
    return htmlToText(raw);
  }
  return tidy(raw);
}
