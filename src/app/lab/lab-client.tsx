"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { exerciseHrefFor, isBrowserRunnerLanguage, type LessonExerciseItem } from "@/content/courses";
import { useExerciseProgress } from "@/features/progress/hooks";
import { recordSubmissionAction } from "@/features/personal/actions";
import { SubmissionHistory } from "@/components/learning/submission-history";
// Self-hosted Monaco (local package via loader.config — see
// components/editor/monaco-editor.tsx). The previous CDN-based loader was
// blocked by the production CSP and the editor never mounted.
import MonacoEditor from "@/components/editor/monaco-editor";
import { simpleCheck, type CodeBuffers, type LabMode } from "@/features/lab/exercise-check";
import { escapeClosingScriptTag, escapeClosingStyleTag } from "@/features/lab/srcdoc";
import {
  adoptGuestDrafts,
  browserDraftStorage,
  GUEST_DRAFT_OWNER,
  loadLabDrafts,
  saveLabDrafts,
  userDraftOwner,
} from "@/features/lab/draft-storage";

const defaultTemplates: Record<LabMode, CodeBuffers> = {
  html: {
    html: "<h1>سلام کدنوا</h1>\n<p>کد HTML خودت را بنویس.</p>",
    css: "body { font-family: sans-serif; }",
    js: "",
  },
  css: {
    html: "<div class='card'>نمونه کارت</div>",
    css: ".card { padding: 16px; border: 1px solid #ddd; }",
    js: "",
  },
  javascript: {
    html: "<h3>JS Playground</h3><p>خروجی را در کنسول ببین.</p>",
    css: "body { font-family: sans-serif; }",
    js: "console.log('Hello CodeNova')",
  },
  htmlcss: {
    html: "<div class='card'>\n  <h2>کارت من</h2>\n  <p>با CSS استایلش کن.</p>\n</div>",
    css: ".card {\n  padding: 16px;\n  border-radius: 12px;\n  border: 1px solid #ddd;\n}",
    js: "",
  },
};

function buildSrcDoc(mode: LabMode, buffers: CodeBuffers) {
  // Escape every `</script` / `</style` prefix (not just the exact
  // `</script>` form): the HTML parser also terminates those elements at
  // `</script >`, `</script/>`, `</script\t>`, … — see features/lab/srcdoc.
  const safeCss = escapeClosingStyleTag(buffers.css);
  const safeJs = escapeClosingScriptTag(buffers.js);

  return `<!doctype html><html><head><meta charset='utf-8'/><style>${safeCss}</style><script>
  (function(){
    const format=(value)=>{if(typeof value==='string')return value;if(value===undefined)return 'undefined';try{const json=JSON.stringify(value);return json===undefined?String(value):json;}catch{return String(value);}};
    const send=(type,payload)=>{try{parent.postMessage({source:'codenova-lab',type,payload},'*');}catch{}};
    const oldLog=console.log;const oldWarn=console.warn;const oldError=console.error;
    console.log=(...args)=>{try{send('log',args.map(format).join(' '));}catch{}oldLog(...args)};
    console.warn=(...args)=>{try{send('warn',args.map(format).join(' '));}catch{}oldWarn(...args)};
    console.error=(...args)=>{try{send('error-log',args.map(format).join(' '));}catch{}oldError(...args)};
    window.onerror=(message,source,lineno,colno)=>{send('runtime-error',String(message)+' ('+lineno+':'+colno+')')};
  })();
  </script></head><body>${buffers.html}<script>${mode === "javascript" ? safeJs : ""}</script></body></html>`;
}

const modeLabels: Record<LabMode, string> = {
  html: "HTML",
  css: "CSS",
  javascript: "JavaScript",
  htmlcss: "HTML+CSS",
};

/** A NovaVerse challenge opened from the lab (boss step or friend duel). */
type NovaChallenge =
  | { kind: "boss"; bossKey: string; stepKey: string; label: string }
  | { kind: "duel"; duelId: number; label: string };

interface LabWorkspaceProps {
  scope: string;
  /** Draft owner: `guest` or `user:<id>` — drafts never cross accounts. */
  ownerKey: string;
  mode: LabMode;
  exercise: { slug: string; title: string; description: string; expectedHint: string; hint?: string; starterCode: string } | null;
  theme: "vs-dark" | "light";
  challenge?: NovaChallenge | null;
}

/**
 * Initial buffers for a workspace mount: persisted draft (per owner+scope)
 * when present, otherwise the exercise starter code or the mode default
 * template. Runs as a lazy useState initializer — once per mount. Switching
 * exercise, mode or signed-in owner remounts the workspace (keyed), which
 * re-reads the right draft.
 */
function computeInitialBuffers(
  ownerKey: string,
  scope: string,
  mode: LabMode,
  exercise: LabWorkspaceProps["exercise"],
): CodeBuffers {
  let fallback: CodeBuffers;
  if (exercise) {
    const base = defaultTemplates[mode];
    fallback =
      mode === "javascript"
        ? { ...base, js: exercise.starterCode }
        : mode === "css"
          ? { ...base, css: exercise.starterCode }
          : { ...base, html: exercise.starterCode };
  } else {
    fallback = defaultTemplates[mode];
  }
  const storage = browserDraftStorage();
  return storage ? loadLabDrafts(storage, ownerKey, scope, fallback) : fallback;
}

function LabWorkspace({ scope, ownerKey, mode, exercise, theme, challenge = null }: LabWorkspaceProps) {
  const [buffers, setBuffers] = useState<CodeBuffers>(() => computeInitialBuffers(ownerKey, scope, mode, exercise));
  // First paint previews the actual restored/starter buffers, not the mode
  // template — previously the template flashed for 500ms until the debounced
  // effect corrected it.
  const [previewDoc, setPreviewDoc] = useState(() => buildSrcDoc(mode, buffers));
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialBuffersRef = useRef(buffers);
  const [iframeKey, setIframeKey] = useState(0);
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);
  const [consoleLogs, setConsoleLogs] = useState<Array<{ level: "log" | "warn" | "error"; text: string }>>([]);
  const [checkResult, setCheckResult] = useState<"idle" | "pass" | "fail">("idle");
  const [savedAt, setSavedAt] = useState<string>("");
  const [codeStatus, setCodeStatus] = useState<string | null>(null);
  const [challengeStatus, setChallengeStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [challengePending, setChallengePending] = useState(false);

  const exerciseProgress = useExerciseProgress(exercise?.slug ?? "");

  const patch = (part: Partial<CodeBuffers>) => {
    setBuffers((prev) => ({ ...prev, ...part }));
    // A previous passing result is valid only for the code that was checked.
    setCheckResult("idle");
  };

  // Guest→account draft adoption, once per mount: the initializer already
  // loaded any guest draft; persist it under the user owner now and clear
  // the guest keys only if that write succeeded (see draft-storage).
  useEffect(() => {
    if (ownerKey === GUEST_DRAFT_OWNER) return;
    const storage = browserDraftStorage();
    if (storage) adoptGuestDrafts(storage, ownerKey, scope, initialBuffersRef.current);
    // Mount-only by design: owner/scope/mode changes remount via `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced live preview + autosave (500ms). setState happens inside the
  // timeout callback (async), which is the lint-clean pattern.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPreviewDoc(buildSrcDoc(mode, buffers));
      const storage = browserDraftStorage();
      if (storage) saveLabDrafts(storage, ownerKey, scope, buffers);
      setSavedAt(new Date().toLocaleTimeString("fa-IR"));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [mode, buffers, scope, ownerKey]);

  // Console/runtime telemetry from the sandboxed iframe. The message must
  // provably come from *our* preview iframe: checking only the self-declared
  // `source` string let any other window/frame inject fake console or error
  // lines. The sandboxed frame has an opaque origin, so `event.source`
  // identity (not `event.origin`) is the correct check. Payloads are also
  // type-checked and truncated so preview code cannot flood the panel.
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data as { source?: unknown; type?: unknown; payload?: unknown } | null;
      if (!data || typeof data !== "object" || data.source !== "codenova-lab") return;
      const payload = (typeof data.payload === "string" ? data.payload : String(data.payload ?? "")).slice(0, 2000);
      if (data.type === "runtime-error") {
        setRuntimeErrors((prev) => [...prev.slice(-20), payload]);
      } else if (data.type === "log" || data.type === "warn" || data.type === "error-log") {
        const level = data.type === "log" ? "log" : data.type === "warn" ? "warn" : "error";
        setConsoleLogs((prev) => [...prev.slice(-40), { level, text: payload }]);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const runNow = () => {
    setPreviewDoc(buildSrcDoc(mode, buffers));
    const storage = browserDraftStorage();
    if (storage) saveLabDrafts(storage, ownerKey, scope, buffers);
    setSavedAt(new Date().toLocaleTimeString("fa-IR"));
    setRuntimeErrors([]);
    setConsoleLogs([]);
    setIframeKey((key) => key + 1);
  };

  const resetToStarter = () => {
    let next: CodeBuffers;
    if (exercise) {
      const base = defaultTemplates[mode];
      next =
        mode === "javascript"
          ? { ...base, js: exercise.starterCode }
          : mode === "css"
            ? { ...base, css: exercise.starterCode }
            : { ...base, html: exercise.starterCode };
    } else {
      next = defaultTemplates[mode];
    }
    setBuffers(next);
    setCheckResult("idle");
  };

  const [historyKey, setHistoryKey] = useState(0);

  // Ctrl/Cmd+Enter runs the preview instantly, wherever focus is in the
  // workspace (Monaco keeps its own keybindings; this only adds the run).
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      setPreviewDoc(buildSrcDoc(mode, buffers));
      const storage = browserDraftStorage();
      if (storage) saveLabDrafts(storage, ownerKey, scope, buffers);
      setSavedAt(new Date().toLocaleTimeString("fa-IR"));
      setRuntimeErrors([]);
      setConsoleLogs([]);
      setIframeKey((key) => key + 1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mode, buffers, ownerKey, scope]);

  const copyCodeForNova = async () => {
    const combined =
      mode === "htmlcss"
        ? `<!-- HTML -->\n${buffers.html}\n\n/* CSS */\n${buffers.css}`
        : mode === "javascript"
          ? buffers.js
          : mode === "css"
            ? buffers.css
            : buffers.html;
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(combined);
      setCodeStatus("کد در کلیپ‌بورد کپی شد؛ در Nova Code جای‌گذاری کن تا پیچیدگی و خوانایی‌اش را تحلیل کند.");
    } catch {
      setCodeStatus("کپی خودکار در این مرورگر ممکن نشد؛ کد را دستی انتخاب و کپی کن، سپس در Nova Code جای‌گذاری کن.");
    }
  };

  /**
   * Forward the editor snapshot to the NovaVerse endpoint. The server re-runs
   * the exercise check itself — this call only *reports* the attempt, so a
   * failing local check never turns into server XP.
   */
  const submitChallenge = async (snapshot: string) => {
    if (!challenge) return;
    setChallengePending(true);
    setChallengeStatus(null);
    try {
      const endpoint =
        challenge.kind === "boss" ? "/api/novaverse/bosses/submit" : `/api/novaverse/duels/${challenge.duelId}/submit`;
      const body =
        challenge.kind === "boss"
          ? { bossKey: challenge.bossKey, stepKey: challenge.stepKey, code: snapshot }
          : { code: snapshot };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        passed?: boolean;
        awardedXp?: number;
        awardedCoins?: number;
        message?: string;
        error?: string;
        bossDefeated?: boolean;
      };
      if (!response.ok || payload.ok === false) {
        setChallengeStatus({
          tone: "error",
          text:
            payload.error === "unauthorized"
              ? "برای ثبت نتیجه در نواورس باید وارد حساب شوی."
              : payload.error === "rate_limited"
                ? "درخواست‌ها زیاد شده؛ کمی بعد دوباره بررسی کن."
                : "سرور این کد را نپذیرفت؛ خروجی بررسی را ببین و اصلاح کن.",
        });
        return;
      }
      if (payload.passed) {
        setChallengeStatus({
          tone: "ok",
          text: `${payload.message ?? "ارزیابی سرور موفق بود."}${
            payload.awardedXp ? ` (+${payload.awardedXp} XP${payload.awardedCoins ? ` / +${payload.awardedCoins} سکه` : ""})` : ""
          }${payload.bossDefeated ? " — باس شکست خورد!" : ""}`,
        });
      } else {
        setChallengeStatus({ tone: "error", text: payload.message ?? "ارزیابی سرور این کد را قبول نکرد؛ اصلاحش کن." });
      }
    } catch {
      setChallengeStatus({ tone: "error", text: "ارتباط با سرور برقرار نشد؛ دوباره تلاش کن." });
    } finally {
      setChallengePending(false);
    }
  };

  const runCheck = () => {
    if (!exercise) {
      setCheckResult("idle");
      return;
    }
    const passed = simpleCheck(mode, buffers, exercise.starterCode, exercise.slug);
    setCheckResult(passed ? "pass" : "fail");
    // Best-effort submission record — guests are ignored server-side; the
    // server re-runs the check before storing a "pass".
    void recordSubmissionAction({ exerciseSlug: exercise.slug, code: JSON.stringify(buffers), status: passed ? "pass" : "fail" })
      .then(() => setHistoryKey((key) => key + 1))
      .catch(() => {});
    if (challenge && passed) void submitChallenge(JSON.stringify(buffers));
  };

  const editorProps = {
    theme,
    options: {
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: "var(--font-mono)",
      // Re-measure on container resize (rotation, window resize, mobile
      // keyboard open/close) instead of keeping a stale width.
      automaticLayout: true,
      scrollBeyondLastLine: false,
    },
  } as const;

  const editorBlock = (label: string, language: "html" | "css" | "javascript", value: string, onChange: (v: string) => void, tall: boolean) => (
    <div className="code-panel min-w-0">
      <div className="code-panel__header">
        <span dir="ltr">{label}</span>
      </div>
      <div className={tall ? "h-[300px] lg:h-[520px]" : "h-[300px] lg:h-[252px]"} dir="ltr">
        <MonacoEditor language={language} value={value} onChange={(v) => onChange(v ?? "")} {...editorProps} />
      </div>
    </div>
  );

  const challengeBanner = challenge ? (
    <div className="mt-4 rounded-2xl border border-primary/35 bg-primary/5 px-4 py-3" role="status">
      <p className="text-[11px] font-bold text-primary">
        چالش نواورس: {challenge.label}
      </p>
      <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">
        با «بررسی» کد، همین کد به سرور نواورس فرستاده می‌شود و ارزیابی واقعی انجام می‌گیرد. بدون بررسی موفق، امتیازی ثبت نمی‌شود.
      </p>
      {challengePending ? <p className="mt-1 text-[10px] text-muted-foreground">در حال ارسال به سرور…</p> : null}
      {challengeStatus ? (
        <p className={`mt-1 text-[10px] font-semibold ${challengeStatus.tone === "ok" ? "text-success" : "text-error"}`}>
          {challengeStatus.text}
        </p>
      ) : null}
      <Link href={challenge.kind === "boss" ? "/novaverse/bosses" : "/novaverse/leagues"} className="mt-1 inline-block text-[10px] font-semibold text-primary hover:underline">
        بازگشت به {challenge.kind === "boss" ? "نبرد باس" : "دوئل‌ها"} ←
      </Link>
    </div>
  ) : null;

  return (
    <>
      {challengeBanner}
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        {/* Editor — 60% on desktop (RTL: first grid column is on the right) */}
        <section className="space-y-4 lg:col-span-3">
          {mode === "html" || mode === "htmlcss" ? (
            mode === "htmlcss" ? (
              <>
                {editorBlock("HTML", "html", buffers.html, (v) => patch({ html: v }), false)}
                {editorBlock("CSS", "css", buffers.css, (v) => patch({ css: v }), false)}
              </>
            ) : (
              editorBlock("HTML", "html", buffers.html, (v) => patch({ html: v }), true)
            )
          ) : null}
          {mode === "css" ? editorBlock("CSS", "css", buffers.css, (v) => patch({ css: v }), true) : null}
          {mode === "javascript" ? editorBlock("JavaScript", "javascript", buffers.js, (v) => patch({ js: v }), true) : null}
        </section>

        {/* Preview + console — 40% on desktop */}
        <section className="space-y-4 lg:col-span-2">
          <div className="preview-panel min-w-0">
            <div className="preview-panel__header" dir="ltr">
              <span>Preview</span>
              <Button size="sm" variant="outline" onClick={runNow}>اجرا</Button>
            </div>
            <iframe ref={iframeRef} key={iframeKey} title="preview" className="h-[300px] w-full" sandbox="allow-scripts" srcDoc={previewDoc} />
          </div>

          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-border bg-surface-elevated px-3 py-2 text-sm font-bold">
              <span>خطاهای Runtime</span>
              <Button size="sm" variant="ghost" onClick={() => setRuntimeErrors([])} aria-label="پاک کردن خطاها">پاک کردن</Button>
            </div>
            <div className="max-h-28 overflow-auto p-3 text-xs text-error" dir="ltr">
              {runtimeErrors.length > 0 ? runtimeErrors.map((e, i) => <p key={`${e}-${i}`}>{e}</p>) : <p dir="rtl">هیچ خطایی نیست.</p>}
            </div>
          </div>

          <div className="code-panel min-w-0">
            <div className="code-panel__header">
              <span dir="ltr">Console</span>
              <Button size="sm" variant="ghost" onClick={() => setConsoleLogs([])} aria-label="پاک کردن کنسول">پاک کردن</Button>
            </div>
            <div className="max-h-36 overflow-auto p-3 text-xs code-ltr">
              {consoleLogs.length > 0 ? (
                consoleLogs.map((item, i) => (
                  <p key={`${item.text}-${i}`} className={item.level === "error" ? "text-red-400" : item.level === "warn" ? "text-yellow-300" : "text-slate-100"}>
                    {item.text}
                  </p>
                ))
              ) : (
                <p className="text-slate-400" dir="rtl">هیچ پیامی ثبت نشده است.</p>
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={resetToStarter}>بازنشانی به کد اولیه</Button>
        <Button variant="outline" onClick={runNow}>اجرای فوری</Button>
        <Button onClick={runCheck} disabled={!exercise}>بررسی</Button>
        {exercise ? (
          <Button
            disabled={checkResult !== "pass" || exerciseProgress.completed}
            onClick={() => exerciseProgress.markComplete(JSON.stringify(buffers))}
          >
            {exerciseProgress.completed ? "تمرین قبلاً ثبت شده" : "این تمرین را حل کردم"}
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => void copyCodeForNova()}>کپی کد برای Nova</Button>
        <ButtonLink href="/nova?tool=code.complexity#nova-panel" variant="outline">تحلیل در Nova Code</ButtonLink>
        {savedAt ? <span className="text-xs text-muted-foreground">آخرین ذخیره: {savedAt}</span> : null}
        <span className="text-[11px] text-muted-foreground">میانبر اجرای فوری: Ctrl/Cmd + Enter</span>
      </div>
      {codeStatus ? <p role="status" className="mt-2 text-xs leading-6 text-muted-foreground">{codeStatus}</p> : null}

      {checkResult === "pass" ? <p role="status" className="mt-2 text-sm text-success">بررسی ساده موفق بود ✅</p> : null}
      {checkResult === "fail" ? <p role="status" className="mt-2 text-sm text-error">بررسی ساده رد شد. کد را با راهنما تطبیق بده.</p> : null}
      {exercise ? <SubmissionHistory key={historyKey} exerciseSlug={exercise.slug} /> : null}
    </>
  );
}

function LabContent({ exercises }: { exercises: LessonExerciseItem[] }) {
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  // Drafts are owner-scoped (guest vs per-account) — see draft-storage.
  // While the session is loading we mount as guest and remount once it
  // resolves, which re-reads the correct owner's buffers.
  const ownerKey =
    status === "authenticated" && session?.user?.id ? userDraftOwner(String(session.user.id)) : GUEST_DRAFT_OWNER;
  const exerciseSlug = searchParams.get("exercise");
  const selectedExercise = exercises.find((item) => item.slug === exerciseSlug) ?? null;
  const foundExercise =
    selectedExercise?.runnerAvailable && isBrowserRunnerLanguage(selectedExercise.language)
      ? selectedExercise
      : null;
  const unsupportedExercise = Boolean(selectedExercise && !foundExercise);
  const invalidExercise = Boolean(exerciseSlug && !selectedExercise);

  const novaVerseKind = searchParams.get("novaverse");
  const novaChallenge: NovaChallenge | null =
    foundExercise && novaVerseKind === "boss" && searchParams.get("boss") && searchParams.get("step")
      ? {
          kind: "boss",
          bossKey: String(searchParams.get("boss")),
          stepKey: String(searchParams.get("step")),
          label: `نبرد باس — ${foundExercise.title}`,
        }
      : foundExercise && novaVerseKind === "duel" && Number(searchParams.get("duel")) > 0
        ? { kind: "duel", duelId: Number(searchParams.get("duel")), label: `دوئل دوستانه — ${foundExercise.title}` }
        : null;

  const [freeMode, setFreeMode] = useState<LabMode>("htmlcss");
  const [theme, setTheme] = useState<"vs-dark" | "light">("vs-dark");

  const mode: LabMode = foundExercise ? (foundExercise.language as LabMode) : freeMode;
  const scope = foundExercise ? foundExercise.slug : "default";

  return (
    <>
      <main className="page-container page-container--lab">
        <header className="page-intro">
          <p className="eyebrow">فضای تمرین</p>
          <h1 className="page-title">آزمایشگاه کد</h1>
          <p className="page-description">محیط تمرین HTML/CSS/JavaScript با پیش‌نمایش زنده، کنسول و پنل خطا</p>
        </header>

        <Alert variant="warning" className="mt-4">
          این محیط برای یادگیری است؛ کد نامطمئن اجرا نکنید. بررسی تمرین‌ها ساده و قابل‌دور زدن است و sandbox فعلی امنیت کامل نمی‌دهد.
        </Alert>

        {invalidExercise ? (
          <Alert variant="error" className="mt-4">
            تمرین انتخاب‌شده نامعتبر است. <Link href="/exercises" className="underline">بازگشت به لیست تمرین‌ها</Link>
          </Alert>
        ) : null}
        {unsupportedExercise && selectedExercise ? (
          <Alert variant="warning" className="mt-4">
            Runner این زبان هنوز در دسترس نیست؛ تمرین فقط برای مطالعه است. {" "}
            <Link href={exerciseHrefFor(selectedExercise)} className="underline">مشاهده کد و راهنما در درس</Link>
          </Alert>
        ) : null}

        {foundExercise ? (
          <div className="mt-4 surface-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">تمرین فعال</Badge>
              <Badge variant="neutral">{foundExercise.language.toUpperCase()}</Badge>
              <p className="text-sm font-semibold">{foundExercise.title}</p>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{foundExercise.description}</p>
            <p className="mt-2 text-xs text-info">راهنمای بررسی: {foundExercise.expectedHint}</p>
            {foundExercise.hint ? <p className="mt-1 text-xs text-warning">راهنمایی (نه جواب کامل): {foundExercise.hint}</p> : null}
          </div>
        ) : !unsupportedExercise ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(Object.keys(modeLabels) as LabMode[]).map((item) => (
              <Button key={item} size="sm" variant={freeMode === item ? "primary" : "outline"} onClick={() => setFreeMode(item)} aria-label={`انتخاب ${modeLabels[item]}`}>
                {modeLabels[item]}
              </Button>
            ))}
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as "vs-dark" | "light")}
              className="field min-h-11 w-auto px-3 py-2 text-xs"
              aria-label="تم ادیتور"
            >
              <option value="vs-dark">vs-dark</option>
              <option value="light">light</option>
            </select>
          </div>
        ) : null}

        {status === "loading" ? (
          // Wait for the session before mounting the workspace: mounting as
          // guest and remounting as the signed-in owner would discard any
          // keystrokes typed before the first autosave landed.
          <p className="mt-4 text-sm text-muted-foreground">در حال بارگذاری آزمایشگاه...</p>
        ) : null}
        {!invalidExercise && !unsupportedExercise && status !== "loading" ? (
          <LabWorkspace
            key={`${ownerKey}|${scope}|${mode}`}
            scope={scope}
            ownerKey={ownerKey}
            mode={mode}
            theme={theme}
            challenge={novaChallenge}
            exercise={
              foundExercise
                ? {
                    slug: foundExercise.slug,
                    title: foundExercise.title,
                    description: foundExercise.description,
                    expectedHint: foundExercise.expectedHint,
                    hint: foundExercise.hint,
                    starterCode: foundExercise.starterCode,
                  }
                : null
            }
          />
        ) : null}
      </main>
    </>
  );
}

export function LabClient({ exercises }: { exercises: LessonExerciseItem[] }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">در حال بارگذاری آزمایشگاه...</div>}>
      <LabContent exercises={exercises} />
    </Suspense>
  );
}
