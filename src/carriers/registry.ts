/**
 * Carrier registry - register and resolve rate providers by carrier ID.
 */
import type { RateProvider } from './types.js';
import type { RateRequest, RateQuote } from '../domain/models.js';
import { validationError } from '../errors/index.js';

const providers = new Map<string, RateProvider>();

export function registerRateProvider(carrierId: string, provider: RateProvider): void {
  providers.set(carrierId, provider);
}

export function getRateProvider(carrierId: string): RateProvider | undefined {
  return providers.get(carrierId);
}

export async function rateShopWithCarrier(
  carrierId: string,
  request: RateRequest
): Promise<RateQuote[]> {
  const provider = getRateProvider(carrierId);
  if (!provider) {
    throw validationError(`Unknown carrier: ${carrierId}`, { details: { carrierId } });
  }
  return provider.rateShop(request);
}
