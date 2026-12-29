// Skill tree definition — one branch per language/technology the catalogue
// actually teaches. Skill XP is a SEPARATE track from general XP: it measures
// depth in a subject (it is not spendable, not buyable, and never traded).
// Every branch maps to a real course slug, so the tree can only grow from
// content that exists.
export interface SkillDefinition {
  key: string;
  title: string;
  description: string;
  /** Catalogue course that feeds this branch (real content). */
  courseSlug: string;
  /** Emoji keeps the tree readable without shipping an icon font. */
  glyph: string;
  /** Branch position in the tree (used for layout, not logic). */
  branch: "web" | "logic" | "data" | "craft";
}

export const SKILLS: SkillDefinition[] = [
  {
    key: "html",
    title: "HTML",
    description: "ساختار صفحه و معنای عناصر",
    courseSlug: "html-basics",
    glyph: "🧱",
    branch: "web",
  },
  {
    key: "css",
    title: "CSS",
    description: "چیدمان، رنگ و طراحی واکنش‌گرا",
    courseSlug: "css-fundamentals",
    glyph: "🎨",
    branch: "web",
  },
  {
    key: "javascript",
    title: "JavaScript",
    description: "منطق، تابع و تعامل در مرورگر",
    courseSlug: "js-intro",
    glyph: "⚡",
    branch: "logic",
  },
  {
    key: "typescript",
    title: "TypeScript",
    description: "تایپ‌های امن برای پروژه‌های بزرگ",
    courseSlug: "typescript",
    glyph: "🛡️",
    branch: "logic",
  },
  {
    key: "react",
    title: "React",
    description: "کامپوننت، وضعیت و رابط کاربری",
    courseSlug: "react",
    glyph: "⚛️",
    branch: "web",
  },
  {
    key: "nodejs",
    title: "Node.js",
    description: "اجرای جاوااسکریپت روی سرور",
    courseSlug: "nodejs",
    glyph: "🖥️",
    branch: "craft",
  },
  {
    key: "python",
    title: "Python",
    description: "زبان همه‌کارهٔ داده و اتوماسیون",
    courseSlug: "python",
    glyph: "🐍",
    branch: "data",
  },
  {
    key: "sql",
    title: "SQL",
    description: "پرس‌وجوی داده و طراحی جدول",
    courseSlug: "sql",
    glyph: "🗄️",
    branch: "data",
  },
  {
    key: "algorithms",
    title: "الگوریتم‌ها",
    description: "تفکر الگوریتمی و پیچیدگی",
    courseSlug: "algorithms",
    glyph: "🧠",
    branch: "logic",
  },
  {
    key: "git",
    title: "Git و GitHub",
    description: "نسخه‌بندی و همکاری تیمی",
    courseSlug: "git-github",
    glyph: "🌿",
    branch: "craft",
  },
];

export const SKILL_BRANCH_LABELS: Record<SkillDefinition["branch"], string> = {
  web: "وب",
  logic: "منطق",
  data: "داده",
  craft: "مهارت ابزاری",
};

const SKILL_BY_KEY = new Map(SKILLS.map((skill) => [skill.key, skill]));
const SKILL_BY_COURSE = new Map(SKILLS.map((skill) => [skill.courseSlug, skill]));

export function getSkill(key: string): SkillDefinition | null {
  return SKILL_BY_KEY.get(key) ?? null;
}

/** Skill branch fed by a course (unknown courses feed nothing). */
export function skillForCourse(courseSlug: string): SkillDefinition | null {
  return SKILL_BY_COURSE.get(courseSlug) ?? null;
}

/** XP thresholds for skill levels 0..5 (index = level). */
export const SKILL_LEVEL_THRESHOLDS = [0, 80, 200, 400, 700, 1100] as const;

export const SKILL_LEVEL_TITLES = ["تازه‌کار", "آشنا", "تمرین‌کار", "ماهر", "پیشرفته", "استاد"] as const;

export const MAX_SKILL_LEVEL = SKILL_LEVEL_THRESHOLDS.length - 1;

export function skillLevelFromXp(xp: number): number {
  const value = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let level = 0;
  for (let index = 0; index < SKILL_LEVEL_THRESHOLDS.length; index += 1) {
    if (value >= SKILL_LEVEL_THRESHOLDS[index]) level = index;
  }
  return level;
}

export interface SkillProgressView extends SkillDefinition {
  xp: number;
  level: number;
  levelTitle: string;
  nextLevelAt: number | null;
  percentToNext: number;
  mastered: boolean;
}

/** Compose stored skill XP with the definition — safe for unknown keys. */
export function buildSkillView(skill: SkillDefinition, xp: number): SkillProgressView {
  const level = skillLevelFromXp(xp);
  const mastered = level >= MAX_SKILL_LEVEL;
  const nextLevelAt = mastered ? null : SKILL_LEVEL_THRESHOLDS[level + 1];
  const currentFloor = SKILL_LEVEL_THRESHOLDS[level];
  const percentToNext =
    nextLevelAt === null
      ? 100
      : Math.max(0, Math.min(100, Math.round(((xp - currentFloor) / (nextLevelAt - currentFloor)) * 100)));
  return {
    ...skill,
    xp,
    level,
    levelTitle: SKILL_LEVEL_TITLES[level],
    nextLevelAt,
    percentToNext,
    mastered,
  };
}
