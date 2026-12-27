import { describe, expect, it } from "vitest";
import { safeCallbackPath } from "@/lib/redirects";

describe("safeCallbackPath", () => {
  it("keeps ordinary same-origin paths, queries and hashes", () => {
    expect(safeCallbackPath("/dashboard")).toBe("/dashboard");
    expect(safeCallbackPath("/learn/html-basics/what-is-html?x=1#top")).toBe("/learn/html-basics/what-is-html?x=1#top");
    expect(safeCallbackPath("https://codenova.invalid/courses/sql")).toBe("/courses/sql");
  });

  it("strips foreign origins to a same-origin path (no open redirect)", () => {
    expect(safeCallbackPath("https://evil.example/phish")).toBe("/phish");
    expect(safeCallbackPath("//evil.example/steal")).toBe("/steal");
    expect(safeCallbackPath("/\\evil.example/steal")).toBe("/steal");
    expect(safeCallbackPath("\\\\evil.example/steal")).toBe("/steal");
  });

  it("collapses protocol-relative pathnames that survive URL parsing", () => {
    // Regression: new URL("https://anything//evil.example/x").pathname is
    // "//evil.example/x" — echoed verbatim as a Location header that becomes
    // a cross-origin redirect. The leading run must collapse to one slash.
    expect(safeCallbackPath("https://anything.example//evil.example/x")).toBe("/evil.example/x");
    expect(safeCallbackPath("https://anything.example/%2f%2fevil.example/x")).toBe("/evil.example/x");
    expect(safeCallbackPath("https://anything.example/%5cevil.example/x")).toBe("/evil.example/x");
    expect(safeCallbackPath("https://anything.example//%2f%5cevil.example/x")).toBe("/evil.example/x");

    for (const candidate of ["//evil.example/x", "/%2f%2fevil.example/x"]) {
      const resolved = new URL(safeCallbackPath(candidate), "https://codenova.example");
      expect(resolved.origin).toBe("https://codenova.example");
    }
  });

  it("rejects non-http schemes and garbage", () => {
    expect(safeCallbackPath("javascript:alert(1)")).toBe("/dashboard");
    expect(safeCallbackPath("data:text/html;base64,PHNjcmlwdD4=")).toBe("/dashboard");
    expect(safeCallbackPath("")).toBe("/dashboard");
    expect(safeCallbackPath("   ")).toBe("/dashboard");
    expect(safeCallbackPath("http://[invalid")).toBe("/dashboard");
  });
});
