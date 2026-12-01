/**
 * "Bring your own key" provider: the user's own Google Gemini API key.
 * The key is stored only in this browser and sent only to Google, in a header (never in the URL).
 * Free keys: https://aistudio.google.com/apikey
 */

const API = "https://generativelanguage.googleapis.com/v1beta";
const KEY = "so.geminiKey";
const MODEL = "so.geminiModel";

function read(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}
function write(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    /* storage blocked (private window); the key just won't be remembered */
  }
}

export const getGeminiKey = () => read(KEY);
export const setGeminiKey = (key: string | null) => write(KEY, key?.trim() || null);
export const getGeminiModel = () => read(MODEL);
export const setGeminiModel = (model: string | null) => write(MODEL, model);

async function call(path: string, key: string, init?: RequestInit) {
  const res = await fetch(`${API}/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "x-goog-api-key": key, ...init?.headers },
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json())?.error?.message ?? "";
    } catch {
      /* not JSON */
    }
    if (res.status === 400 && /api key/i.test(detail)) throw new GeminiError(res.status, "Google says this API key isn't valid. Check it in Settings.");
    if (res.status === 403) throw new GeminiError(res.status, "This key isn't allowed to use the Gemini API. Make one at aistudio.google.com/apikey.");
    if (res.status === 429) throw new GeminiError(res.status, "Gemini's free limit was hit. Wait a minute and try again, or use the copy-paste option below.");
    if (res.status === 503 || res.status === 500)
      throw new GeminiError(res.status, "Gemini is overloaded right now (Google's side, not yours). Try again in a few minutes, or use the copy-paste option below.");
    throw new GeminiError(res.status, `Gemini error ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  return res.json();
}

export class GeminiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Errors where waiting or switching to another model can help. */
const isTemporary = (e: unknown) => e instanceof GeminiError && [429, 500, 503, 504].includes(e.status);
const isMissingModel = (e: unknown) => e instanceof GeminiError && e.status === 404;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface ModelInfo {
  name: string; // "models/gemini-x.y-flash"
  displayName?: string;
  supportedGenerationMethods?: string[];
}

/** Text models this key can use, best first (newest stable "flash" models: fast and on the free tier). */
export async function listGeminiModels(key: string): Promise<string[]> {
  const data = (await call("models?pageSize=200", key)) as { models?: ModelInfo[] };
  const usable = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => n.startsWith("gemini") && !/(image|tts|audio|live|embedding|vision|robotics|computer-use)/.test(n));

  const version = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const rank = (n: string) =>
    (n.includes("flash") ? 0 : 2) + (n.includes("lite") ? 1 : 0) + (/(preview|exp)/.test(n) ? 3 : 0);
  return usable.sort((a, b) => rank(a) - rank(b) || version(b) - version(a) || a.localeCompare(b));
}

/** Send the prompt to Gemini and return its raw text reply (parsed later by parseDraft). */
/**
 * Send the prompt to Gemini and return its raw text reply (parsed later by parseDraft).
 *
 * Free Gemini models are often busy (503) or rate-limited (429). So:
 *  - each model gets 2 tries, with a short wait in between
 *  - if it's still busy, we fall back to the next model the key can use (up to 3 models)
 *  - a model that worked becomes the remembered one for next time
 * `onStatus` lets the screen show what's happening ("busy, trying again…").
 */
export async function askGemini(prompt: string, key: string, onStatus?: (msg: string) => void): Promise<string> {
  const saved = getGeminiModel();
  let all: string[] = [];
  try {
    all = await listGeminiModels(key);
  } catch (e) {
    if (!saved) throw e; // can't even list models: the key or network is the problem
  }
  const candidates = [...new Set([...(saved && (!all.length || all.includes(saved)) ? [saved] : []), ...all])].slice(0, 3);
  if (!candidates.length) throw new Error("No usable Gemini model found for this key.");

  let lastError: unknown;
  for (const [i, model] of candidates.entries()) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        if (i > 0 || attempt > 1) onStatus?.(`Gemini is busy, trying ${model}${attempt > 1 ? " again" : ""}…`);
        const text = await askModel(prompt, key, model);
        if (model !== saved) setGeminiModel(model);
        return text;
      } catch (e) {
        lastError = e;
        if (isMissingModel(e)) break; // model retired: go straight to the next one
        if (!isTemporary(e)) throw e; // bad key, blocked prompt, etc.: retrying won't help
        if (attempt === 1) await wait(3000);
      }
    }
  }
  throw lastError;
}

async function askModel(prompt: string, key: string, model: string): Promise<string> {
  const data = await call(`models/${model}:generateContent`, key, {
    method: "POST",
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
    }),
  });
  const text = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("");
  if (!text) throw new Error(`Gemini returned an empty answer${data?.promptFeedback?.blockReason ? ` (${data.promptFeedback.blockReason})` : ""}.`);
  return text;
}
