/**
 * Integration tests for UpsRateProvider with stubbed HTTP. No real network calls.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { RateRequest } from '../../src/domain/models.js';
import { UpsRateProvider } from '../../src/carriers/ups/upsRateProvider.js';
import { FakeHttpClient } from '../helpers/FakeHttpClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, '../fixtures');

function loadJson(name: string): unknown {
  return JSON.parse(readFileSync(path.join(fixturesDir, name), 'utf-8'));
}

const validRateRequest: RateRequest = {
  shipFrom: {
    countryCode: 'US',
    postalCode: '21093',
    city: 'Timonium',
    stateProvinceCode: 'MD',
  },
  shipTo: {
    countryCode: 'US',
    postalCode: '30005',
    city: 'Alpharetta',
    stateProvinceCode: 'GA',
  },
  packages: [
    {
      weight: { value: 1, unit: 'LB' },
      dimensions: { length: 5, width: 5, height: 5, unit: 'IN' },
    },
  ],
};

const upsConfig = {
  clientId: 'test_client',
  clientSecret: 'test_secret',
  baseUrl: 'https://wwwcie.ups.com',
  oauthPath: '/security/v1/oauth/token',
  ratingPath: '/api/rating/v2409',
  ratingVersion: 'v2409',
  timeoutMs: 5000,
};

describe('UpsRateProvider integration', () => {
  describe('1) Happy path (SHOP)', () => {
    it('returns normalized RateQuote[] and fetches token once', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const ratePayload = loadJson('ups-rate-response-200-shop.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 200, data: ratePayload },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      const quotes = await provider.rateShop(validRateRequest);

      expect(quotes.length).toBeGreaterThan(1);
      expect(quotes.map((q) => q.carrier)).toEqual(quotes.map(() => 'ups'));
      expect(quotes.map((q) => q.serviceCode)).toContain('03');
      expect(quotes.map((q) => q.serviceCode)).toContain('07');
      expect(quotes[0]).toMatchObject({
        carrier: 'ups',
        serviceCode: '03',
        serviceName: 'Ground',
        totalCharge: { amount: '12.50', currency: 'USD' },
      });
      const requests = http.getRequests();
      expect(requests.length).toBe(2);
      expect(requests[0]?.url).toContain('oauth/token');
      expect(requests[1]?.url).toContain('Shop');
      expect(requests[1]?.body).toBeDefined();
      const body = requests[1]?.body as { RateRequest?: { Shipment?: unknown } };
      expect(body?.RateRequest?.Shipment).toBeDefined();
    });
  });

  describe('2) Happy path (service specified)', () => {
    it('builds request with Rate option when serviceLevel provided', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const ratePayload = loadJson('ups-rate-response-200-shop.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 200, data: ratePayload },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);
      const reqWithService: RateRequest = { ...validRateRequest, serviceLevel: '03' };

      const quotes = await provider.rateShop(reqWithService);

      const requests = http.getRequests();
      expect(requests[1]?.url).toContain('Rate');
      expect(quotes.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('3) Token reuse', () => {
    it('calls token endpoint once and rating twice when rateShop called twice', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const ratePayload = loadJson('ups-rate-response-200-shop.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 200, data: ratePayload },
        { status: 200, data: ratePayload },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      await provider.rateShop(validRateRequest);
      await provider.rateShop(validRateRequest);

      const requests = http.getRequests();
      expect(requests.filter((r) => r.url.includes('oauth/token'))).toHaveLength(1);
      expect(requests.filter((r) => r.url.includes('rating'))).toHaveLength(2);
    });
  });

  describe('4) Token refresh', () => {
    it('refetches token when expired (second rateShop sees expired token)', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const shortLived = { ...(tokenPayload as object), expires_in: 0 };
      const ratePayload = loadJson('ups-rate-response-200-shop.json');
      const http = new FakeHttpClient([
        { status: 200, data: shortLived },
        { status: 200, data: ratePayload },
        { status: 200, data: tokenPayload },
        { status: 200, data: ratePayload },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      await provider.rateShop(validRateRequest);
      const quotes = await provider.rateShop(validRateRequest);

      expect(quotes.length).toBeGreaterThan(0);
      const requests = http.getRequests();
      expect(requests.filter((r) => r.url.includes('oauth/token'))).toHaveLength(2);
    });
  });

  describe('5) 401 from rating triggers refresh + retry once', () => {
    it('succeeds after one retry when first rating returns 401', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const ratePayload = loadJson('ups-rate-response-200-shop.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 401, data: {} },
        { status: 200, data: tokenPayload },
        { status: 200, data: ratePayload },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      const quotes = await provider.rateShop(validRateRequest);

      expect(quotes.length).toBeGreaterThan(0);
      const requests = http.getRequests();
      expect(requests.filter((r) => r.url.includes('oauth/token'))).toHaveLength(2);
      expect(requests.filter((r) => r.url.includes('rating'))).toHaveLength(2);
    });
  });

  describe('6) 429 rate limit', () => {
    it('throws IntegrationError RATE_LIMITED, retryable true', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 429, data: {} },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      await expect(provider.rateShop(validRateRequest)).rejects.toMatchObject({
        code: 'RATE_LIMITED',
        retryable: true,
        httpStatus: 429,
      });
    });
  });

  describe('7) 500 upstream', () => {
    it('throws IntegrationError UPSTREAM_5XX, retryable true', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 500, data: { message: 'Internal Server Error' } },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      await expect(provider.rateShop(validRateRequest)).rejects.toMatchObject({
        code: 'UPSTREAM_5XX',
        retryable: true,
        httpStatus: 500,
      });
    });
  });

  describe('8) Malformed JSON / schema mismatch', () => {
    it('throws IntegrationError PARSE when response is 200 but invalid body', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { status: 200, data: { notARateResponse: true } },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      await expect(provider.rateShop(validRateRequest)).rejects.toMatchObject({
        code: 'PARSE',
      });
    });
  });

  describe('9) Timeout', () => {
    it('throws IntegrationError TIMEOUT when HttpClient rejects with AbortError', async () => {
      const tokenPayload = loadJson('oauth-token-200.json');
      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';
      const http = new FakeHttpClient([
        { status: 200, data: tokenPayload },
        { reject: abortErr },
      ]);
      const provider = new UpsRateProvider(http, upsConfig);

      await expect(provider.rateShop(validRateRequest)).rejects.toMatchObject({
        code: 'TIMEOUT',
        retryable: true,
      });
    });
  });
});
