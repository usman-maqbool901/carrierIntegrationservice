/**
 * Domain <-> UPS mapping (pure functions). No UPS types escape this module.
 */
import type { Address, Package, RateRequest, RateQuote } from '../../domain/models.js';
import { upsRateResponseSchema } from './upsSchemas.js';

/** UPS API address shape (internal to this file) */
interface UpsAddress {
  AddressLine?: string[];
  City: string;
  StateProvinceCode?: string;
  PostalCode: string;
  CountryCode: string;
  ResidentialAddressIndicator?: string;
}

/** UPS API package shape */
interface UpsPackage {
  PackagingType: { Code: string; Description?: string };
  Dimensions: {
    UnitOfMeasurement: { Code: string; Description?: string };
    Length: string;
    Width: string;
    Height: string;
  };
  PackageWeight: {
    UnitOfMeasurement: { Code: string; Description?: string };
    Weight: string;
  };
}

/** Minimal UPS Rate request body we build */
export interface UpsRateRequestBody {
  RateRequest: {
    Request?: { TransactionReference?: { CustomerContext?: string } };
    Shipment: {
      Shipper: { Name: string; Address: UpsAddress; ShipperNumber?: string };
      ShipTo: { Name: string; Address: UpsAddress };
      ShipFrom: { Name: string; Address: UpsAddress };
      PaymentDetails: {
        ShipmentCharge: Array<{
          Type: string;
          BillShipper: { AccountNumber: string };
        }>;
      };
      Service?: { Code: string; Description?: string };
      NumOfPieces: string;
      Package: UpsPackage | UpsPackage[];
    };
  };
}

function mapAddressToUps(addr: Address, name: string): { Name: string; Address: UpsAddress } {
  const lines: string[] = [];
  if (addr.address1) lines.push(addr.address1);
  if (addr.address2) lines.push(addr.address2);
  const out: UpsAddress = {
    City: addr.city,
    StateProvinceCode: addr.stateProvinceCode,
    PostalCode: addr.postalCode,
    CountryCode: addr.countryCode,
  };
  if (lines.length) out.AddressLine = lines;
  if (addr.residential) out.ResidentialAddressIndicator = 'Y';
  return { Name: name, Address: out };
}

function mapPackageToUps(pkg: Package): UpsPackage {
  const dims = pkg.dimensions;
  const length = dims ? String(dims.length) : '0';
  const width = dims ? String(dims.width) : '0';
  const height = dims ? String(dims.height) : '0';
  const dimCode = dims?.unit === 'CM' ? 'CM' : 'IN';
  const weightCode = pkg.weight.unit === 'KG' ? 'KGS' : 'LBS';
  return {
    PackagingType: { Code: '02', Description: 'Package' },
    Dimensions: {
      UnitOfMeasurement: { Code: dimCode, Description: dimCode === 'IN' ? 'Inches' : 'Centimeters' },
      Length: length,
      Width: width,
      Height: height,
    },
    PackageWeight: {
      UnitOfMeasurement: { Code: weightCode, Description: weightCode === 'LBS' ? 'Pounds' : 'Kilograms' },
      Weight: String(pkg.weight.value),
    },
  };
}

/** Map domain RateRequest to UPS Rating API request body. */
export function mapRateRequestToUps(req: RateRequest, shipperNumber?: string): UpsRateRequestBody {
  const shipperName = 'Shipper';
  const shipFrom = mapAddressToUps(req.shipFrom, shipperName);

  const packages = req.packages.map(mapPackageToUps);
  const singlePackage = packages.length === 1 ? packages[0]! : packages;

  const shipment: UpsRateRequestBody['RateRequest']['Shipment'] = {
    Shipper: {
      Name: shipFrom.Name,
      Address: shipFrom.Address,
      ...(shipperNumber ? { ShipperNumber: shipperNumber } : {}),
    },
    ShipTo: mapAddressToUps(req.shipTo, 'Ship To'),
    ShipFrom: mapAddressToUps(req.shipFrom, 'Ship From'),
    PaymentDetails: {
      ShipmentCharge: [{ Type: '01', BillShipper: { AccountNumber: shipperNumber ?? '' } }],
    },
    NumOfPieces: String(req.packages.length),
    Package: singlePackage,
  };

  if (req.serviceLevel) {
    shipment.Service = { Code: req.serviceLevel, Description: req.serviceLevel };
  }

  return {
    RateRequest: {
      Request: { TransactionReference: { CustomerContext: 'rate-request' } },
      Shipment: shipment,
    },
  };
}

/** Map UPS Rating API response (validated shape) to domain RateQuote[]. */
export function mapUpsResponseToQuotes(raw: unknown, carrierId: string): RateQuote[] {
  const parsed = upsRateResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return [];
  }

  const ratedShipments = parsed.data?.RateResponse?.RatedShipment ?? [];
  const quotes: RateQuote[] = [];

  for (const s of ratedShipments) {
    const service = s.Service;
    const totalCharge = s.TotalCharge;
    if (!service?.Code) continue;
    const amount = totalCharge?.MonetaryValue ?? '0';
    const currency = totalCharge?.CurrencyCode ?? 'USD';
    const deliveryEstimate = s.TimeInTransit?.ServiceSummary?.[0]?.EstimatedArrival
      ? {
          deliveryDate: s.TimeInTransit.ServiceSummary[0].EstimatedArrival.Date,
          deliveryDays: undefined as number | undefined,
        }
      : undefined;

    quotes.push({
      carrier: carrierId,
      serviceCode: service.Code,
      serviceName: service.Description ?? service.Code,
      totalCharge: { amount, currency },
      deliveryEstimate,
      meta: {},
    });
  }

  return quotes;
}
