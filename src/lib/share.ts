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

// ---------- moving all data as a text code (copy on one device, paste on the other) ----------

const CODE_PREFIX = "SEMORG1:";

/**
 * All data as one compact text code. Internal ids are long random strings (36 characters
 * each, and they don't compress), so they are renamed to short ones ("a", "b", … "1z")
 * first. That makes the code several times shorter.
 */
export async function backupToCode(backup: Backup): Promise<string> {
  const short = new Map<string, string>();
  const s = (id: string) => {
    if (!short.has(id)) short.set(id, short.size.toString(36));
    return short.get(id)!;
  };
  const slim: Backup = {
    ...backup,
    semesters: backup.semesters.map((x) => ({ ...x, id: s(x.id) })),
    courses: backup.courses.map((x) => ({ ...x, id: s(x.id), semesterId: s(x.semesterId) })),
    topics: backup.topics.map((x) => ({ ...x, id: s(x.id), courseId: s(x.courseId) })),
    actions: backup.actions.map((x) => ({ ...x, id: s(x.id), courseId: s(x.courseId), topicId: s(x.topicId) })),
    graded: backup.graded.map((x) => ({ ...x, id: s(x.id), courseId: s(x.courseId), covers: x.covers.map(s) })),
  };
  return CODE_PREFIX + (await pack(slim));
}

/** Read a pasted code back. Tolerates spaces/line breaks a chat app may add. */
export async function codeToBackup(code: string): Promise<Backup> {
  const clean = code.replace(/\s+/g, "");
  const start = clean.indexOf(CODE_PREFIX);
  if (start === -1) throw new Error("That's not a Semester Organizer data code. Copy the whole message, starting with SEMORG1:");
  let data: unknown;
  try {
    data = await unpack(clean.slice(start + CODE_PREFIX.length));
  } catch {
    throw new Error("The code is cut off or changed. Copy it again, the whole thing.");
  }
  if (!isBackup(data)) throw new Error("That code doesn't contain Semester Organizer data.");
  return data;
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
