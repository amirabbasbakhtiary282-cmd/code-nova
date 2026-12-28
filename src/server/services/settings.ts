// Site settings — definition, validation, read, and audited write.
//
// Single source of truth for which settings exist. Two invariants:
//   1. Only keys listed in SETTING_DEFINITIONS are ever read or written —
//      unknown keys are rejected before any database work.
//   2. The writer (super_admin only) commits atomically with an audit_logs
//      row inside one transaction (see repositories/*/settings applyChanges);
//      a no-op change writes nothing and audits nothing.
//
// Public (anonymous) reads expose ONLY the keys marked `public: true`, and
// never the actor ids. Secrets must never be stored here — the admin UI and
// docs both say so; nothing in this module encrypts values.
import { can, type AdminPermission } from "@/server/authz/permissions";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { getRepositories } from "@/server/repositories";

export class AdminPermissionError extends Error {
  constructor(permission: AdminPermission) {
    super(`missing permission: ${permission}`);
    this.name = "AdminPermissionError";
  }
}

function assertCan(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) throw new AdminPermissionError(permission);
}

export const SETTINGS_TAG = "site-settings";

export interface SiteSettingDefinition {
  /** Stable storage key, dotted, lower-case. */
  key: string;
  kind: "boolean" | "text";
  /** Shown to staff; Persian, describes what the switch actually does. */
  label: string;
  description: string;
  defaultValue: unknown;
  /** Public keys may be exposed to anonymous visitors (banner text). */
  public: boolean;
  maxLength?: number;
  /** Strict parse of a candidate value. Throws SettingsValidationError on bad input. */
  parse: (value: unknown) => unknown;
  /** Storage representation (JSON). */
  serialize: (value: unknown) => string;
}

export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsValidationError";
  }
}

const MAX_BANNER_LENGTH = 280;

function parseBooleanSetting(value: unknown): boolean {
  if (value === true || value === false) return value;
  throw new SettingsValidationError("مقدار «باز/بسته» باید true یا false باشد.");
}

function parseBannerSetting(value: unknown): string {
  if (typeof value !== "string") {
    throw new SettingsValidationError("متن اعلان باید رشته باشد.");
  }
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length > MAX_BANNER_LENGTH) {
    throw new SettingsValidationError(`متن اعلان حداکثر ${MAX_BANNER_LENGTH} نویسه می‌تواند باشد.`);
  }
  return cleaned;
}

export const SETTING_DEFINITIONS = [
  {
    key: "site.registration.open",
    kind: "boolean",
    label: "ثبت‌نام جدید باز است",
    description:
      "با خاموش‌کردن، ایجاد حساب از فرم ثبت‌نام و API عمومی غیرفعال می‌شود (ورود کاربران فعلی بدون تغییر ادامه دارد). مناسب برای بستن موقت ثبت‌نام در زمان نگهداری یا بررسی سوءاستفاده.",
    defaultValue: true,
    public: true,
    parse: parseBooleanSetting,
    serialize: (value) => JSON.stringify(value),
  },
  {
    key: "site.announcement.banner",
    kind: "text",
    label: "نوار اعلان سراسری",
    description:
      "متن اعلان در بالای همه صفحه‌های عمومی نمایش داده می‌شود. متن به‌صورت خام رندر می‌شود (HTML اجرا نمی‌شود). خالی‌بودن = بدون اعلان.",
    defaultValue: "",
    public: true,
    maxLength: MAX_BANNER_LENGTH,
    parse: parseBannerSetting,
    serialize: (value) => JSON.stringify(value),
  },
] as const satisfies readonly SiteSettingDefinition[];

export type SiteSettingKey = (typeof SETTING_DEFINITIONS)[number]["key"];

const DEFINITIONS_BY_KEY = new Map<string, SiteSettingDefinition>(
  (SETTING_DEFINITIONS as readonly SiteSettingDefinition[]).map((definition) => [definition.key, definition]),
);

/** Parses a raw stored/loaded value for a known key, falling back to the default. */
export function parseStoredValue(key: string, raw: string | undefined): unknown {
  const definition = DEFINITIONS_BY_KEY.get(key);
  if (!definition) return undefined;
  if (raw === undefined) return definition.defaultValue;
  try {
    const parsed: unknown = JSON.parse(raw);
    return definition.parse(parsed);
  } catch (error) {
    // A corrupted row must never break the public site or the admin panel —
    // fall back to the default and log server-side.
    console.error(`[settings] invalid stored value for ${key}; falling back to default`, error instanceof Error ? error.name : "unknown");
    return definition.defaultValue;
  }
}

export interface SettingsViewItem {
  key: SiteSettingKey;
  kind: "boolean" | "text";
  label: string;
  description: string;
  value: boolean | string;
  updatedAt: string | null;
  updatedBy: number | null;
  maxLength?: number;
}

/** Staff view of every setting (defaults merged with stored rows). admin:settings:view. */
export async function getAdminSettings(actor: AuthorizedAdmin): Promise<SettingsViewItem[]> {
  assertCan(actor, "admin:settings:view");
  const rows = await getRepositories().settings.listAll();
  const storedByKey = new Map(rows.map((row) => [row.key, row]));
  return SETTING_DEFINITIONS.map((definition) => {
    const stored = storedByKey.get(definition.key);
    const value = parseStoredValue(definition.key, stored?.value) as boolean | string;
    return {
      key: definition.key as SiteSettingKey,
      kind: definition.kind,
      label: definition.label,
      description: definition.description,
      value,
      updatedAt: stored?.updatedAt ? stored.updatedAt.toISOString() : null,
      updatedBy: stored?.updatedBy ?? null,
      ...(definition.kind === "text" && "maxLength" in definition ? { maxLength: MAX_BANNER_LENGTH } : {}),
    };
  });
}

export interface UpdateSettingsOutcome {
  ok: boolean;
  changedKeys: SiteSettingKey[];
  message: string;
}

/**
 * Applies a partial update. Only keys present in `input` are touched; unknown
 * keys abort the whole update before any write. The write itself (or its
 * refusal) happens inside one repository transaction with an audit row.
 * Requires admin:settings:manage (super_admin).
 */
export async function updateSiteSettings(actor: AuthorizedAdmin, input: Record<string, unknown>): Promise<UpdateSettingsOutcome> {
  assertCan(actor, "admin:settings:manage");

  const entries: Array<{ key: string; value: string }> = [];
  for (const definition of SETTING_DEFINITIONS) {
    if (!(definition.key in input)) continue;
    let parsed: unknown;
    try {
      parsed = definition.parse(input[definition.key]);
    } catch (error) {
      if (error instanceof SettingsValidationError) {
        return { ok: false, changedKeys: [], message: error.message };
      }
      throw error;
    }
    entries.push({ key: definition.key, value: definition.serialize(parsed) });
  }

  const unknownKeys = Object.keys(input).filter((key) => !DEFINITIONS_BY_KEY.has(key));
  if (unknownKeys.length > 0) {
    return { ok: false, changedKeys: [], message: "تنظیم ناشناخته در ورودی وجود دارد؛ هیچ تغییری اعمال نشد." };
  }
  if (entries.length === 0) {
    return { ok: false, changedKeys: [], message: "مقداری برای تغییر ارسال نشده است." };
  }

  const { changedKeys } = await getRepositories().settings.applyChanges(actor.userId, entries);
  const keys = changedKeys as SiteSettingKey[];
  if (keys.length === 0) {
    return { ok: true, changedKeys: [], message: "مقدارها بدون تغییر بودند؛ چیزی ثبت نشد." };
  }
  return { ok: true, changedKeys: keys, message: `تنظیمات با موفقیت ذخیره شد (${keys.join(", ")}).` };
}

export interface PublicSiteSettings {
  registrationOpen: boolean;
  announcementBanner: string;
}

/**
 * Direct (uncached) read of the public subset — used by the registration gate
 * and as the implementation behind the cached public reader. Defaults win on
 * any storage problem; the public site never sees an error screen because of
 * this table.
 */
export async function readPublicSiteSettings(): Promise<PublicSiteSettings> {
  let rows: import("@/server/repositories/types").SiteSettingRecord[];
  try {
    rows = await getRepositories().settings.listAll();
  } catch (error) {
    console.error("[settings] public read failed; serving defaults", error instanceof Error ? error.name : "unknown");
    return { registrationOpen: true, announcementBanner: "" };
  }
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    registrationOpen: parseStoredValue("site.registration.open", byKey.get("site.registration.open")) as boolean,
    announcementBanner: parseStoredValue("site.announcement.banner", byKey.get("site.announcement.banner")) as string,
  };
}

/** Registration gate for /api/register and the register server action. */
export async function isRegistrationOpen(): Promise<boolean> {
  const { registrationOpen } = await readPublicSiteSettings();
  return registrationOpen;
}
