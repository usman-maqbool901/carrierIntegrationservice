/**
 * Environment configuration. All secrets and env-specific values from env; validated with Zod.
 * Fail fast at startup if required vars missing.
 */
import { z } from 'zod';

const envSchema = z.object({
  UPS_CLIENT_ID: z.string().min(1, 'UPS_CLIENT_ID is required'),
  UPS_CLIENT_SECRET: z.string().min(1, 'UPS_CLIENT_SECRET is required'),
  UPS_BASE_URL: z.string().url().or(z.literal('')),
  UPS_OAUTH_PATH: z.string().optional(),
  UPS_RATING_PATH: z.string().optional(),
  UPS_RATING_API_VERSION: z.string().optional(),
  HTTP_TIMEOUT_MS: z.string().optional(),
  UPS_SHIPPER_NUMBER: z.string().optional(),
});

const defaultOauthPath = '/security/v1/oauth/token';
const defaultRatingVersion = 'v2409';

export type EnvConfig = z.infer<typeof envSchema> & {
  resolved: {
    upsBaseUrl: string;
    upsOauthPath: string;
    upsRatingPath: string;
    upsRatingVersion: string;
    httpTimeoutMs: number;
    upsShipperNumber?: string;
  };
};

function parseEnv(): EnvConfig {
  const raw = {
    UPS_CLIENT_ID: process.env.UPS_CLIENT_ID ?? '',
    UPS_CLIENT_SECRET: process.env.UPS_CLIENT_SECRET ?? '',
    UPS_BASE_URL: process.env.UPS_BASE_URL ?? '',
    UPS_OAUTH_PATH: process.env.UPS_OAUTH_PATH,
    UPS_RATING_PATH: process.env.UPS_RATING_PATH,
    UPS_RATING_API_VERSION: process.env.UPS_RATING_API_VERSION,
    HTTP_TIMEOUT_MS: process.env.HTTP_TIMEOUT_MS,
    UPS_SHIPPER_NUMBER: process.env.UPS_SHIPPER_NUMBER,
  };

  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
    throw new Error(`Invalid configuration: ${msg}`);
  }

  const p = parsed.data;
  const baseUrl = p.UPS_BASE_URL || 'https://wwwcie.ups.com';
  const ratingVersion = p.UPS_RATING_API_VERSION ?? defaultRatingVersion;

  return {
    ...p,
    resolved: {
      upsBaseUrl: baseUrl.replace(/\/$/, ''),
      upsOauthPath: p.UPS_OAUTH_PATH ?? defaultOauthPath,
      upsRatingPath: p.UPS_RATING_PATH ?? `/api/rating/${ratingVersion}`,
      upsRatingVersion: ratingVersion,
      httpTimeoutMs: p.HTTP_TIMEOUT_MS ? parseInt(p.HTTP_TIMEOUT_MS, 10) : 8000,
      upsShipperNumber: p.UPS_SHIPPER_NUMBER || undefined,
    },
  };
}

let cached: EnvConfig | null = null;

/**
 * Load and validate config from environment. Cached after first call.
 * Throws if required vars are missing (use in app bootstrap; tests can inject config instead).
 */
export function loadConfig(): EnvConfig {
  if (!cached) {
    cached = parseEnv();
  }
  return cached;
}

/**
 * Build UPS-specific config from env config. Used by UpsAuthClient and UpsRateProvider.
 */
export function getUpsConfigFromEnv(): {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  oauthPath: string;
  ratingPath: string;
  ratingVersion: string;
  timeoutMs: number;
  shipperNumber?: string;
} {
  const c = loadConfig();
  return {
    clientId: c.UPS_CLIENT_ID,
    clientSecret: c.UPS_CLIENT_SECRET,
    baseUrl: c.resolved.upsBaseUrl,
    oauthPath: c.resolved.upsOauthPath,
    ratingPath: c.resolved.upsRatingPath,
    ratingVersion: c.resolved.upsRatingVersion,
    timeoutMs: c.resolved.httpTimeoutMs,
    shipperNumber: c.resolved.upsShipperNumber,
  };
}
