import type { CodeBuffers } from "./exercise-check";

/**
 * Lab draft persistence, scoped per owner.
 *
 * Drafts used to live under a scope-only key (`codenova:lab:<scope>:<buffer>`)
 * shared by everyone using the browser: a guest's draft became the next
 * signed-in user's draft, and one account's code leaked into another
 * account's workspace. Drafts are now keyed by owner (`guest` or
 * `user:<id>`), mirroring the progress store isolation:
 *
 *  - signed-in buffers read only that user's keys;
 *  - on the first signed-in mount, a guest draft is adopted into the user
 *    store (same guest→account transition as progress) and the guest keys
 *    are removed only after the user copy is durably written, so a later
 *    different account on the same browser cannot inherit it;
 *  - the pre-isolation legacy keys are read as a last-resort guest source
 *    so existing local drafts are not stranded.
 */

export type LabDraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const GUEST_DRAFT_OWNER = "guest";

export function userDraftOwner(userId: string): string {
  return `user:${userId}`;
}

const BUFFERS: Array<keyof CodeBuffers> = ["html", "css", "js"];

function draftKey(owner: string, scope: string, buffer: keyof CodeBuffers): string {
  return `codenova:lab:${owner}:${scope}:${buffer}`;
}

/** Pre-isolation key format (no owner segment). */
function legacyDraftKey(scope: string, buffer: keyof CodeBuffers): string {
  return `codenova:lab:${scope}:${buffer}`;
}

/** The browser's localStorage, or null when unavailable (SSR, private-mode throws). */
export function browserDraftStorage(): LabDraftStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readBuffer(storage: LabDraftStorage, owner: string, scope: string, buffer: keyof CodeBuffers): string | null {
  const own = storage.getItem(draftKey(owner, scope, buffer));
  if (own !== null) return own;
  if (owner === GUEST_DRAFT_OWNER) return storage.getItem(legacyDraftKey(scope, buffer));
  // Signed-in owner inherits the guest/legacy draft only until adoption
  // writes the user copy (see adoptGuestDrafts) — reads during that first
  // mount still see the learner's previous work.
  const guest = storage.getItem(draftKey(GUEST_DRAFT_OWNER, scope, buffer));
  if (guest !== null) return guest;
  return storage.getItem(legacyDraftKey(scope, buffer));
}

/** Load the three buffers for an owner+scope, falling back per-buffer to `fallback`. */
export function loadLabDrafts(
  storage: LabDraftStorage,
  owner: string,
  scope: string,
  fallback: CodeBuffers,
): CodeBuffers {
  const read = (buffer: keyof CodeBuffers) => {
    try {
      return readBuffer(storage, owner, scope, buffer) ?? fallback[buffer];
    } catch {
      return fallback[buffer];
    }
  };
  return { html: read("html"), css: read("css"), js: read("js") };
}

/**
 * Persist all buffers for an owner+scope. Each buffer is attempted
 * independently so one quota failure does not silently skip the rest.
 * Returns true only when every buffer was written.
 */
export function saveLabDrafts(
  storage: LabDraftStorage,
  owner: string,
  scope: string,
  buffers: CodeBuffers,
): boolean {
  let allSaved = true;
  for (const buffer of BUFFERS) {
    try {
      storage.setItem(draftKey(owner, scope, buffer), buffers[buffer]);
    } catch (error) {
      allSaved = false;
      console.warn(`[lab] could not persist ${buffer} draft:`, error);
    }
  }
  return allSaved;
}

/**
 * Guest→account adoption: write the (already guest-loaded) buffers under the
 * user owner, then remove the guest and legacy keys. Guest keys are removed
 * only after a successful user write, so a quota/private-mode failure keeps
 * the guest copy for a later retry instead of destroying it.
 */
export function adoptGuestDrafts(
  storage: LabDraftStorage,
  owner: string,
  scope: string,
  buffers: CodeBuffers,
): boolean {
  if (owner === GUEST_DRAFT_OWNER) return false;
  if (!saveLabDrafts(storage, owner, scope, buffers)) return false;
  for (const buffer of BUFFERS) {
    try {
      storage.removeItem(draftKey(GUEST_DRAFT_OWNER, scope, buffer));
      storage.removeItem(legacyDraftKey(scope, buffer));
    } catch {
      // A leftover guest key is harmless once the user copy exists on this
      // mount, but it would be re-adopted by a different account — best
      // effort removal, matching the progress store's clearGuestProgress.
      console.warn(`[lab] could not clear migrated guest ${buffer} draft`);
    }
  }
  return true;
}
