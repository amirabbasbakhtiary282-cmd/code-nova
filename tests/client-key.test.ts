import { describe, expect, it } from "vitest";
import { answersFingerprint, resolveClientKey } from "@/features/quiz/client-key";

describe("answersFingerprint", () => {
  it("is independent of record and selection ordering", () => {
    expect(answersFingerprint({ q1: ["b", "a"], q2: ["c"] })).toBe(answersFingerprint({ q2: ["c"], q1: ["a", "b"] }));
  });

  it("changes when any answer changes", () => {
    expect(answersFingerprint({ q1: ["a"] })).not.toBe(answersFingerprint({ q1: ["b"] }));
    expect(answersFingerprint({ q1: ["a"] })).not.toBe(answersFingerprint({ q1: ["a"], q2: ["a"] }));
  });
});

describe("resolveClientKey", () => {
  it("reuses the key for an unchanged answer set (lost-response retry)", () => {
    let generated = 0;
    const generate = () => `key-${(generated += 1)}`;
    const first = resolveClientKey(null, "fp-1", generate);
    const retry = resolveClientKey(first, "fp-1", generate);
    expect(retry.key).toBe(first.key);
    expect(generated).toBe(1);
  });

  it("mints a new key when answers change", () => {
    let generated = 0;
    const generate = () => `key-${(generated += 1)}`;
    const first = resolveClientKey(null, "fp-1", generate);
    const changed = resolveClientKey(first, "fp-2", generate);
    expect(changed.key).not.toBe(first.key);
    expect(changed.fingerprint).toBe("fp-2");
  });
});
