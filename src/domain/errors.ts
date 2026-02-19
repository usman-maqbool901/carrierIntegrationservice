/**
 * Re-export structured errors for domain layer.
 */
export {
  IntegrationError,
  type ErrorCode,
  type IntegrationErrorDetails,
  validationError,
  authError,
  rateLimitedError,
  timeoutError,
  parseError,
  upstreamError,
  carrierError,
  networkError,
} from '../errors/index.js';
