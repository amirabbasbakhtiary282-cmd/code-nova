import { describe, expect, it } from "vitest";
import { escapeClosingScriptTag, escapeClosingStyleTag } from "@/features/lab/srcdoc";

describe("escapeClosingScriptTag", () => {
  it("neutralizes every HTML-valid closing form, not just </script>", () => {
    const cases = [
      '</script><script>alert(1)</script>',
      '</script ><script>alert(1)</script>',
      '</script/><script>alert(1)</script>',
      '</ScRiPt\t><script>alert(1)</script>',
      'const s = "</script >";',
      'const s = "</script\n>";',
    ];
    for (const code of cases) {
      const escaped = escapeClosingScriptTag(code);
      expect(escaped.toLowerCase()).not.toContain("</script");
      // The escaped form keeps JS semantics: "\/" inside a string is "/".
      expect(escaped).toContain("<\\/script");
    }
  });

  it("leaves ordinary code untouched", () => {
    expect(escapeClosingScriptTag("console.log('<div>hi</div>')")).toBe("console.log('<div>hi</div>')");
    expect(escapeClosingScriptTag("a < b / c > d")).toBe("a < b / c > d");
  });
});

describe("escapeClosingStyleTag", () => {
  it("neutralizes </style> variants and preserves CSS string semantics", () => {
    const escaped = escapeClosingStyleTag('.a::after{content:"</style >"} .b{color:red}');
    expect(escaped.toLowerCase()).not.toContain("</style");
    expect(escaped).toContain("<\\/style");
    expect(escaped).toContain(".b{color:red}");
  });
});
