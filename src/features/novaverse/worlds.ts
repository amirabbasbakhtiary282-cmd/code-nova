// World map — the learning journey as five regions.
//
// Unlocking is strictly progressive (a level gate plus skill gates), so a
// brand-new learner never faces the whole map at once. Gates are computed
// from the server-side profile/skills and shown openly ("what do I need?"),
// never as a hidden paywall.
import { getSkill, SKILL_LEVEL_THRESHOLDS } from "./skills";

export interface WorldSkillGate {
  skillKey: string;
  level: number;
}

export interface WorldRegion {
  key: string;
  title: string;
  subtitle: string;
  description: string;
  glyph: string;
  /** Position on the map (percent) — layout only. */
  x: number;
  y: number;
  /** General level required to enter. */
  requiredLevel: number;
  /** Skill gates; each must be satisfied. */
  skillGates: WorldSkillGate[];
  /** Real courses inside the region. */
  courseSlugs: string[];
  /** Boss that holds the region's exit. */
  bossKey: string;
  /** Accent used by the map for the liquid-glass tint. */
  accent: string;
}

export const WORLD_REGIONS: WorldRegion[] = [
  {
    key: "starter-village",
    title: "دهکدهٔ آغاز",
    subtitle: "سنگ‌ها و رنگ‌ها",
    description: "اولین قدم‌ها: ساختار صفحه با HTML و اولین استایل‌ها با CSS.",
    glyph: "🏡",
    x: 12,
    y: 22,
    requiredLevel: 1,
    skillGates: [],
    courseSlugs: ["html-basics"],
    bossKey: "html-gatekeeper",
    accent: "emerald",
  },
  {
    key: "paint-forest",
    title: "جنگل رنگ‌ها",
    subtitle: "چیدمان واکنش‌گرا",
    description: "در این منطقه CSS را تا چیدمان حرفه‌ای و واکنش‌گرا جلو می‌بری.",
    glyph: "🌳",
    x: 30,
    y: 46,
    requiredLevel: 2,
    skillGates: [{ skillKey: "html", level: 1 }],
    courseSlugs: ["css-fundamentals"],
    bossKey: "css-sorcerer",
    accent: "cyan",
  },
  {
    key: "logic-canyon",
    title: "درهٔ منطق",
    subtitle: "تعامل و پویایی",
    description: "منطق برنامه‌نویسی، تابع‌ها و دستکاری DOM؛ قلب JavaScript.",
    glyph: "⛰️",
    x: 50,
    y: 24,
    requiredLevel: 4,
    skillGates: [
      { skillKey: "html", level: 1 },
      { skillKey: "css", level: 1 },
    ],
    courseSlugs: ["js-intro"],
    bossKey: "js-hydra",
    accent: "violet",
  },
  {
    key: "component-peaks",
    title: "قله‌های کامپوننت",
    subtitle: "ساخت رابط مدرن",
    description: "React و TypeScript: ساخت رابط‌های بزرگ با کد قابل نگه‌داری.",
    glyph: "🏔️",
    x: 72,
    y: 48,
    requiredLevel: 6,
    skillGates: [{ skillKey: "javascript", level: 2 }],
    courseSlugs: ["react", "typescript"],
    bossKey: "mixed-commander",
    accent: "amber",
  },
  {
    key: "data-ocean",
    title: "اقیانوس داده",
    subtitle: "سرور و پایگاه داده",
    description: "از پرس‌وجوی SQL تا سرویس‌های Node.js و اسکریپت‌های Python.",
    glyph: "🌊",
    x: 86,
    y: 20,
    requiredLevel: 8,
    skillGates: [{ skillKey: "javascript", level: 2 }],
    courseSlugs: ["sql", "python", "nodejs"],
    bossKey: "data-kraken",
    accent: "sky",
  },
  {
    key: "algorithm-summit",
    title: "قلهٔ الگوریتم",
    subtitle: "استادی و همکاری",
    description: "الگوریتم‌ها، پیچیدگی و کار تیمی با Git؛ بالاترین قلهٔ نووا.",
    glyph: "🗻",
    x: 68,
    y: 78,
    requiredLevel: 10,
    skillGates: [{ skillKey: "algorithms", level: 2 }],
    courseSlugs: ["algorithms", "git-github"],
    bossKey: "algorithm-archon",
    accent: "rose",
  },
];

const REGION_BY_KEY = new Map(WORLD_REGIONS.map((region) => [region.key, region]));

export function getRegion(key: string): WorldRegion | null {
  return REGION_BY_KEY.get(key) ?? null;
}

export interface WorldProgressInput {
  level: number;
  skills: Record<string, number>;
}

export type RegionState = "locked" | "unlocked" | "cleared";

export interface RegionGate {
  kind: "level" | "skill";
  label: string;
  met: boolean;
  current: number;
  target: number;
}

export interface RegionView extends WorldRegion {
  state: RegionState;
  gates: RegionGate[];
  /** 0..100 completion of the gates (not course progress). */
  unlockPercent: number;
}

/**
 * Resolve each region's state from the player's level/skills plus the set of
 * defeated bosses. Deterministic and UI-friendly: a locked region still
 * explains exactly which gate is missing.
 */
export function buildWorldView(input: WorldProgressInput, defeatedBosses: readonly string[]): RegionView[] {
  const cleared = new Set(defeatedBosses);
  return WORLD_REGIONS.map((region) => {
    const gates: RegionGate[] = [
      {
        kind: "level",
        label: `سطح ${region.requiredLevel}`,
        met: input.level >= region.requiredLevel,
        current: input.level,
        target: region.requiredLevel,
      },
      ...region.skillGates.map((gate) => {
        const definition = getSkill(gate.skillKey);
        const current = input.skills[gate.skillKey] ?? 0;
        return {
          kind: "skill" as const,
          label: `${definition?.title ?? gate.skillKey} سطح ${gate.level}`,
          met: current >= gate.level,
          current,
          target: gate.level,
        };
      }),
    ];
    const metCount = gates.filter((gate) => gate.met).length;
    const unlocked = metCount === gates.length;
    return {
      ...region,
      state: cleared.has(region.bossKey) && unlocked ? "cleared" : unlocked ? "unlocked" : "locked",
      gates,
      unlockPercent: Math.round((metCount / gates.length) * 100),
    };
  });
}

/** First region that is unlocked but not cleared — the map's next target. */
export function nextRegion(view: readonly RegionView[]): RegionView | null {
  return view.find((region) => region.state === "unlocked") ?? view.find((region) => region.state === "locked") ?? null;
}

/** Skill XP needed for the next gate level (UI hint; null when met). */
export function skillXpForLevel(level: number): number {
  return SKILL_LEVEL_THRESHOLDS[Math.max(0, Math.min(SKILL_LEVEL_THRESHOLDS.length - 1, level))];
}
