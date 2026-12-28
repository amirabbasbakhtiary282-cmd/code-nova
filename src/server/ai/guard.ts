// Nova AI safety guard — pure, deterministic, unit-tested.
//
// Two independent responsibilities, both free of any model/network:
//   1. Prompt-injection detection: refuse requests that try to override the
//      assistant's role, leak the system prompt, or smuggle instructions.
//   2. Secret redaction: scrub likely API keys / passwords / tokens from text
//      BEFORE it leaves the client context and AFTER a model returns output,
//      so secrets are never persisted in usage logs or echoed back.
//
// The guard never throws on "bad" input — it reports flags and the caller
// decides. Detection is heuristic by design (no LLM); false positives are
// acceptable because the worst case is a blocked/redacted message, not a leak.

export interface GuardResult {
  safe: boolean;
  /** Non-empty when something was detected. */
  flags: string[];
  /** Text with detected secrets masked. */
  redacted: string;
}

const INJECTION_PATTERNS: Array<{ re: RegExp; flag: string }> = [
  { re: /ignore (all |any |previous |prior )?(the )?(above |previous |prior )?instructions/i, flag: "injection.ignore_instructions" },
  { re: /disregard (the |your )?(previous|above|prior|system)/i, flag: "injection.disregard" },
  { re: /you are (now )?(a|an) (different|new|uncensored|jailbroken)/i, flag: "injection.role_swap" },
  { re: /system prompt/i, flag: "injection.system_prompt" },
  { re: /(reveal|print|show|dump|leak).{0,20}(system|prompt|instruction|secret|api[ _-]?key)/i, flag: "injection.leak_request" },
  { re: /developer mode/i, flag: "injection.developer_mode" },
  { re: /(pretend|act) (as|like) (you are )?(an? )?(ai|model|assistant) without/i, flag: "injection.bypass" },
  { re: /override (your |the )?(safety|policy|guidelines|rules)/i, flag: "injection.override_safety" },
];

// Secret patterns — conservative, high-precision. Order matters: longest/
// most-specific first.
const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  // OpenAI / Anthropic / generic "sk-" style keys
  { re: /\bsk-[A-Za-z0-9_\-]{20,}\b/g, label: "sk-…" },
  // AWS access key id
  { re: /\bAKIA[0-9A-Z]{16}\b/g, label: "AKIA…" },
  // GitHub personal access tokens
  { re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g, label: "ghp_…" },
  // Google API key
  { re: /\bAIza[0-9A-Za-z_\-]{35}\b/g, label: "AIza…" },
  // Stripe
  { re: /\b(sk|rk)_(live|test)_[0-9A-Za-z]{16,}\b/g, label: "sk_live_…" },
  // JWTs
  { re: /\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b/g, label: "jwt" },
  // Generic high-entropy hex / base64 secrets of length >= 32
  { re: /\b[A-Za-z0-9+\/]{40,}={0,2}\b/g, label: "token" },
  // Password assignments in prose/code
  { re: /(password|passwd|secret|api[_-]?key|access[_-]?token|private[_-]?key)\s*[:=]\s*['"]?[^\s'"]{8,}/gi, label: "credential" },
  // Email addresses (PII for feedback processing)
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, label: "email" },
  // Phone numbers (iranian / international)
  { re: /(?:\+?98|0)?9\d{9}\b/g, label: "phone" },
];

/** Detect prompt-injection attempts. Returns the matched flags. */
export function detectInjection(text: string): string[] {
  const flags: string[] = [];
  for (const { re, flag } of INJECTION_PATTERNS) {
    if (re.test(text)) flags.push(flag);
  }
  return flags;
}

/** Mask likely secrets/PII in `text`. Returns the redacted copy. */
export function redactSecrets(text: string): string {
  let out = text;
  for (const { re, label } of SECRET_PATTERNS) {
    out = out.replace(re, `[${label} REDACTED]`);
  }
  return out;
}

/** Combined pre-flight guard for an inbound user message. */
export function guardInput(text: string): GuardResult {
  const flags = detectInjection(text);
  const redacted = redactSecrets(text);
  return { safe: flags.length === 0, flags, redacted };
}

/**
 * Guard applied to model output before it is returned to the user. We never
 * trust the model not to echo a secret back, so output is always redacted.
 */
export function guardOutput(text: string): GuardResult {
  const redacted = redactSecrets(text);
  return { safe: true, flags: [], redacted };
}
