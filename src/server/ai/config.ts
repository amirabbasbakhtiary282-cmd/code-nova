// Nova AI runtime configuration — read from the environment, never from the
// client. When no external provider is configured, the internal rule-based
// engine is the only engine and the product MUST NOT imply otherwise.
//
// Provider selection is data, not code: `NOVA_AI_PROVIDER` names the preferred
// external family (openai | anthropic | generic), `NOVA_AI_ENABLED` is the
// master switch, and `NOVA_AI_DISABLED_PROVIDERS` (comma-separated kinds) can
// turn individual providers off without touching engine logic. The internal
// engine is never disabled by these flags — it is the guaranteed fallback.

export type NovaProviderKind = "internal" | "openai" | "anthropic" | "generic";

export interface NovaConfig {
  /** Resolved provider kind in use. */
  provider: NovaProviderKind;
  /** Human-readable model label reported in responses. */
  modelLabel: string;
  /** Whether an external (networked) provider is actually wired up. */
  externalEnabled: boolean;
  /** Master switch for Nova AI external calls (default on). */
  enabled: boolean;
  /** Provider kinds explicitly disabled via NOVA_AI_DISABLED_PROVIDERS. */
  disabledProviders: NovaProviderKind[];
  /** Whether the external call is allowed to fall back to internal on error. */
  fallbackToInternal: boolean;
  /** Bounded external call timeout in ms (default 15s). */
  timeoutMs: number;
  /** Per-user daily request quota (hard cap). */
  dailyQuota: number;
  /** Per-user per-minute rate limit. */
  perMinuteLimit: number;
  /** Max chars accepted per request message. */
  maxMessageLength: number;
}

const PROVIDER_KINDS: readonly NovaProviderKind[] = ["internal", "openai", "anthropic", "generic"];

/** Read the environment fresh on every call so tests / key rotation see it. */
function readEnv() {
  return {
    providerEnv: (process.env.NOVA_AI_PROVIDER ?? "internal").toLowerCase().trim(),
    apiKey: process.env.NOVA_AI_API_KEY ?? "",
    baseUrl: process.env.NOVA_AI_BASE_URL ?? "",
    model: process.env.NOVA_AI_MODEL ?? "",
  };
}

function parseDisabledProviders(raw: string | undefined): NovaProviderKind[] {
  return (raw ?? "")
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter((part): part is NovaProviderKind => (PROVIDER_KINDS as readonly string[]).includes(part));
}

export function isNovaEnabled(): boolean {
  return (process.env.NOVA_AI_ENABLED ?? "true").toLowerCase() !== "false";
}

export function getDisabledProviders(): NovaProviderKind[] {
  return parseDisabledProviders(process.env.NOVA_AI_DISABLED_PROVIDERS);
}

function resolveProvider(): { kind: NovaProviderKind; externalEnabled: boolean } {
  const { providerEnv, apiKey, baseUrl } = readEnv();
  if (providerEnv === "openai" || providerEnv === "anthropic" || providerEnv === "generic") {
    // A networked provider is only "enabled" when the master switch is on,
    // the kind is not explicitly disabled, and BOTH a key and (for generic)
    // a base URL are present. Without them we silently use the internal engine.
    const keyed = apiKey.length > 0;
    const urlOk = providerEnv === "generic" ? baseUrl.length > 0 : true;
    const disabled = getDisabledProviders().includes(providerEnv as NovaProviderKind);
    return {
      kind: providerEnv as NovaProviderKind,
      externalEnabled: isNovaEnabled() && !disabled && keyed && urlOk,
    };
  }
  return { kind: "internal", externalEnabled: false };
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw ?? "");
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export function getNovaConfig(): NovaConfig {
  const { kind, externalEnabled } = resolveProvider();
  const { model } = readEnv();
  return {
    provider: kind,
    modelLabel: externalEnabled ? model || kind : "codenova-internal",
    externalEnabled,
    enabled: isNovaEnabled(),
    disabledProviders: getDisabledProviders(),
    fallbackToInternal: (process.env.NOVA_AI_FALLBACK ?? "true").toLowerCase() !== "false",
    timeoutMs: positiveInt(process.env.NOVA_AI_TIMEOUT_MS, 15_000),
    dailyQuota: positiveInt(process.env.NOVA_AI_DAILY_QUOTA, 60),
    perMinuteLimit: positiveInt(process.env.NOVA_AI_PER_MINUTE, 12),
    maxMessageLength: positiveInt(process.env.NOVA_AI_MAX_MESSAGE, 4000),
  };
}

/** True only when a real external model is configured and keyed. */
export function isExternalProviderEnabled(): boolean {
  return getNovaConfig().externalEnabled;
}
