/**
 * Turn an uploaded syllabus file into plain text, entirely in the browser.
 * Nothing is uploaded anywhere.
 */

const BLOCK_TAGS = new Set([
  "P", "DIV", "TR", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BR", "TABLE", "UL", "OL", "HR", "SECTION",
]);

/** Page chrome that is never part of the syllabus (site menus, footers…). */
const CHROME = "script, style, noscript, head, nav, header, footer, aside, form, button, [role=navigation], [role=banner], [role=contentinfo], [aria-hidden=true]";

/**
 * Plain text from an HTML string (a saved syllabus web page).
 * Each table row becomes ONE line with cells separated by " | ", so things like
 * "L2 | Scheme Basics | Problem set 1 due" stay together and the AI can tell
 * which deadline belongs to which lecture/week.
 */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(CHROME).forEach((el) => el.remove());

  const walk = (node: Node, out: string[]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out.push(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.tagName === "TR" && !el.querySelector("table")) {
      const cells = [...el.children]
        .filter((c) => c.tagName === "TD" || c.tagName === "TH")
        .map((c) => {
          const buf: string[] = [];
          c.childNodes.forEach((n) => walk(n, buf));
          return buf.join("").split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
        });
      if (cells.some((lines) => lines.length > 3)) {
        // A cell holding a whole list (e.g. a weekly topic list used for page layout):
        // keep one line per entry, since line order can mean week order.
        out.push("\n", cells.map((lines) => lines.join("\n")).join("\n"), "\n");
      } else {
        // A normal data row → one line: "L3 | Procedures | Problem set 1 due"
        out.push("\n", cells.map((lines) => lines.join("; ")).join(" | "), "\n");
      }
      return;
    }
    const block = BLOCK_TAGS.has(el.tagName);
    if (block) out.push("\n");
    el.childNodes.forEach((n) => walk(n, out));
    if (block) out.push("\n");
  };
  // If the page marks its main content, use only that (drops sidebars), unless it's suspiciously short.
  const main = doc.querySelector("main, [role=main]");
  const root = main && (main.textContent ?? "").trim().length > 300 ? main : doc.body;
  const parts: string[] = [];
  walk(root, parts);
  return tidy(parts.join(""));
}

/** A piece of text pdf.js found on a page, with its position. */
export interface PdfTextItem {
  str: string;
  x: number; // left edge
  y: number; // baseline
  width: number;
  height: number; // ≈ font size
  hasEOL: boolean;
}

/**
 * Join pdf.js text pieces into lines. pdf.js often splits a single word into
 * several pieces ("Octo" + "ber", "1" + "7"), so we only add a space when there is
 * a real visual gap between pieces, and start a new line when the baseline moves.
 */
export function joinPdfItems(items: PdfTextItem[]): string {
  const lines: string[] = [];
  let line = "";
  let prev: PdfTextItem | null = null;
  for (const it of items) {
    if (prev) {
      const size = Math.max(prev.height, it.height, 1);
      const newLine = prev.hasEOL || Math.abs(it.y - prev.y) > size * 0.5;
      if (newLine) {
        lines.push(line);
        line = "";
      } else {
        const gap = it.x - (prev.x + prev.width);
        const spaced = /\s$/.test(line) || /^\s/.test(it.str);
        if (!spaced && gap > size * 0.15) line += " ";
      }
    }
    line += it.str;
    prev = it;
  }
  if (line) lines.push(line);
  return lines.join("\n");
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

/** Progress messages for slow work (scanned pages), shown on screen. */
export type OnProgress = (msg: string) => void;

const MAX_OCR_PAGES = 25;

async function pdfToText(file: File, onProgress?: OnProgress): Promise<string> {
  // Loaded lazily so the big PDF library only downloads when someone uploads a PDF.
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const items: PdfTextItem[] = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const [a, b, , , x, y] = item.transform as number[];
      items.push({
        str: item.str,
        x,
        y,
        width: item.width,
        height: item.height || Math.hypot(a, b), // font size from the text matrix if height is missing
        hasEOL: item.hasEOL,
      });
    }
    pages.push(joinPdfItems(items));
  }
  const text = tidy(pages.join("\n"));
  if (text.length >= 50) return text;

  // Almost no text: it's a scanned PDF (pictures of pages). Draw each page and read it with OCR.
  const count = Math.min(pdf.numPages, MAX_OCR_PAGES);
  const canvases: HTMLCanvasElement[] = [];
  for (let i = 1; i <= count; i++) {
    onProgress?.(`Scanned PDF: preparing page ${i} of ${count}…`);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 }); // bigger = more accurate OCR
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
    canvases.push(canvas);
  }
  return ocrImages(canvases, onProgress);
}

/**
 * OCR ("optical character recognition"): read text from pictures, fully in the browser.
 * The first time, the reader (a few MB) downloads from a public CDN; the picture never leaves your device.
 */
async function ocrImages(images: (HTMLCanvasElement | Blob)[], onProgress?: OnProgress): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  let page = 1;
  onProgress?.("Downloading the text reader (one time, a few MB)…");
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (m.status === "recognizing text") {
        onProgress?.(`Reading ${images.length > 1 ? `page ${page} of ${images.length}` : "the picture"}… ${Math.round(m.progress * 100)}%`);
      }
    },
  });
  try {
    const texts: string[] = [];
    for (const img of images) {
      const { data } = await worker.recognize(img);
      texts.push(data.text);
      page++;
    }
    const text = tidy(texts.join("\n"));
    if (text.length < 50) throw new Error("Couldn't read any text from this file. Try a sharper photo, or paste the text instead.");
    return text;
  } finally {
    await worker.terminate();
  }
}

/** Text of a PowerPoint (.pptx) file: it's a zip of XML files, one per slide, text in <a:t>, paragraphs in <a:p>. */
export function pptxXmlToText(slides: { num: number; xml: string }[]): string {
  return tidy(
    [...slides]
      .sort((a, b) => a.num - b.num)
      .map(({ num, xml }) => {
        const paras = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((p) =>
          [...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => decodeXml(t[1])).join(""),
        );
        return `--- Slide ${num} ---\n${paras.filter((p) => p.trim()).join("\n")}`;
      })
      .join("\n"),
  );
}

async function pptxToText(file: File): Promise<string> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name) });
  const slides = Object.entries(files).map(([name, data]) => ({ num: Number(name.match(/(\d+)\.xml$/)![1]), xml: strFromU8(data) }));
  if (!slides.length) throw new Error("No slides found in this PowerPoint file.");
  return pptxXmlToText(slides);
}

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Turn any supported file into plain text: PDF (also scanned), photo, PowerPoint, web page or text. */
export async function fileToText(file: File, onProgress?: OnProgress): Promise<string> {
  const name = file.name.toLowerCase();
  // Check the first bytes too: some sites serve PDFs with a wrong name/extension.
  const magic = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (magic === "%PDF-" || name.endsWith(".pdf") || file.type === "application/pdf") return pdfToText(file, onProgress);
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif)$/.test(name)) return ocrImages([file], onProgress);
  if (name.endsWith(".pptx")) return pptxToText(file);
  if (name.endsWith(".ppt") || name.endsWith(".key")) {
    throw new Error("Old .ppt and Keynote files can't be read. Save or export the slides as PDF or .pptx first.");
  }
  const raw = await file.text();
  if (/\.html?$/.test(name) || file.type === "text/html" || /<html|<body|<table/i.test(raw.slice(0, 2000))) {
    return htmlToText(raw);
  }
  return tidy(raw);
}

/** File types the file pickers accept. */
export const ACCEPTED_FILES = ".pdf,.htm,.html,.txt,.md,.png,.jpg,.jpeg,.webp,.pptx";
