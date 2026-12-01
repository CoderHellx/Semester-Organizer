/**
 * "Bring your own key" for ChatGPT (OpenAI) and OpenRouter. Both speak the same
 * "chat completions" format, so one small client serves both.
 * OpenRouter gives access to many models, including some free ones (names ending in ":free").
 */

export type CompatProvider = "openai" | "openrouter";

const BASE: Record<CompatProvider, string> = {
  openai: "https://api.openai.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
};
const NAME: Record<CompatProvider, string> = { openai: "OpenAI", openrouter: "OpenRouter" };

async function call(p: CompatProvider, path: string, key: string, init?: RequestInit) {
  const res = await fetch(`${BASE[p]}/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...init?.headers },
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json())?.error?.message ?? "";
    } catch {
      /* not JSON */
    }
    if (res.status === 401) throw new Error(`${NAME[p]} says this API key isn't valid. Check it in Settings.`);
    if (res.status === 402) throw new Error(`Your ${NAME[p]} account has no credit left. Add some, pick a free model, or use copy-paste below.`);
    if (res.status === 429) throw new Error(`${NAME[p]}'s limit was hit. Wait a minute and try again, or use copy-paste below.`);
    throw new Error(`${NAME[p]} error ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  return res.json();
}

/** Text models for this key, a sensible default first. */
export async function listCompatModels(p: CompatProvider, key: string): Promise<string[]> {
  const data = (await call(p, "models", key)) as { data?: { id: string }[] };
  const ids = (data.data ?? []).map((m) => m.id);
  if (p === "openrouter") {
    // Free models first (no credit needed), then the rest alphabetically.
    return ids.sort((a, b) => Number(b.endsWith(":free")) - Number(a.endsWith(":free")) || a.localeCompare(b));
  }
  // OpenAI lists every kind of model; keep chat models, newest-looking "mini" ones first (cheap and good enough).
  const chat = ids.filter((id) => /^(gpt-|o\d)/.test(id) && !/(audio|realtime|transcribe|tts|image|search|instruct|embedding|codex)/.test(id));
  const version = (id: string) => Number(id.match(/^gpt-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const dated = (id: string) => /\d{4}-\d{2}-\d{2}$/.test(id);
  return chat.sort((a, b) => Number(dated(a)) - Number(dated(b)) || Number(b.includes("mini")) - Number(a.includes("mini")) || version(b) - version(a) || a.localeCompare(b));
}

export async function askCompat(p: CompatProvider, prompt: string, key: string, model: string): Promise<string> {
  const data = await call(p, "chat/completions", key, {
    method: "POST",
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" }, // ask for pure JSON (ignored by models that can't)
    }),
  });
  const text: string = data?.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw new Error(`${NAME[p]} returned an empty answer. Try again or pick another model.`);
  return text;
}
