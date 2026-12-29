// Nova AI "Super Upgrade" — provider chain honesty, catalog retrieval,
// three-level tutoring, code complexity metrics, and transparent mastery.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AnthropicProvider,
  InternalProvider,
  OpenAICompatibleProvider,
  ProviderChain,
  getNovaProviderStatus,
  resetNovaProviderCache,
} from "@/server/ai/provider";
import { getNovaConfig } from "@/server/ai/config";
import { searchContent, retrievalGrounding } from "@/server/ai/retrieval";
import { answerQuestion, explainAtLevels, searchCatalog } from "@/server/ai/engine/tutor";
import { analyzeComplexity } from "@/server/ai/engine/code";
import { analyzeProgress, estimateTopicMastery } from "@/server/ai/engine/insights";

afterEach(() => {
  vi.unstubAllGlobals();
  resetNovaProviderCache();
  delete process.env.NOVA_AI_PROVIDER;
  delete process.env.NOVA_AI_API_KEY;
  delete process.env.NOVA_AI_BASE_URL;
  delete process.env.NOVA_AI_MODEL;
  delete process.env.NOVA_AI_ENABLED;
  delete process.env.NOVA_AI_DISABLED_PROVIDERS;
  resetNovaProviderCache();
});

describe("provider registry & honesty", () => {
  it("stays on the internal engine by default and says so in status", () => {
    const status = getNovaProviderStatus();
    expect(status.externalEnabled).toBe(false);
    expect(status.activeModel).toBe("codenova-internal");
    expect(status.providers).toEqual([{ kind: "internal", model: "codenova-internal", enabled: true, priority: 0 }]);
  });

  it("a disabled external kind falls back to internal-only status", () => {
    process.env.NOVA_AI_PROVIDER = "openai";
    process.env.NOVA_AI_API_KEY = "test-key-that-must-never-leak";
    process.env.NOVA_AI_DISABLED_PROVIDERS = "openai";
    resetNovaProviderCache();
    expect(getNovaConfig().externalEnabled).toBe(false);
    const status = getNovaProviderStatus();
    expect(status.providers.map((p) => p.kind)).toEqual(["internal"]);
    expect(JSON.stringify(status)).not.toContain("test-key");
  });

  it("master switch off disables external even when keyed", () => {
    process.env.NOVA_AI_PROVIDER = "openai";
    process.env.NOVA_AI_API_KEY = "test-key";
    process.env.NOVA_AI_ENABLED = "false";
    resetNovaProviderCache();
    expect(getNovaConfig().externalEnabled).toBe(false);
  });

  it("chain falls back to the internal engine when the external call fails (mocked fetch)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));
    const chain = new ProviderChain([
      new OpenAICompatibleProvider({ apiKey: "k", model: "ext-model", fallbackToInternal: false, timeoutMs: 50 }),
      new InternalProvider(),
    ]);
    const answer = await chain.ask({ intent: "tutor.explain", message: "متغیر" });
    expect(answer.model).toBe("codenova-internal");
    expect(answer.text).toContain("متغیر");
  });

  it("anthropic adapter speaks the Messages API and never echoes the key", async () => {
    const seen: { url: string; headers: Record<string, string> } = { url: "", headers: {} };
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      seen.url = String(url);
      seen.headers = init.headers;
      return {
        ok: true,
        json: async () => ({ content: [{ type: "text", text: "پاسخ آزمایشی مدل خارجی" }] }),
      };
    }));
    const provider = new AnthropicProvider({ apiKey: "sk-ant-test-1234567890", model: "claude-test", fallbackToInternal: false });
    const answer = await provider.ask({ intent: "tutor.explain", message: "حلقه" });
    expect(seen.url).toContain("api.anthropic.com/v1/messages");
    expect(seen.headers["x-api-key"]).toBe("sk-ant-test-1234567890");
    expect(answer.text).toBe("پاسخ آزمایشی مدل خارجی");
    expect(answer.model).toBe("claude-test");
    expect(answer.text).not.toContain("sk-ant-test");
  });

  it("openai-compatible adapter parses chat completions", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "پاسخ چت" } }] }),
    })));
    const provider = new OpenAICompatibleProvider({ apiKey: "k", model: "gpt-test", fallbackToInternal: false });
    const answer = await provider.ask({ intent: "tutor.answer", message: "چرا حلقه بی‌نهایت می‌شود؟" });
    expect(answer).toEqual({ text: "پاسخ چت", model: "gpt-test" });
  });
});

describe("catalog retrieval", () => {
  it("finds Python indentation material for a Persian query", () => {
    const results = searchContent("تورفتگی در پایتون", { limit: 5 });
    expect(results.length).toBeGreaterThan(0);
    const kinds = results.map((r) => r.kind);
    expect(kinds).toContain("lesson");
    expect(results[0].score).toBeGreaterThan(0);
    expect(results[0].href).toMatch(/^\//);
  });

  it("finds the editorial PostgreSQL article", () => {
    const results = searchContent("انتخاب دیتابیس PostgreSQL یا SQLite", { limit: 6 });
    expect(results.some((r) => r.kind === "article" && r.href === "/blog/postgresql-vs-mysql-sqlite")).toBe(true);
  });

  it("returns nothing for nonsense instead of inventing a match", () => {
    expect(searchContent("zxqwkj nonexistentphrase")).toEqual([]);
    expect(retrievalGrounding("zxqwkj").confidence).toBe(0);
  });

  it("tutor search reports sources with scores", () => {
    const r = searchCatalog("شرط if در جاوااسکریپت");
    expect(r.sources.length).toBeGreaterThan(0);
    expect(r.confidence).toBeGreaterThan(0);
    expect(r.text).toContain("ارتباط");
  });

  it("free-text answer can ground on retrieval with sources", () => {
    const r = answerQuestion("برای انتخاب دیتابیس پروژه PostgreSQL بهتر است یا SQLite؟");
    expect(r.sources && r.sources.length).toBeGreaterThan(0);
    expect(r.confidence ?? 0).toBeGreaterThan(0.3);
    expect(["retrieval", "concept", "lesson"]).toContain(r.matchedSource);
  });
});

describe("tutor three-level explanations", () => {
  it("builds simple/standard/advanced from the verified concept entry", () => {
    const r = explainAtLevels("متغیر");
    expect(r).not.toBeNull();
    expect(r!.levels.simple).toContain("به زبان ساده");
    expect(r!.levels.standard).toContain("let");
    expect(r!.levels.advanced).toContain("دام");
    expect(r!.sources[0].kind).toBe("concept");
    expect(r!.confidence).toBeGreaterThan(0.5);
  });

  it("returns null (honest) for an unknown topic without lesson context", () => {
    expect(explainAtLevels("zxqwkj ناموجود")).toBeNull();
  });
});

describe("code complexity metrics", () => {
  it("scores simple flat code as readable with no penalties", () => {
    const report = analyzeComplexity("const add = (a, b) => a + b;\nconsole.log(add(2, 3));");
    expect(report.readabilityScore).toBe(100);
    expect(report.band).toBe("خوانا");
    expect(report.maxNestingDepth).toBeLessThanOrEqual(1);
    expect(report.cyclomaticProxy).toBe(1);
  });

  it("penalizes deep nesting, long lines and many decisions transparently", () => {
    const longLine = "// " + "x".repeat(150);
    const code = [
      longLine,
      "function f(a) {",
      "  if (a > 1) { for (let i = 0; i < 9; i++) { while (a) { if (a && a || a) { for (;;) { if (a) { while (a) {",
      "    return a;",
      "  } } } } } }",
      "}",
    ].join("\n");
    const report = analyzeComplexity(code);
    expect(report.readabilityScore).toBeLessThan(80);
    expect(report.maxNestingDepth).toBeGreaterThan(3);
    expect(report.cyclomaticProxy).toBeGreaterThan(5);
    expect(report.longLines).toBe(1);
    expect(report.notes.join(" ")).toContain("−");
  });

  it("measures Python indentation depth", () => {
    const report = analyzeComplexity("def f():\n    if True:\n        for i in []:\n            print(i)", "python");
    expect(report.maxNestingDepth).toBe(3);
  });
});

describe("transparent mastery estimates", () => {
  it("discounts thin evidence and labels evidence strength", () => {
    const mastery = estimateTopicMastery([
      { topic: "متغیر", correct: 1, wrong: 0 },
      { topic: "حلقه", correct: 9, wrong: 1 },
      { topic: "تابع", correct: 0, wrong: 0 },
    ]);
    expect(mastery.map((m) => m.topic)).toEqual(["متغیر", "حلقه"]); // weakest first; zero-evidence dropped
    expect(mastery[0].evidence).toBe("کم");
    expect(mastery[0].mastery).toBeLessThan(30);
    expect(mastery[1].evidence).toBe("کافی");
    expect(mastery[1].mastery).toBeGreaterThan(70);
  });

  it("insights report carries mastery only from real topic stats", () => {
    const report = analyzeProgress({ topicStats: [{ topic: "شرط", correct: 2, wrong: 4 }] });
    expect(report.topicMastery).toHaveLength(1);
    expect(report.topicMastery[0].topic).toBe("شرط");
    expect(report.topicMastery[0].correctRate).toBeCloseTo(0.33, 1);
    const empty = analyzeProgress({});
    expect(empty.topicMastery).toEqual([]);
  });
});
