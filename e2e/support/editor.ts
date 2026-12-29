import { expect, type Page } from "@playwright/test";

/**
 * Replace the whole Monaco model with `text`.
 *
 * `page.keyboard.type()` emits one key event per character and Monaco
 * reconciles its model asynchronously. Under CI load that pipeline dropped
 * characters (the model ended up as a truncated, corrupted line such as
 * `console.log('PLAYWRIGHT_L'))`), so the run button executed the wrong
 * buffer. Inserting the string as a single input event keeps the test about
 * what it verifies — that Run executes the editor buffer and that the draft
 * persists — instead of racing the editor's keystroke pipeline.
 */
export async function setMonacoEditorText(page: Page, text: string): Promise<void> {
  const editor = page.locator(".monaco-editor").first();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);

  if (await editorContains(page, text)) return;

  // Fallback for engines that ignore a synthetic insertText: drive the
  // editor's own textarea with a single command, which Monaco applies as one
  // input event.
  await page.evaluate((value) => {
    const textarea = document.querySelector<HTMLTextAreaElement>(".monaco-editor textarea");
    if (!textarea) return;
    textarea.focus();
    textarea.select();
    document.execCommand("insertText", false, value);
  }, text);
  await expect(page.locator(".monaco-editor .view-lines").first()).toContainText(text, { timeout: 10_000 });
}

async function editorContains(page: Page, text: string): Promise<boolean> {
  const lines = page.locator(".monaco-editor .view-lines").first();
  const rendered = (await lines.textContent({ timeout: 5_000 })) ?? "";
  return rendered.includes(text);
}
