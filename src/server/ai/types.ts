// Nova AI — shared types.
//
// The whole subsystem is capability-based. A single request names an `intent`
// (e.g. "code.explain", "tutor.hint", "path.next") and the router maps the
// intent's prefix to a capability (code | tutor | path | quiz | insights |
// feedback). Every capability has two implementations behind one interface:
//   1. an internal, rule-based engine (always available, no network/keys), and
//   2. an optional external provider (only when explicitly configured).
// If no external provider is configured the internal engine is the source of
// truth — Nova AI never claims to be "online" when it is not.

/** High-level subsystems Nova AI is split into. */
export type NovaCapability = "tutor" | "code" | "path" | "quiz" | "insights" | "feedback";

/** A fine-grained action, namespaced as `${capability}.${action}`. */
export type NovaIntent =
  | "tutor.explain"
  | "tutor.answer"
  | "tutor.simplify"
  | "tutor.hint"
  | "tutor.practice"
  | "tutor.search"
  | "tutor.levels"
  | "code.explain"
  | "code.analyzeError"
  | "code.review"
  | "code.optimize"
  | "code.example"
  | "code.algorithm"
  | "code.complexity"
  | "path.next"
  | "path.exercise"
  | "path.project"
  | "path.weak"
  | "quiz.generate"
  | "quiz.explain"
  | "quiz.mistakes"
  | "quiz.review"
  | "insights.analyze"
  | "feedback.categorize"
  | "feedback.sentiment"
  | "feedback.cluster";

export const NOVA_CAPABILITIES: readonly NovaCapability[] = [
  "tutor",
  "code",
  "path",
  "quiz",
  "insights",
  "feedback",
] as const;

/** Grounding context supplied by the caller so answers stay on-topic. */
export interface NovaLessonContext {
  courseSlug?: string;
  lessonSlug?: string;
  title?: string;
  /** Real lesson key points (rendered as teaching anchors). */
  keyPoints?: string[];
  /** Real lesson "common mistakes" triples. */
  mistakes?: Array<{ mistake: string; why: string; fix: string }>;
  /** Related lesson slug for navigation hints. */
  relatedLessonSlug?: string;
  /** Human language of the request, used to localize output. */
  language?: "fa" | "en";
}

export interface NovaRequest {
  intent: NovaIntent;
  /** The learner's free-text message / code / question. */
  message: string;
  /** Optional grounding context (lesson, course, code language…). */
  context?: NovaLessonContext & {
    /** Source code for code.* intents. */
    code?: string;
    /** Runtime / compiler error text for code.analyzeError. */
    errorMessage?: string;
    /** Programming language hint. */
    language?: "fa" | "en" | "javascript" | "typescript" | "python" | "html" | "css" | "sql";
    /** Self-reported level, used by quiz/path to calibrate. */
    level?: "beginner" | "intermediate" | "advanced";
    /** A previously generated question (quiz.explain round-trip). Validated server-side. */
    quizQuestion?: unknown;
    /** The option the learner picked for quiz.explain. */
    selectedOptionId?: string;
  };
}

export interface NovaSuggestion {
  label: string;
  /** A follow-up intent+message the UI can fire directly. */
  intent: NovaIntent;
  message: string;
}

/** One grounded source behind an answer (lesson, concept, article, exercise…). */
export interface NovaSource {
  kind: "lesson" | "concept" | "article" | "exercise" | "course" | "catalog";
  title: string;
  href?: string;
  /** Retrieval score in [0,1] — how strongly this source matched the request. */
  score: number;
}

export interface NovaResponse {
  intent: NovaIntent;
  capability: NovaCapability;
  /** Which engine produced the answer: "internal" or an external model id. */
  model: string;
  /** Primary human-readable Persian/English answer. */
  text: string;
  /** Optional structured payload (e.g. review findings, quiz question). */
  structured?: unknown;
  /** Suggested follow-ups the UI can render as quick actions. */
  suggestions?: NovaSuggestion[];
  /** Whether the input/output passed the safety guard (always true when served). */
  safe: boolean;
  /** Grounding sources the internal engine retrieved for this answer, when any. */
  sources?: NovaSource[];
  /** Retrieval confidence in [0,1] for grounded answers; absent = not scored. */
  confidence?: number;
  /** Honest engine classification: rule-based internal vs external provider. */
  engineKind?: "internal" | "external";
  /** Approximate, honest token accounting (chars/4 heuristic for internal). */
  usage: { promptTokens: number; completionTokens: number };
}

/** Maps an intent string to its owning capability. */
export function capabilityForIntent(intent: string): NovaCapability | null {
  const prefix = intent.split(".")[0];
  if ((NOVA_CAPABILITIES as readonly string[]).includes(prefix)) {
    return prefix as NovaCapability;
  }
  return null;
}

export const MAX_NOWA_MESSAGE_LENGTH = 4000;
export const MAX_NOWA_CONTEXT_CODE_LENGTH = 20000;
