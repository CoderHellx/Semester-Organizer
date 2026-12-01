import { afterEach, describe, expect, it, vi } from "vitest";
import { askGemini } from "./gemini";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const models = {
  models: [
    { name: "models/gemini-9.0-flash", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-9.0-flash-lite", supportedGenerationMethods: ["generateContent"] },
  ],
};
const ok = { candidates: [{ content: { parts: [{ text: '{"course":{}}' }] } }] };
const busy = { error: { message: "This model is currently experiencing high demand." } };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("askGemini", () => {
  it("falls back to the next model when the first one stays busy (503)", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async (url: string) => {
      if (url.includes("/models?")) return json(200, models);
      if (url.includes("gemini-9.0-flash:")) return json(503, busy);
      return json(200, ok);
    });
    vi.stubGlobal("fetch", fetch);
    const status: string[] = [];

    const promise = askGemini("hi", "key", (s) => status.push(s));
    await vi.runAllTimersAsync();

    await expect(promise).resolves.toBe('{"course":{}}');
    const calls = fetch.mock.calls.map(([u]) => u as string);
    expect(calls.filter((u) => u.includes("gemini-9.0-flash:")).length).toBe(2); // retried once
    expect(calls.some((u) => u.includes("gemini-9.0-flash-lite:"))).toBe(true); // then fell back
    expect(status.at(-1)).toContain("flash-lite");
  });

  it("gives up with a clear message if every model is busy", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async (url: string) => (url.includes("/models?") ? json(200, models) : json(503, busy)));
    const promise = askGemini("hi", "key");
    const check = expect(promise).rejects.toThrow(/overloaded/);
    await vi.runAllTimersAsync();
    await check;
  });

  it("does not retry a bad key", async () => {
    const fetch = vi.fn(async () => json(400, { error: { message: "API key not valid." } }));
    vi.stubGlobal("fetch", fetch);
    await expect(askGemini("hi", "bad")).rejects.toThrow(/isn't valid/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
