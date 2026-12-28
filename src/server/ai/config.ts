// Nova AI runtime configuration — read from the environment, never from the
// client. When no external provider is configured, the internal rule-based
// engine is the only engine and the product MUST NOT imply otherwise.

export type NovaProviderKind = "internal" | "openai" | "anthropic" | "generic";

export interface NovaConfig {
  /** Resolved provider kind in use. */
  provider: NovaProviderKind;
  /** Human-readable model label reported in responses. */
  modelLabel: string;
  /** Whether an external (networked) provider is actually wired up. */
  externalEnabled: boolean;
  /** Whether the external call is allowed to fall back to internal on error. */
  fallbackToInternal: boolean;
  /** Per-user daily request quota (hard cap). */
  dailyQuota: number;
  /** Per-user per-minute rate limit. */
  perMinuteLimit: number;
  /** Max chars accepted per request message. */
  maxMessageLength: number;
}

/** Read the environment fresh on every call so tests / key rotation see it. */
function readEnv() {
  return {
    providerEnv: (process.env.NOVA_AI_PROVIDER ?? "internal").toLowerCase().trim(),
    apiKey: process.env.NOVA_AI_API_KEY ?? "",
    baseUrl: process.env.NOVA_AI_BASE_URL ?? "",
    model: process.env.NOVA_AI_MODEL ?? "",
  };
}

function resolveProvider(): { kind: NovaProviderKind; externalEnabled: boolean } {
  const { providerEnv, apiKey, baseUrl } = readEnv();
  if (providerEnv === "openai" || providerEnv === "anthropic" || providerEnv === "generic") {
    // A networked provider is only "enabled" when BOTH a key and (for generic)
    // a base URL are present. Without them we silently use the internal engine.
    const keyed = apiKey.length > 0;
    const urlOk = providerEnv === "generic" ? baseUrl.length > 0 : true;
    return { kind: providerEnv as NovaProviderKind, externalEnabled: keyed && urlOk };
  }
  return { kind: "internal", externalEnabled: false };
}

export function getNovaConfig(): NovaConfig {
  const { kind, externalEnabled } = resolveProvider();
  const { model } = readEnv();
  return {
    provider: kind,
    modelLabel: externalEnabled ? model || kind : "codenova-internal",
    externalEnabled,
    fallbackToInternal: (process.env.NOVA_AI_FALLBACK ?? "true").toLowerCase() !== "false",
    dailyQuota: Number(process.env.NOVA_AI_DAILY_QUOTA ?? "60"),
    perMinuteLimit: Number(process.env.NOVA_AI_PER_MINUTE ?? "12"),
    maxMessageLength: Number(process.env.NOVA_AI_MAX_MESSAGE ?? "4000"),
  };
}

/** True only when a real external model is configured and keyed. */
export function isExternalProviderEnabled(): boolean {
  return getNovaConfig().externalEnabled;
}
