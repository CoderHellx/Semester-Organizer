import Anthropic from "@anthropic-ai/sdk";

/**
 * "Bring your own key" provider: the user's own Anthropic (Claude) API key.
 * Uses the official SDK straight from the browser. That's normally discouraged because a
 * key in a web page can leak, but here it's the user's own key, typed by them and kept
 * only in their browser, the same way the Gemini key works.
 * Keys: https://console.anthropic.com/settings/keys
 */

export const CLAUDE_DEFAULT_MODEL = "claude-opus-5-5";

const client = (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });

/** Turn SDK errors into messages a student understands. */
function friendly(e: unknown): Error {
  if (e instanceof Anthropic.AuthenticationError) return new Error("Anthropic says this API key isn't valid. Check it in Settings.");
  if (e instanceof Anthropic.PermissionDeniedError) return new Error("This key isn't allowed to use that Claude model. Pick another model in Settings.");
  if (e instanceof Anthropic.NotFoundError) return new Error("That Claude model isn't available for this key. Pick another model in Settings.");
  if (e instanceof Anthropic.RateLimitError) return new Error("Claude's rate limit was hit, or the account has no credit left. Wait a minute, or use copy-paste below.");
  if (e instanceof Anthropic.APIError) return new Error(`Claude error ${e.status ?? ""}: ${e.message}`);
  if (e instanceof Anthropic.APIConnectionError) return new Error("Couldn't reach Claude. Check your internet connection.");
  return e as Error;
}

/** Models this key can use; the default (Opus) first. */
export async function listClaudeModels(apiKey: string): Promise<string[]> {
  try {
    const ids: string[] = [];
    for await (const m of client(apiKey).models.list()) ids.push(m.id);
    return ids.sort((a, b) => Number(b === CLAUDE_DEFAULT_MODEL) - Number(a === CLAUDE_DEFAULT_MODEL));
  } catch (e) {
    throw friendly(e);
  }
}

/** Send the prompt to Claude and return its text reply (parsed later by parseDraft). */
export async function askClaude(prompt: string, apiKey: string, model: string): Promise<string> {
  try {
    // Streaming keeps long answers (a full class plan) from hitting request timeouts.
    // `fallbacks: "default"`: if a safety check wrongly declines the syllabus, the API
    // retries on a fallback model by itself instead of failing.
    const message = await client(apiKey)
      .beta.messages.stream({
        model,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        messages: [{ role: "user", content: prompt }],
      })
      .finalMessage();
    if (message.stop_reason === "refusal") throw new Error("Claude declined to read this syllabus. Try copy-paste with another chatbot.");
    if (message.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off (too long). Try again, or use copy-paste.");
    const text = message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    if (!text.trim()) throw new Error("Claude returned an empty answer.");
    return text;
  } catch (e) {
    throw friendly(e);
  }
}
