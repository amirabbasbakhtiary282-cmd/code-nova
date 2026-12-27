/**
 * Escaping for code embedded into a `srcDoc` preview document.
 *
 * The HTML parser ends a `<script>`/`<style>` element at the first
 * `</script` / `</style` sequence followed by whitespace, `/` or `>` —
 * so escaping only the exact string `</script>` leaves bypasses such as
 * `"</script >"`, `"</script/>"` or `"</ScRiPt\t>"` able to terminate the
 * host element early and turn the rest of the learner's code into markup.
 * Neutralize the `</script` / `</style` prefix itself (case-insensitive,
 * regardless of what follows): inside a JS string `\/` is just `/`, and
 * inside a CSS string it is an escaped slash, so program semantics are
 * preserved while the HTML parser never sees a closing tag.
 */
export function escapeClosingScriptTag(code: string): string {
  return code.replace(/<\/script/gi, () => "<\\/script");
}

export function escapeClosingStyleTag(code: string): string {
  return code.replace(/<\/style/gi, () => "<\\/style");
}
