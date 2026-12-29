// Nova AI service — the server-side brain of /api/nova.
//
// Responsibilities (all server-side, never trusting the client):
//   1. Safety guard: prompt-injection in the message is rejected; secrets/PII
//      are redacted from message, code and error text before any processing.
//   2. Quota: per-user per-minute + daily caps (src/server/ai/usage.ts).
//   3. Grounding: lesson context (title/key points/mistakes) is fetched from
//      the published-lesson repository — client-supplied context is treated
//      as untrusted hints (slugs only), never as facts.
//   4. Runtime data for path/insights/quiz comes from the REAL progress
//      snapshot, quiz attempts and learning profile of the caller.
//   5. Accounting: every served request is written to the audit log with
//      intent/model/token estimates only — never the message content.
//
// The provider seam (src/server/ai/provider.ts) decides internal vs external;
// this service never claims an external model is live when none is wired.
import { getRepositories, type AppRepositories } from "@/server/repositories";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { getNovaConfig } from "@/server/ai/config";
import { guardInput, guardOutput, redactSecrets } from "@/server/ai/guard";
import {
  buildNovaResponse,
  getNovaProvider,
  type NovaProvider,
} from "@/server/ai/provider";
import { consumeNovaQuota, type NovaUsageSnapshot } from "@/server/ai/usage";
import type { NovaRuntime } from "@/server/ai/engine";
import type { PathCourseRef } from "@/server/ai/engine/path";
import type { InsightsInput } from "@/server/ai/engine/insights";
import type { AttemptSummary } from "@/server/ai/engine/quiz";
import {
  MAX_NOWA_CONTEXT_CODE_LENGTH,
  MAX_NOWA_MESSAGE_LENGTH,
  capabilityForIntent,
  type NovaIntent,
  type NovaLessonContext,
  type NovaRequest,
  type NovaResponse,
  type NovaSource,
  type NovaSuggestion,
} from "@/server/ai/types";
import { LEARNING_PATHS } from "@/lib/learning-shared";

export type NovaAskResult =
  | { ok: true; response: NovaResponse; quota: NovaUsageSnapshot }
  | {
      ok: false;
      status: 400 | 429 | 502;
      error: string;
      flags?: string[];
      retryAfterSeconds?: number;
      quota?: NovaUsageSnapshot;
    };

export interface NovaServiceDeps {
  repos?: AppRepositories;
  provider?: NovaProvider;
  /** Injectable catalog for tests; defaults to the public catalog service. */
  catalog?: () => Promise<Array<PathCourseRef & { lessonCount: number }>>;
}

/** Default message when a data-driven intent arrives without free text. */
const DEFAULT_MESSAGE: Partial<Record<NovaIntent, string>> = {
  "path.next": "قدم بعدی یادگیری من چیست؟",
  "path.weak": "موضوعات ضعیف من کدام‌اند؟",
  "path.project": "برای من یک پروژه پیشنهاد بده.",
  "path.exercise": "چه تمرینی انجام دهم؟",
  "insights.analyze": "پیشرفت یادگیری‌ام را تحلیل کن.",
  "quiz.mistakes": "اشتباهات تکرارشده‌ام در آزمون‌ها چیست؟",
  "quiz.review": "چه چیزهایی را برای آزمون مرور کنم؟",
};

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const LANGUAGES = new Set(["fa", "en", "javascript", "typescript", "python", "html", "css", "sql"]);
const LEVELS = new Set(["beginner", "intermediate", "advanced"]);

function suggestionsFor(intent: NovaIntent): NovaSuggestion[] {
  switch (capabilityForIntent(intent)) {
    case "tutor":
      return [
        { label: "راهنمایی مرحله‌ای", intent: "tutor.hint", message: "گام 1" },
        { label: "توضیح سه‌سطحی", intent: "tutor.levels", message: "" },
        { label: "جست‌وجو در محتوای کدنوا", intent: "tutor.search", message: "" },
        { label: "سؤال تمرینی بساز", intent: "quiz.generate", message: "تمرین بساز" },
      ];
    case "code":
      return [
        { label: "کد را بررسی کن", intent: "code.review", message: "" },
        { label: "پیشنهاد بهینه‌سازی", intent: "code.optimize", message: "" },
      ];
    case "quiz":
      return [
        { label: "اشتباهاتم را نشان بده", intent: "quiz.mistakes", message: "" },
        { label: "چه چیزی مرور کنم؟", intent: "quiz.review", message: "" },
      ];
    case "path":
      return [
        { label: "قدم بعدی", intent: "path.next", message: "" },
        { label: "تحلیل پیشرفت", intent: "insights.analyze", message: "" },
      ];
    case "insights":
      return [
        { label: "قدم بعدی یادگیری", intent: "path.next", message: "" },
        { label: "موضوعات ضعیف من", intent: "path.weak", message: "" },
      ];
    default:
      return [];
  }
}

/** Build the server-side runtime (real progress/quiz/profile) for path & insights. */
async function buildRuntime(
  userId: number,
  repos: AppRepositories,
  catalog: Array<PathCourseRef & { lessonCount: number }>,
): Promise<NovaRuntime> {
  const [snapshot, attempts, profile] = await Promise.all([
    repos.progress.getSnapshot(userId).catch(() => null),
    repos.quiz.listAttempts(userId, { limit: 100 }).catch(() => []),
    repos.learning.getLearningProfile(userId).catch(() => null),
  ]);

  const lessons = snapshot ? Object.values(snapshot.lessons) : [];
  const completedLessons = lessons.filter((l) => l.completed);
  const completedByCourse = new Map<string, number>();
  const lessonsByCourse: Record<string, Array<{ slug: string; status: "in_progress" | "completed" }>> = {};
  for (const l of lessons) {
    const arr = lessonsByCourse[l.courseSlug] ?? [];
    arr.push({ slug: l.lessonSlug, status: l.status === "completed" ? "completed" : "in_progress" });
    lessonsByCourse[l.courseSlug] = arr;
    if (l.completed) completedByCourse.set(l.courseSlug, (completedByCourse.get(l.courseSlug) ?? 0) + 1);
  }
  for (const arr of Object.values(lessonsByCourse)) {
    arr.sort((a, b) => {
      const la = lessons.find((x) => x.lessonSlug === a.slug);
      const lb = lessons.find((x) => x.lessonSlug === b.slug);
      return String(la?.updatedAt ?? "").localeCompare(String(lb?.updatedAt ?? ""));
    });
  }

  const catalogBySlug = new Map(catalog.map((c) => [c.slug, c]));
  const completedCourseSlugs = catalog
    .filter((c) => c.lessonCount > 0 && (completedByCourse.get(c.slug) ?? 0) >= c.lessonCount)
    .map((c) => c.slug);
  const skipped = new Set(profile?.skippedCourseSlugs ?? []);
  for (const slug of skipped) {
    if (!completedCourseSlugs.includes(slug) && catalogBySlug.has(slug)) completedCourseSlugs.push(slug);
  }

  // In-progress course: most recently touched course that is not completed.
  const touched = [...lessons]
    .filter((l) => !completedCourseSlugs.includes(l.courseSlug))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const inProgressCourseSlug = touched[0]?.courseSlug ?? null;

  const enrolledSlugs = new Set(lessons.map((l) => l.courseSlug));
  const lessonsAvailable = [...enrolledSlugs].reduce((sum, slug) => sum + (catalogBySlug.get(slug)?.lessonCount ?? 0), 0);

  // Quiz topic aggregation from real graded answers.
  const topicStats = new Map<string, { correct: number; wrong: number }>();
  for (const attempt of attempts) {
    for (const answer of attempt.answers ?? []) {
      const stats = topicStats.get(answer.topic) ?? { correct: 0, wrong: 0 };
      if (answer.correct) stats.correct += 1;
      else stats.wrong += 1;
      topicStats.set(answer.topic, stats);
    }
  }
  const weakTopics = [...topicStats.entries()]
    .filter(([, s]) => s.wrong > 0 && s.wrong >= s.correct)
    .sort((a, b) => b[1].wrong - a[1].wrong)
    .map(([topic]) => topic);
  const strongTopics = [...topicStats.entries()]
    .filter(([, s]) => s.correct > s.wrong && s.correct + s.wrong >= 2)
    .map(([topic]) => topic);

  const attemptSummaries: AttemptSummary[] = attempts.map((a) => ({
    courseSlug: a.courseSlug,
    lessonSlug: a.lessonSlug,
    passed: a.passed,
  }));

  const insightsInput: InsightsInput = {
    lessonsCompleted: completedLessons.length,
    lessonsEnrolled: lessons.length,
    lessonsAvailable: lessonsAvailable > 0 ? lessonsAvailable : undefined,
    coursesCompleted: completedCourseSlugs.length,
    coursesEnrolled: enrolledSlugs.size,
    learningDays: snapshot?.learningDays ?? [],
    completionTimestamps: completedLessons.map((l) => l.completedAt ?? l.updatedAt).filter(Boolean) as string[],
    passedQuizzes: attempts.filter((a) => a.passed).length,
    totalQuizzes: attempts.length,
    weakTopics,
    strongTopics,
    topicStats: [...topicStats.entries()].map(([topic, s]) => ({ topic, correct: s.correct, wrong: s.wrong })),
  };

  return {
    pathInput: {
      completedCourseSlugs,
      inProgressCourseSlug,
      lessonsByCourse,
      paths: LEARNING_PATHS.map((p) => ({ slug: p.slug, title: p.title, courseSlugs: p.courseSlugs })),
      profile: {
        confirmedLevel: profile?.confirmedLevel ?? undefined,
        activePath: profile?.activePath ?? null,
      },
      allCourses: catalog.map((c) => ({ slug: c.slug, title: c.title, level: c.level })),
    },
    insightsInput,
    attempts: attemptSummaries,
  };
}

/** Keep only the known fields of a client-returned generated question. */
function sanitizeQuizQuestion(value: unknown): unknown {
  if (!value || typeof value !== "object") return undefined;
  const q = value as Record<string, unknown>;
  if (typeof q.question !== "string" || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) {
    return undefined;
  }
  const options = q.options.map((o) => {
    const opt = (o ?? {}) as Record<string, unknown>;
    return {
      id: typeof opt.id === "string" ? opt.id.slice(0, 4) : "",
      text: typeof opt.text === "string" ? opt.text.slice(0, 500) : "",
      correct: opt.correct === true,
      explanation: typeof opt.explanation === "string" ? opt.explanation.slice(0, 500) : "",
    };
  });
  if (options.some((o) => !o.id || !o.text)) return undefined;
  // Correct flags are optional here: the client never sees them (stripped on
  // the way out) and the engine regenerates the question server-side.
  if (options.filter((o) => o.correct).length > 1) return undefined;
  return {
    question: q.question.slice(0, 500),
    options,
    level: typeof q.level === "string" ? q.level.slice(0, 24) : "beginner",
    sourceTopic: typeof q.sourceTopic === "string" ? q.sourceTopic.slice(0, 80) : "unknown",
    needsReview: true,
  };
}

/** Remove answer keys from generated practice questions before they reach the client. */
function stripQuizAnswers(intent: NovaIntent, structured: unknown): unknown {
  if (intent !== "quiz.generate" || !structured || typeof structured !== "object") return structured;
  const q = structured as { question?: unknown; options?: unknown };
  if (typeof q.question !== "string" || !Array.isArray(q.options)) return structured;
  return {
    ...(structured as Record<string, unknown>),
    options: q.options.map((o) => {
      const opt = (o ?? {}) as Record<string, unknown>;
      return { id: opt.id, text: opt.text };
    }),
  };
}

const SOURCE_KINDS = new Set(["lesson", "concept", "article", "exercise", "course", "catalog"]);

/** Pull validated grounding sources/confidence out of an engine structured payload. */
function extractGrounding(structured: unknown): { sources?: NovaSource[]; confidence?: number } {
  if (!structured || typeof structured !== "object") return {};
  const s = structured as Record<string, unknown>;
  const rawSources = Array.isArray(s.sources) ? s.sources : [];
  const sources = rawSources
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      kind: String(item.kind ?? ""),
      title: typeof item.title === "string" ? item.title.slice(0, 200) : "",
      href: typeof item.href === "string" && item.href.startsWith("/") ? item.href.slice(0, 300) : undefined,
      score: typeof item.score === "number" && Number.isFinite(item.score) ? Math.min(1, Math.max(0, item.score)) : 0,
    }))
    .filter((item) => SOURCE_KINDS.has(item.kind) && item.title.length > 0)
    .map((item) => ({ ...item, kind: item.kind as "lesson" | "concept" | "article" | "exercise" | "course" | "catalog" }))
    .slice(0, 8);
  const confidence =
    typeof s.confidence === "number" && Number.isFinite(s.confidence)
      ? Math.min(1, Math.max(0, s.confidence))
      : undefined;
  return { ...(sources.length ? { sources } : {}), ...(confidence !== undefined ? { confidence } : {}) };
}

/** Fetch published-lesson grounding server-side; client context is never trusted as facts. */
async function groundLessonContext(
  repos: AppRepositories,
  clientContext: NovaRequest["context"],
): Promise<NovaLessonContext | undefined> {
  const courseSlug =
    clientContext?.courseSlug && SLUG_RE.test(clientContext.courseSlug) ? clientContext.courseSlug : undefined;
  const lessonSlug =
    clientContext?.lessonSlug && SLUG_RE.test(clientContext.lessonSlug) ? clientContext.lessonSlug : undefined;
  if (!courseSlug || !lessonSlug) return undefined;
  try {
    const lesson = await repos.adminContent.getPublicLesson(courseSlug, lessonSlug);
    if (!lesson) return undefined;
    return {
      courseSlug,
      lessonSlug,
      title: lesson.title,
      keyPoints: lesson.keyPoints,
      mistakes: lesson.mistakes.map((m) => ({ mistake: m.mistake, why: m.why, fix: m.fix })),
      relatedLessonSlug: lesson.relatedLessonSlug,
    };
  } catch {
    return undefined;
  }
}

/**
 * Answer one Nova request for an authenticated user.
 * Returns a discriminated result; the route handler maps it to HTTP.
 */
export async function askNova(
  userId: number,
  rawRequest: NovaRequest,
  deps: NovaServiceDeps = {},
): Promise<NovaAskResult> {
  const repos = deps.repos ?? getRepositories();
  const provider = deps.provider ?? getNovaProvider();
  const config = getNovaConfig();

  const message = (rawRequest.message || DEFAULT_MESSAGE[rawRequest.intent] || "").slice(
    0,
    Math.min(MAX_NOWA_MESSAGE_LENGTH, config.maxMessageLength),
  );
  if (!message.trim()) {
    return { ok: false, status: 400, error: "message_required" };
  }

  // 1) Safety guard on the free-text message.
  const guarded = guardInput(message);
  if (!guarded.safe) {
    return { ok: false, status: 400, error: "prompt_injection_blocked", flags: guarded.flags };
  }

  // 2) Quota (per-minute burst + daily hard cap).
  const quota = consumeNovaQuota(userId);
  if (!quota.ok) {
    return {
      ok: false,
      status: 429,
      error: quota.blockedBy === "day" ? "daily_quota_exceeded" : "rate_limited",
      retryAfterSeconds: quota.retryAfterSeconds,
      quota: quota.usage,
    };
  }

  // 3) Sanitize context: slugs validated, code/error redacted + truncated,
  //    lesson facts re-fetched from the repository (never the client).
  const rawCtx = rawRequest.context;
  const code = rawCtx?.code ? redactSecrets(rawCtx.code.slice(0, MAX_NOWA_CONTEXT_CODE_LENGTH)) : undefined;
  const errorMessage = rawCtx?.errorMessage
    ? redactSecrets(rawCtx.errorMessage.slice(0, MAX_NOWA_CONTEXT_CODE_LENGTH))
    : undefined;
  const language =
    rawCtx?.language && LANGUAGES.has(rawCtx.language) ? rawCtx.language : undefined;
  const level = rawCtx?.level && LEVELS.has(rawCtx.level) ? rawCtx.level : undefined;
  const lessonContext = await groundLessonContext(repos, rawCtx);
  const quizQuestion = sanitizeQuizQuestion(rawCtx?.quizQuestion);

  const request: NovaRequest = {
    intent: rawRequest.intent,
    message: guarded.redacted,
    context: {
      ...lessonContext,
      code,
      errorMessage,
      // `language` doubles as UI locale and code-language hint in NovaRequest.
      language: language as NonNullable<NovaRequest["context"]>["language"],
      level,
      quizQuestion,
      selectedOptionId:
        typeof rawCtx?.selectedOptionId === "string" ? rawCtx.selectedOptionId.slice(0, 8) : undefined,
    },
  };

  // 4) Server-side runtime from real data (only needed by data-driven intents,
  //    but cheap enough to always build for consistency).
  let runtime: NovaRuntime | undefined;
  const capability = capabilityForIntent(request.intent);
  if (capability === "path" || capability === "insights" || capability === "quiz") {
    const catalog = deps.catalog
      ? await deps.catalog().catch(() => [])
      : await listCatalogCourses()
          .then((courses) => courses.map((c) => ({ slug: c.slug, title: c.title, level: c.level, lessonCount: c.lessonCount })))
          .catch(() => []);
    runtime = await buildRuntime(userId, repos, catalog);
  }

  // 5) Provider call (internal by default; external only when keyed).
  let answer: { text: string; structured?: unknown; model?: string };
  try {
    answer = await provider.ask(request, runtime);
  } catch {
    console.error("[nova] provider failed; reporting unavailable (no fake answer)");
    return { ok: false, status: 502, error: "provider_unavailable", quota: quota.usage };
  }

  const safeText = guardOutput(answer.text).redacted;
  // The answering provider's own model wins over the chain head's model, so a
  // fallback to the internal engine is never mislabeled as an external model.
  const answeringModel = answer.model ?? provider.model;
  const response = buildNovaResponse(
    request,
    { text: safeText, structured: stripQuizAnswers(request.intent, answer.structured), model: answeringModel },
    answeringModel,
  );
  response.engineKind = answeringModel === "codenova-internal" ? "internal" : "external";
  const grounded = extractGrounding(answer.structured);
  if (grounded.sources) response.sources = grounded.sources;
  if (typeof grounded.confidence === "number") response.confidence = grounded.confidence;
  response.suggestions = suggestionsFor(request.intent);

  // 6) Durable accounting — metadata only, never message content or PII.
  try {
    await repos.audit.log(userId, "nova.ask", {
      intent: request.intent,
      capability,
      model: provider.model,
      promptTokens: response.usage.promptTokens,
      completionTokens: response.usage.completionTokens,
    });
  } catch {
    // Accounting must never break the learner's answer.
  }

  return { ok: true, response, quota: quota.usage };
}
