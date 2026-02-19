/**
 * Carrier-agnostic domain types. No UPS or carrier-specific shapes leak here.
 */

export type WeightUnit = 'LB' | 'KG';
export type DimensionUnit = 'IN' | 'CM';

export interface Weight {
  value: number;
  unit: WeightUnit;
}

export interface Dimensions {
  length: number;
  width: number;
  height: number;
  unit: DimensionUnit;
}

export interface Address {
  countryCode: string;
  postalCode: string;
  city: string;
  stateProvinceCode?: string;
  address1?: string;
  address2?: string;
  residential?: boolean;
}

export interface Package {
  weight: Weight;
  dimensions?: Dimensions;
  packagingType?: string;
}

export interface RateRequest {
  shipFrom: Address;
  shipTo: Address;
  packages: Package[];
  serviceLevel?: string;
  shipDate?: string;
}

export interface TotalCharge {
  amount: string | number;
  currency: string;
}

export interface DeliveryEstimate {
  deliveryDate?: string;
  deliveryDays?: number;
}

export interface RateQuote {
  carrier: string;
  serviceCode: string;
  serviceName: string;
  totalCharge: TotalCharge;
  deliveryEstimate?: DeliveryEstimate;
  meta?: Record<string, unknown>;
}
