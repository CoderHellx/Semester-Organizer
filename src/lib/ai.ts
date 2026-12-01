import { askGemini, getGeminiKey, getGeminiModel, listGeminiModels, setGeminiKey, setGeminiModel } from "./gemini";

/**
 * All "bring your own key" AI providers behind one small interface, so the screens
 * don't care which one the user picked. Each provider's code is loaded only when used.
 */

export type ProviderId = "gemini" | "claude" | "openai" | "openrouter";

export const PROVIDERS: Record<ProviderId, { name: string; keyUrl: string; note: string }> = {
  gemini: {
    name: "Gemini (Google)",
    keyUrl: "https://aistudio.google.com/apikey",
    note: "Has a free tier. On the free tier Google may use prompts to improve its products.",
  },
  claude: {
    name: "Claude (Anthropic)",
    keyUrl: "https://console.anthropic.com/settings/keys",
    note: "Paid per use (a class costs a few cents with the default model; Haiku models are much cheaper).",
  },
  openai: {
    name: "ChatGPT (OpenAI)",
    keyUrl: "https://platform.openai.com/api-keys",
    note: "Paid per use. A ChatGPT Plus subscription does not include API access.",
  },
  openrouter: {
    name: "OpenRouter",
    keyUrl: "https://openrouter.ai/keys",
    note: "One key for many models. Models ending in \":free\" cost nothing (with daily limits).",
  },
};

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
    /* storage blocked (private window): just not remembered */
  }
}

export function getKey(p: ProviderId): string | null {
  return p === "gemini" ? getGeminiKey() : read(`so.key.${p}`);
}
export function setKey(p: ProviderId, key: string | null) {
  if (p === "gemini") setGeminiKey(key);
  else write(`so.key.${p}`, key?.trim() || null);
}
export function getModel(p: ProviderId): string | null {
  return p === "gemini" ? getGeminiModel() : read(`so.model.${p}`);
}
export function setModel(p: ProviderId, model: string | null) {
  if (p === "gemini") setGeminiModel(model);
  else write(`so.model.${p}`, model);
}

/** The provider used for one-click "Build my plan", or null when no key is saved. */
export function activeProvider(): ProviderId | null {
  const chosen = read("so.provider") as ProviderId | null;
  if (chosen && chosen in PROVIDERS && getKey(chosen)) return chosen;
  return (Object.keys(PROVIDERS) as ProviderId[]).find((p) => getKey(p)) ?? null;
}
export const setActiveProvider = (p: ProviderId) => write("so.provider", p);

/** Check a key by listing its models (best first). Throws a readable error if the key is bad. */
export async function listModels(p: ProviderId, key: string): Promise<string[]> {
  if (p === "gemini") return listGeminiModels(key);
  if (p === "claude") return (await import("./claude")).listClaudeModels(key);
  return (await import("./openaiCompat")).listCompatModels(p, key);
}

/** Send a prompt to the active provider and return its raw text answer. */
export async function askAI(prompt: string, onStatus?: (msg: string) => void): Promise<string> {
  const p = activeProvider();
  if (!p) throw new Error("No AI key saved. Add one in Settings, or use copy-paste.");
  const key = getKey(p)!;
  if (p === "gemini") return askGemini(prompt, key, onStatus);

  let model = getModel(p);
  if (!model) {
    onStatus?.("Choosing a model…");
    model = (await listModels(p, key))[0] ?? null;
    if (!model) throw new Error(`No usable model found for this ${PROVIDERS[p].name} key.`);
    setModel(p, model);
  }
  if (p === "claude") return (await import("./claude")).askClaude(prompt, key, model);
  return (await import("./openaiCompat")).askCompat(p, prompt, key, model);
}
