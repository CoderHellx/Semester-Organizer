import { draftSchema, type Draft } from "./draft";
import type { CourseData } from "./priority";
import { courseToDraft, type Backup } from "./store";

/**
 * Sharing without a server:
 *  - a class plan can be shared as a small file or as a link (the plan is packed into the link itself)
 *  - all your data can be moved to another device with a "transfer" link
 * Packing = JSON → compress (deflate) → base64url, so it fits in a link.
 */

export interface ClassShare {
  app: "semester-organizer";
  kind: "class";
  version: 1;
  draft: Draft;
}

/** The class plan without anything personal (no ticks, scores or ids) and without the
 *  syllabus quotes ("source"), which are the bulkiest part and make links too long. */
export function classShare(data: CourseData): ClassShare {
  const d = courseToDraft(data);
  return {
    app: "semester-organizer",
    kind: "class",
    version: 1,
    draft: {
      ...d,
      topics: d.topics.map(({ _id, source, ...t }) => ({ ...t, source: "" })),
      graded: d.graded.map(({ _id, source, ...g }) => ({ ...g, source: "" })),
    },
  };
}

/** Accepts a class-share object (or a bare draft) and returns a validated draft, or null. */
export function readClassShare(data: unknown): Draft | null {
  const obj = data as Partial<ClassShare> | null;
  const raw = obj && obj.app === "semester-organizer" && obj.kind === "class" ? obj.draft : data;
  const r = draftSchema.safeParse(raw);
  return r.success ? r.data : null;
}

export function isBackup(data: unknown): data is Backup {
  const b = data as Partial<Backup> | null;
  return !!b && b.app === "semester-organizer" && b.version === 1 && Array.isArray(b.courses);
}

// ---------- packing into a link ----------

async function streamBytes(input: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([input]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export async function pack(value: unknown): Promise<string> {
  const bytes = await streamBytes(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("deflate-raw"));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function unpack(text: string): Promise<unknown> {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const json = await streamBytes(bytes, new DecompressionStream("deflate-raw"));
  return JSON.parse(new TextDecoder().decode(json));
}

/** Full link that opens the app on a given route, e.g. appLink("import/xyz"). */
export const appLink = (route: string) => `${location.origin}${import.meta.env.BASE_URL}#/${route}`;

/** Phone share sheet when there is one, otherwise copy to the clipboard. Returns what happened. */
export async function shareOrCopy(title: string, url: string): Promise<"shared" | "copied"> {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch {
      /* closed the sheet: fall back to copying */
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}

export function saveFile(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const fileSafe = (s: string) => s.replace(/[^\w.-]+/g, "-").replace(/^-|-$/g, "") || "class";
