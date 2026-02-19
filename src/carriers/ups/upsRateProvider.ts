/**
 * UPS Rate provider: rateShop with validation, token, request build, call, parse, normalize. Retry-on-401 once.
 */
import type { RateProvider } from '../types.js';
import type { RateRequest, RateQuote } from '../../domain/models.js';
import { rateRequestSchema } from '../../domain/schemas.js';
import type { HttpClient } from '../../http/httpClient.js';
import type { UpsConfig } from './upsConfig.js';
import { TokenManager } from './tokenManager.js';
import { UpsAuthClient } from './upsAuthClient.js';
import { mapRateRequestToUps, mapUpsResponseToQuotes } from './upsMappers.js';
import {
  IntegrationError,
  validationError,
  authError,
  rateLimitedError,
  carrierError,
  upstreamError,
  parseError,
  timeoutError,
} from '../../errors/index.js';

const CARRIER_ID = 'ups';
const OPERATION = 'rate';

function sortQuotesByAmount(quotes: RateQuote[]): RateQuote[] {
  return [...quotes].sort((a, b) => {
    const amtA = Number(a.totalCharge.amount);
    const amtB = Number(b.totalCharge.amount);
    return amtA - amtB;
  });
}

export class UpsRateProvider implements RateProvider {
  private readonly tokenManager: TokenManager;
  private readonly authClient: UpsAuthClient;

  constructor(
    private readonly http: HttpClient,
    private readonly config: UpsConfig
  ) {
    this.authClient = new UpsAuthClient(http, config);
    this.tokenManager = new TokenManager(this.authClient);
  }

  async rateShop(req: RateRequest): Promise<RateQuote[]> {
    const parsed = rateRequestSchema.safeParse(req);
    if (!parsed.success) {
      throw validationError('Invalid rate request', {
        carrier: CARRIER_ID,
        operation: OPERATION,
        details: { zod: parsed.error.flatten() },
      });
    }

    const validReq = parsed.data as RateRequest;
    const requestOption = validReq.serviceLevel ? 'Rate' : 'Shop';
    const body = mapRateRequestToUps(validReq, this.config.shipperNumber);
    const ratingUrl = `${this.config.baseUrl.replace(/\/$/, '')}${this.config.ratingPath.startsWith('/') ? '' : '/'}${this.config.ratingPath}/${requestOption}`;

    const token = await this.tokenManager.getValidToken();

    const doRequest = async (bearerToken: string): Promise<RateQuote[]> => {
      const res = await this.http.request<unknown>({
        url: ratingUrl,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body as unknown as Record<string, unknown>,
        timeoutMs: this.config.timeoutMs,
      });

      if (res.status === 200) {
        const quotes = mapUpsResponseToQuotes(res.data, CARRIER_ID);
        if (quotes.length === 0 && res.data !== null && typeof res.data === 'object') {
          throw parseError('UPS response had no valid RatedShipment data', {
            carrier: CARRIER_ID,
            operation: OPERATION,
            details: { raw: res.data },
          });
        }
        return sortQuotesByAmount(quotes);
      }

      if (res.status === 401) {
        throw authError('Unauthorized', {
          carrier: CARRIER_ID,
          operation: OPERATION,
          httpStatus: 401,
        });
      }

      if (res.status === 429) {
        throw rateLimitedError('Rate limit exceeded', {
          carrier: CARRIER_ID,
          operation: OPERATION,
          httpStatus: 429,
          details: typeof res.data === 'object' ? (res.data as Record<string, unknown>) : undefined,
        });
      }

      if (res.status >= 500) {
        throw upstreamError(`UPS server error: ${res.status}`, {
          carrier: CARRIER_ID,
          operation: OPERATION,
          httpStatus: res.status,
          details: typeof res.data === 'object' ? (res.data as Record<string, unknown>) : undefined,
        });
      }

      throw carrierError(`UPS client error: ${res.status}`, {
        carrier: CARRIER_ID,
        operation: OPERATION,
        httpStatus: res.status,
        details: typeof res.data === 'object' ? (res.data as Record<string, unknown>) : undefined,
      });
    };

    try {
      return await doRequest(token);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw timeoutError('Request timed out', { carrier: CARRIER_ID, operation: OPERATION, cause: err });
      }
      if (err instanceof IntegrationError && err.code === 'AUTH' && err.httpStatus === 401) {
        this.tokenManager.clear();
        const newToken = await this.tokenManager.getValidToken();
        return await doRequest(newToken);
      }
      throw err;
    }
  }
}

/** Factory: create UPS rate provider for registry or direct use. */
export function createUpsRateProvider(
  http: HttpClient,
  config: UpsConfig
): UpsRateProvider {
  return new UpsRateProvider(http, config);
}
