/**
 * Carrier adapter and provider interfaces. Extensible for multiple carriers and operations.
 */
import type { RateRequest, RateQuote } from '../domain/models.js';

export interface RateProvider {
  rateShop(req: RateRequest): Promise<RateQuote[]>;
}

/** Optional scaffolding for future operations */
export interface LabelProvider {
  // createLabel(...): Promise<...>;
}

export interface TrackingProvider {
  // track(...): Promise<...>;
}

export interface CarrierAdapter {
  id: string;
  rateProvider?: RateProvider;
}
