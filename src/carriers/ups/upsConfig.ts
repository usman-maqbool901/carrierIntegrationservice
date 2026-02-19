/**
 * UPS configuration. Either from environment (getUpsConfigFromEnv) or injected for tests.
 */
export interface UpsConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  oauthPath: string;
  ratingPath: string;
  ratingVersion: string;
  timeoutMs: number;
  shipperNumber?: string;
}
