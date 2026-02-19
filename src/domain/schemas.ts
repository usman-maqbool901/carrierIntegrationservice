/**
 * Zod schemas for domain models. Validate all inbound requests before carrier calls.
 */
import { z } from 'zod';
import type { RateRequest } from './models.js';

export const weightUnitSchema = z.enum(['LB', 'KG']);
export const dimensionUnitSchema = z.enum(['IN', 'CM']);

export const weightSchema = z.object({
  value: z.number().positive('Weight must be positive'),
  unit: weightUnitSchema,
});

export const dimensionsSchema = z.object({
  length: z.number().positive('Dimensions must be positive'),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: dimensionUnitSchema,
});

export const addressSchema = z.object({
  countryCode: z.string().length(2, 'countryCode must be ISO2 (2 chars)'),
  postalCode: z.string().min(1, 'postalCode is required'),
  city: z.string().min(1, 'city is required'),
  stateProvinceCode: z.string().optional(),
  address1: z.string().optional(),
  address2: z.string().optional(),
  residential: z.boolean().optional(),
});

export const packageSchema = z.object({
  weight: weightSchema,
  dimensions: dimensionsSchema.optional(),
  packagingType: z.string().optional(),
});

export const rateRequestSchema = z.object({
  shipFrom: addressSchema,
  shipTo: addressSchema,
  packages: z.array(packageSchema).min(1, 'At least one package is required'),
  serviceLevel: z.string().optional(),
  shipDate: z.string().optional(),
});

export const totalChargeSchema = z.object({
  amount: z.union([z.number(), z.string()]),
  currency: z.string().min(1),
});

export const deliveryEstimateSchema = z.object({
  deliveryDate: z.string().optional(),
  deliveryDays: z.number().int().nonnegative().optional(),
});

export const rateQuoteSchema = z.object({
  carrier: z.string(),
  serviceCode: z.string(),
  serviceName: z.string(),
  totalCharge: totalChargeSchema,
  deliveryEstimate: deliveryEstimateSchema.optional(),
  meta: z.record(z.unknown()).optional(),
});

export type AddressInput = z.infer<typeof addressSchema>;
export type PackageInput = z.infer<typeof packageSchema>;
export type RateRequestInput = z.infer<typeof rateRequestSchema>;
export type RateQuoteOutput = z.infer<typeof rateQuoteSchema>;

/**
 * Validate unknown input as RateRequest. Throws ZodError on failure.
 * Use before any carrier call.
 */
export function validateRateRequest(input: unknown): RateRequest {
  return rateRequestSchema.parse(input) as RateRequest;
}
