import { describe, expect, it } from "vitest";
import {
  adoptGuestDrafts,
  GUEST_DRAFT_OWNER,
  loadLabDrafts,
  saveLabDrafts,
  userDraftOwner,
  type LabDraftStorage,
} from "@/features/lab/draft-storage";
import type { CodeBuffers } from "@/features/lab/exercise-check";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: LabDraftStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return { storage, map };
}

const fallback: CodeBuffers = { html: "fallback-html", css: "fallback-css", js: "fallback-js" };

describe("lab draft storage isolation", () => {
  it("keeps guest and per-account drafts in separate keys", () => {
    const { storage } = fakeStorage();
    saveLabDrafts(storage, GUEST_DRAFT_OWNER, "default", { html: "guest", css: "g", js: "g" });
    saveLabDrafts(storage, userDraftOwner("42"), "default", { html: "user42", css: "u", js: "u" });

    expect(loadLabDrafts(storage, GUEST_DRAFT_OWNER, "default", fallback).html).toBe("guest");
    expect(loadLabDrafts(storage, userDraftOwner("42"), "default", fallback).html).toBe("user42");
    // A different account never sees user 42's draft. (While a guest draft
    // still exists it may be *adopted* by whoever signs in next — that is
    // the intended guest→account transition, exercised below; once adopted
    // and cleared, later accounts start from the fallback.)
    expect(loadLabDrafts(storage, userDraftOwner("7"), "default", fallback).html).not.toBe("user42");
  });

  it("falls back per-buffer to the starter/template when a draft is missing", () => {
    const { storage } = fakeStorage({ "codenova:lab:guest:default:html": "only-html" });
    expect(loadLabDrafts(storage, GUEST_DRAFT_OWNER, "default", fallback)).toEqual({
      html: "only-html",
      css: "fallback-css",
      js: "fallback-js",
    });
  });

  it("reads pre-isolation legacy guest keys so existing drafts survive", () => {
    const { storage } = fakeStorage({ "codenova:lab:default:js": "legacy-js" });
    expect(loadLabDrafts(storage, GUEST_DRAFT_OWNER, "default", fallback).js).toBe("legacy-js");
  });

  it("adopts guest drafts into the account store and clears the guest keys", () => {
    const { storage, map } = fakeStorage({
      "codenova:lab:guest:default:html": "guest-html",
      "codenova:lab:default:css": "legacy-css",
    });
    const loaded = loadLabDrafts(storage, userDraftOwner("42"), "default", fallback);
    expect(loaded.html).toBe("guest-html");

    expect(adoptGuestDrafts(storage, userDraftOwner("42"), "default", loaded)).toBe(true);
    expect(map.get("codenova:lab:user:42:default:html")).toBe("guest-html");
    expect(map.has("codenova:lab:guest:default:html")).toBe(false);
    expect(map.has("codenova:lab:default:css")).toBe(false);
    // The next account on this browser starts clean.
    expect(loadLabDrafts(storage, userDraftOwner("7"), "default", fallback).html).toBe("fallback-html");
  });

  it("keeps the guest copy when the user-side write fails (quota/private mode)", () => {
    const { storage, map } = fakeStorage({ "codenova:lab:guest:default:html": "guest-html" });
    const failing: LabDraftStorage = {
      ...storage,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(adoptGuestDrafts(failing, userDraftOwner("42"), "default", fallback)).toBe(false);
    expect(map.get("codenova:lab:guest:default:html")).toBe("guest-html");
  });
});
