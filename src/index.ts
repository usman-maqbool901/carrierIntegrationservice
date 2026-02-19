/**
 * Public API for Carrier Integration Service.
 */
export { registerRateProvider, getRateProvider, rateShopWithCarrier } from './carriers/registry.js';
export type { RateProvider, CarrierAdapter } from './carriers/types.js';
export { createUpsRateProvider } from './carriers/ups/upsRateProvider.js';
export type { RateRequest, RateQuote, Address, Package } from './domain/models.js';
export { rateRequestSchema, validateRateRequest } from './domain/schemas.js';
export {
  IntegrationError,
  validationError,
  authError,
  rateLimitedError,
  timeoutError,
  parseError,
  upstreamError,
  carrierError,
  networkError,
} from './errors/index.js';
export type { ErrorCode, IntegrationErrorDetails } from './errors/index.js';
export type { HttpClient, HttpRequestOptions, HttpResponse } from './http/httpClient.js';
export { FetchHttpClient } from './http/fetchHttpClient.js';
export { getUpsConfigFromEnv, loadConfig } from './config/index.js';
export type { EnvConfig } from './config/index.js';
