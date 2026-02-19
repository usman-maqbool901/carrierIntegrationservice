/**
 * Structured IntegrationError for all failure modes. No raw errors thrown to consumers.
 * Mapping: 401/403 -> AUTH, 429 -> RATE_LIMITED, 4xx -> CARRIER_ERROR, 5xx -> UPSTREAM_5XX,
 * timeout -> TIMEOUT, network -> NETWORK, parse/schema -> PARSE.
 */
export type ErrorCode =
  | 'VALIDATION'
  | 'AUTH'
  | 'RATE_LIMITED'
  | 'CARRIER_ERROR'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'PARSE'
  | 'UPSTREAM_5XX';

export interface IntegrationErrorDetails {
  code: ErrorCode;
  message: string;
  carrier?: string;
  operation?: string;
  httpStatus?: number;
  retryable: boolean;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class IntegrationError extends Error {
  readonly code: ErrorCode;
  readonly carrier?: string;
  readonly operation?: string;
  readonly httpStatus?: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
  readonly cause?: unknown;

  constructor(options: IntegrationErrorDetails) {
    super(options.message);
    this.name = 'IntegrationError';
    this.code = options.code;
    this.carrier = options.carrier;
    this.operation = options.operation;
    this.httpStatus = options.httpStatus;
    this.retryable = options.retryable;
    this.details = options.details;
    this.cause = options.cause;
    Object.setPrototypeOf(this, IntegrationError.prototype);
  }

  toJSON(): IntegrationErrorDetails {
    return {
      code: this.code,
      message: this.message,
      carrier: this.carrier,
      operation: this.operation,
      httpStatus: this.httpStatus,
      retryable: this.retryable,
      details: this.details,
      cause: this.cause,
    };
  }
}

function create(
  code: ErrorCode,
  message: string,
  opts: { retryable: boolean; carrier?: string; operation?: string; httpStatus?: number; details?: Record<string, unknown>; cause?: unknown }
): IntegrationError {
  return new IntegrationError({
    code,
    message,
    retryable: opts.retryable,
    carrier: opts.carrier,
    operation: opts.operation,
    httpStatus: opts.httpStatus,
    details: opts.details,
    cause: opts.cause,
  });
}

export function validationError(
  message: string,
  opts?: { details?: Record<string, unknown>; carrier?: string; operation?: string }
): IntegrationError {
  return create('VALIDATION', message, { retryable: false, ...opts });
}

export function authError(
  message: string,
  opts?: { httpStatus?: number; details?: Record<string, unknown>; carrier?: string; operation?: string }
): IntegrationError {
  return create('AUTH', message, { retryable: false, ...opts });
}

export function rateLimitedError(
  message: string,
  opts?: { httpStatus?: number; details?: Record<string, unknown>; carrier?: string; operation?: string }
): IntegrationError {
  return create('RATE_LIMITED', message, { retryable: true, httpStatus: 429, ...opts });
}

export function timeoutError(
  message: string,
  opts?: { carrier?: string; operation?: string; cause?: unknown }
): IntegrationError {
  return create('TIMEOUT', message, { retryable: true, ...opts });
}

export function parseError(
  message: string,
  opts?: { details?: Record<string, unknown>; carrier?: string; operation?: string; cause?: unknown }
): IntegrationError {
  return create('PARSE', message, { retryable: false, ...opts });
}

export function upstreamError(
  message: string,
  opts?: { httpStatus?: number; details?: Record<string, unknown>; carrier?: string; operation?: string }
): IntegrationError {
  return create('UPSTREAM_5XX', message, { retryable: true, ...opts });
}

export function carrierError(
  message: string,
  opts?: { httpStatus?: number; details?: Record<string, unknown>; carrier?: string; operation?: string }
): IntegrationError {
  return create('CARRIER_ERROR', message, { retryable: false, ...opts });
}

export function networkError(
  message: string,
  opts?: { carrier?: string; operation?: string; cause?: unknown }
): IntegrationError {
  return create('NETWORK', message, { retryable: true, ...opts });
}
