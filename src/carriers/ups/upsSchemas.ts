/**
 * Minimal UPS request/response Zod schemas for fields we use. Validate parsed responses before mapping.
 */
import { z } from 'zod';

export const upsTokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(),
});

/** UPS Rating API response: we only validate the parts we map to RateQuote */
const upsServiceSchema = z.object({
  Code: z.string(),
  Description: z.string().optional(),
});

const upsTotalChargeSchema = z.object({
  CurrencyCode: z.string(),
  MonetaryValue: z.string(),
});

const upsRatedShipmentSchema = z.object({
  Service: upsServiceSchema,
  TotalCharge: upsTotalChargeSchema.optional(),
  TimeInTransit: z
    .object({
      ServiceSummary: z
        .array(
          z.object({
            EstimatedArrival: z
              .object({
                Date: z.string().optional(),
                Time: z.string().optional(),
              })
              .optional(),
          })
        )
        .optional(),
    })
    .optional(),
});

export const upsRateResponseSchema = z.object({
  RateResponse: z
    .object({
      RatedShipment: z.array(upsRatedShipmentSchema).optional(),
    })
    .optional(),
});
