/**
 * Idempotency-key management for quiz submissions.
 *
 * The key must stay stable for one *answer set*: if the submit request
 * succeeds server-side but the response is lost (network drop, tab crash),
 * the learner's retry has to reuse the same key so the server recognizes the
 * replay instead of storing a second attempt. Changing any answer produces
 * a new fingerprint — and therefore a new key for the genuinely new attempt.
 */

export interface ClientKeyState {
  fingerprint: string;
  key: string;
}

/** Stable fingerprint of an answer set, independent of object key order. */
export function answersFingerprint(answers: Record<string, string[]>): string {
  return Object.keys(answers)
    .sort()
    .map((questionId) => `${questionId}=${[...(answers[questionId] ?? [])].sort().join(",")}`)
    .join(";");
}

/**
 * Returns the key to submit `fingerprint` with: the previous key when the
 * answer set is unchanged, otherwise a freshly generated one.
 */
export function resolveClientKey(
  previous: ClientKeyState | null,
  fingerprint: string,
  generate: () => string,
): ClientKeyState {
  if (previous && previous.fingerprint === fingerprint) return previous;
  return { fingerprint, key: generate() };
}
