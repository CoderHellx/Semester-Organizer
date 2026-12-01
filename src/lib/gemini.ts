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
    if (res.status === 400 && /api key/i.test(detail)) throw new Error("Google says this API key isn't valid. Check it in Settings.");
    if (res.status === 403) throw new Error("This key isn't allowed to use the Gemini API. Make one at aistudio.google.com/apikey.");
    if (res.status === 429) throw new Error("Gemini's free limit was hit. Wait a minute and try again, or use the copy-paste option below.");
    throw new Error(`Gemini error ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  return res.json();
}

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
export async function askGemini(prompt: string, key: string): Promise<string> {
  try {
    return await askModel(prompt, key);
  } catch (e) {
    // Google retires models often. If the remembered one is gone, pick a fresh one once.
    if (getGeminiModel() && /error 404/.test((e as Error).message)) {
      setGeminiModel(null);
      return askModel(prompt, key);
    }
    throw e;
  }
}

async function askModel(prompt: string, key: string): Promise<string> {
  let model = getGeminiModel();
  if (!model) {
    model = (await listGeminiModels(key))[0];
    if (!model) throw new Error("No usable Gemini model found for this key.");
    setGeminiModel(model);
  }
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
