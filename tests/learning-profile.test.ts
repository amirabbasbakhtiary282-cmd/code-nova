// Phase 4 — learning profile, onboarding, notification preferences and push
// subscriptions — against the embedded PostgreSQL engine (PGlite), same
// pattern as the blog suite: only the Auth.js session read is mocked.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories, type BlogPostDetail, type AppRepositories } from "@/server/repositories";
import { resetRateLimits } from "@/lib/rate-limit";
import {
  LearningProfileError,
  deleteOwnLearningProfile,
  getOwnLearningProfile,
  parseOnboardingInput,
  saveOwnLearningProfile,
  scorePlacement,
  setActiveLearningPath,
  setCourseSkipped,
  skipOwnOnboarding,
  PLACEMENT_QUESTIONS,
} from "@/server/services/learning-profile";
import {
  getOwnNotificationPreferences,
  setNotificationPreference,
  subscribeToPush,
  unsubscribeFromPush,
  NotificationsError,
} from "@/server/services/notifications";
import { addComment, saveOwnProfile } from "@/server/services/blog";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

let repos: AppRepositories;
let seq = 0;

async function makeUser(name: string, roles: string[] = []) {
  seq += 1;
  const user = await repos.users.createUser({
    name,
    email: `learning-${seq}-${Date.now()}@example.test`,
    passwordHash: await hash("correct-horse-battery", 4),
  });
  if (roles.length > 0) {
    const db = await getPgDb();
    for (const role of roles) {
      await db.insert(schema.userRoles).values({ userId: user.id, role }).onConflictDoNothing();
    }
  }
  return user;
}

function signInAs(userId: number) {
  authMock.mockResolvedValue({ user: { id: String(userId), name: "x", email: "x@example.test" } });
}

async function makePublishedPost(authorId: number) {
  const post = await repos.blog.createDraft(authorId, {
    title: "مقاله تست اعلان‌ها",
    excerpt: "خلاصه مقاله",
    bodyMarkdown: "متن کامل مقاله برای تست خط لوله‌ی اعلان‌ها؛ حداقل بیست نویسه دارد.",
  });
  await repos.blog.submitForReview({ authorId, postId: post.id });
  const result = await repos.blog.staffTransition({ actorId: authorId, postId: post.id, to: "published" });
  if (!result.ok) throw new Error("fixture publish failed");
  return result.post;
}

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  authMock.mockReset();
  resetRateLimits();
  const db = await getPgDb();
  await db.execute(
    sql`truncate table push_subscriptions, notification_preferences, learning_profiles, notifications, blog_comments, blog_post_likes, blog_posts, blog_profiles, courses, lessons, audit_logs, user_roles, users restart identity cascade`,
  );
});

describe("placement scoring (deterministic)", () => {
  it("scores by exact match and maps bands to levels", () => {
    const allCorrect = Object.fromEntries(PLACEMENT_QUESTIONS.map((q) => [q.id, q.answerIndex]));
    expect(scorePlacement(allCorrect).level).toBe("advanced");

    const allWrong = Object.fromEntries(PLACEMENT_QUESTIONS.map((q) => [q.id, (q.answerIndex + 1) % 4]));
    expect(scorePlacement(allWrong).level).toBe("beginner");

    const half = Object.fromEntries(PLACEMENT_QUESTIONS.map((q, i) => [q.id, i < 6 ? q.answerIndex : (q.answerIndex + 1) % 4]));
    expect(scorePlacement(half).level).toBe("intermediate");
  });
});

describe("parseOnboardingInput (server-side validation)", () => {
  it("drops unknown goals/interests instead of storing them", () => {
    const parsed = parseOnboardingInput({ selfLevel: "beginner", confirmedLevel: "beginner", goals: ["career_switch", "nonsense"], interests: ["frontend", "bogus"] });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.goals).toEqual(["career_switch"]);
      expect(parsed.value.interests).toEqual(["frontend"]);
    }
  });

  it("rejects an invalid confirmedLevel and out-of-range weeklyMinutes", () => {
    expect(parseOnboardingInput({ selfLevel: "beginner", confirmedLevel: "guru" }).ok).toBe(false);
    expect(parseOnboardingInput({ selfLevel: "beginner", confirmedLevel: "beginner", weeklyMinutes: 5 }).ok).toBe(false);
    expect(parseOnboardingInput({ selfLevel: "beginner", confirmedLevel: "beginner", weeklyMinutes: 999999 }).ok).toBe(false);
  });

  it("rejects unknown activePath slugs", () => {
    expect(parseOnboardingInput({ selfLevel: "beginner", confirmedLevel: "beginner", activePath: "definitely-not-a-path" }).ok).toBe(false);
    expect(parseOnboardingInput({ selfLevel: "beginner", confirmedLevel: "beginner", activePath: "frontend" }).ok).toBe(true);
  });
});

describe("learning profile lifecycle", () => {
  it("creates a profile on save and reads it back with onboarding completed", async () => {
    const user = await makeUser("Saba");
    signInAs(user.id);

    const saved = await saveOwnLearningProfile({
      selfLevel: "unknown",
      placementLevel: "intermediate",
      confirmedLevel: "intermediate",
      goals: ["job_ready"],
      interests: ["frontend", "databases"],
      weeklyMinutes: 300,
      activePath: "frontend",
    });
    expect(saved.onboardingState).toBe("completed");
    expect(saved.confirmedLevel).toBe("intermediate");

    const readBack = await getOwnLearningProfile();
    expect(readBack?.goals).toEqual(["job_ready"]);
    expect(readBack?.interests).toEqual(["frontend", "databases"]);
    expect(readBack?.activePath).toBe("frontend");
  });

  it("skip marks onboarding skipped and is superseded by a later save", async () => {
    const user = await makeUser("Sara");
    signInAs(user.id);

    await skipOwnOnboarding();
    expect((await getOwnLearningProfile())?.onboardingState).toBe("skipped");

    await saveOwnLearningProfile({ selfLevel: "beginner", confirmedLevel: "beginner" });
    expect((await getOwnLearningProfile())?.onboardingState).toBe("completed");
  });

  it("delete removes the row entirely (progress is not touched)", async () => {
    const user = await makeUser("DeleteMe");
    signInAs(user.id);
    await saveOwnLearningProfile({ selfLevel: "beginner", confirmedLevel: "beginner" });
    expect(await deleteOwnLearningProfile()).toBe(true);
    expect(await getOwnLearningProfile()).toBeNull();
    expect(await deleteOwnLearningProfile()).toBe(false);
  });

  it("setActiveLearningPath validates the slug and never completes onboarding", async () => {
    const user = await makeUser("PathPicker");
    signInAs(user.id);
    expect((await setActiveLearningPath("bogus")).ok).toBe(false);
    expect((await setActiveLearningPath("fullstack")).ok).toBe(true);
    const profile = await getOwnLearningProfile();
    expect(profile?.activePath).toBe("fullstack");
    expect(profile?.onboardingState).toBe("pending"); // untouched
  });

  it("setCourseSkipped toggles a known course and rejects unknown slugs", async () => {
    const user = await makeUser("Knower");
    signInAs(user.id);
    const db = await getPgDb();
    await db.insert(schema.courses).values({
      slug: "html-basics",
      title: "HTML از صفر",
      description: "desc",
      language: "html",
      level: "beginner",
      published: true,
      orderIndex: 1,
      lessonCount: 12,
      durationMinutes: 100,
    }).onConflictDoNothing();

    expect((await setCourseSkipped("definitely-missing", true)).ok).toBe(false);
    expect((await setCourseSkipped("html-basics", true)).ok).toBe(true);
    expect((await getOwnLearningProfile())?.skippedCourseSlugs).toEqual(["html-basics"]);
    expect((await setCourseSkipped("html-basics", false)).ok).toBe(true);
    expect((await getOwnLearningProfile())?.skippedCourseSlugs).toEqual([]);
  });
});

describe("notification preferences & push subscriptions", () => {
  it("defaults to in-app on / push off and persists toggles", async () => {
    const user = await makeUser("NotifPref");
    signInAs(user.id);

    const defaults = await getOwnNotificationPreferences();
    expect(defaults).toHaveLength(3);
    for (const pref of defaults) {
      expect(pref.inAppEnabled).toBe(true);
      expect(pref.pushEnabled).toBe(false);
    }

    await setNotificationPreference("blog", { inAppEnabled: false });
    const after = await getOwnNotificationPreferences();
    expect(after.find((p) => p.category === "blog")?.inAppEnabled).toBe(false);
    expect(after.find((p) => p.category === "social")?.inAppEnabled).toBe(true);
  });

  it("refuses to store a security preference row and refuses push without a subscription", async () => {
    const user = await makeUser("SecurityPref");
    signInAs(user.id);

    await expect(setNotificationPreference("security", { inAppEnabled: false })).rejects.toThrow(NotificationsError);
    await expect(setNotificationPreference("blog", { pushEnabled: true })).rejects.toThrow(/مرورگر/);
  });

  it("subscribing enables push for toggleable categories; unsubscribing turns it off", async () => {
    const user = await makeUser("PushUser");
    signInAs(user.id);

    await subscribeToPush({
      endpoint: "https://push.example.com/subscription/abc123",
      p256dh: "BNcRdreALRFXTkOOUHK1EtK2wbX7iHKBAsxYUuG7VZv",
      auth: "tBHItJI5svbpez7KI4CCXg",
      userAgent: "vitest",
    });
    let prefs = await getOwnNotificationPreferences();
    expect(prefs.every((p) => p.pushEnabled)).toBe(true);

    await unsubscribeFromPush("https://push.example.com/subscription/abc123");
    prefs = await getOwnNotificationPreferences();
    expect(prefs.every((p) => !p.pushEnabled)).toBe(true);
  });

  it("rejects malformed subscription payloads", async () => {
    const user = await makeUser("PushBad");
    signInAs(user.id);
    await expect(subscribeToPush({ endpoint: "http://insecure.example.com/x", p256dh: "BNcRdreALRFXTkOOUHK1EtK2wbX7iHKBAsxYUuG7VZv", auth: "tBHItJI5svbpez7KI4CCXg" })).rejects.toThrow(NotificationsError);
    await expect(subscribeToPush({ endpoint: "https://push.example.com/x", p256dh: "!!!not-base64!!!", auth: "tBHItJI5svbpez7KI4CCXg" })).rejects.toThrow(NotificationsError);
  });
});

describe("notify() preference gate (integration through the blog pipeline)", () => {
  it("suppresses in-app notifications for opted-out categories, keeps others flowing", async () => {
    const author = await makeUser("Author");
    const commenter = await makeUser("Commenter");

    signInAs(author.id);
    await saveOwnProfile({ username: "author_test", displayName: "نویسنده", bio: "" });
    const post = (await makePublishedPost(author.id)) as BlogPostDetail;

    signInAs(commenter.id);
    await addComment({ postId: post.id, body: "کامنت اول برای تست اعلان" });

    signInAs(author.id);
    let notifications = await repos.blog.listNotifications(author.id, 10);
    expect(notifications.filter((n) => n.kind === "blog.comment")).toHaveLength(1);

    // author opts out of the blog category
    await setNotificationPreference("blog", { inAppEnabled: false });

    signInAs(commenter.id);
    await addComment({ postId: post.id, body: "کامنت دوم که نباید اعلان بسازد" });

    signInAs(author.id);
    notifications = await repos.blog.listNotifications(author.id, 10);
    expect(notifications.filter((n) => n.kind === "blog.comment")).toHaveLength(1);
  });
});
