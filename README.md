# Carrier Integration Service

A TypeScript backend module that wraps the UPS Rating API to provide **rate shopping** with OAuth 2.0 client-credentials, carrier-agnostic domain types, and an extensible design for adding more carriers (FedEx, USPS, DHL) and operations (labels, tracking).

## Design decisions

- **Domain vs carrier boundary**  
  Callers use only internal types: `RateRequest`, `RateQuote`, `Address`, `Package`. UPS (or any carrier) request/response shapes never leave their adapter modules. All carrier-specific mapping lives in `carriers/ups/` (e.g. `upsMappers.ts`, `upsSchemas.ts`).

- **Extensibility**  
  - **New carrier:** Implement the `RateProvider` interface in a new folder (e.g. `carriers/fedex/`), register with `registerRateProvider('fedex', provider)`. No changes to UPS or the registry contract.  
  - **New UPS operation:** Add a new provider (e.g. `UpsLabelProvider`) and register it; existing rate and auth code stay unchanged.  
  - **Carrier registry** holds only `RateProvider` instances; optional `LabelProvider` / `TrackingProvider` scaffolding is in place for future use.

- **Auth**  
  UPS OAuth 2.0 client-credentials: token is fetched via injectable `HttpClient`, validated with Zod, and cached in `TokenManager` with a 30s safety window before expiry. `inFlightRefreshPromise` ensures concurrent callers share one refresh (no stampede). On 401 from the Rating API, the provider clears the cache, refreshes once, and retries the rating call once.

- **Errors**  
  All failures are `IntegrationError` with `code`, `message`, `carrier`, `operation`, `httpStatus`, `retryable`, and optional `details`. Mapping: 401/403 → AUTH, 429 → RATE_LIMITED, 4xx → CARRIER_ERROR, 5xx → UPSTREAM_5XX, timeout → TIMEOUT, parse/schema → PARSE. No raw errors are thrown to consumers.

- **Validation**  
  Domain requests are validated with Zod before any external call; UPS responses are validated with minimal Zod schemas before mapping to `RateQuote[]`.

- **HTTP**  
  All network calls go through an `HttpClient` interface. Production uses `FetchHttpClient` (with `AbortController` for timeouts); tests use `FakeHttpClient` with scripted responses so integration tests run without a real API key.

## How to run

### Prerequisites

- Node.js 18+
- npm (or pnpm)

### Install and build

```bash
npm install
npm run build
```

### Tests

```bash
npm test
```

Tests are integration-style with **stubbed HTTP**: no live UPS credentials or network. They cover:

- Happy path (SHOP and single service)
- Token reuse and refresh on expiry
- 401 → refresh + one retry
- 429, 500, malformed response, timeout → correct `IntegrationError` codes

### Configuration

Copy `.env.example` to `.env` and set at least:

- `UPS_CLIENT_ID`
- `UPS_CLIENT_SECRET`
- `UPS_BASE_URL` (e.g. `https://wwwcie.ups.com` for CIE)

Optional: `UPS_OAUTH_PATH`, `UPS_RATING_PATH`, `UPS_RATING_API_VERSION`, `HTTP_TIMEOUT_MS`, `UPS_SHIPPER_NUMBER`.

### Optional CLI

After building, you can run a rate request from a JSON file (env must be set):

```bash
npm run cli -- path/to/request.json
```

Example `request.json`:

```json
{
  "shipFrom": { "countryCode": "US", "postalCode": "21093", "city": "Timonium", "stateProvinceCode": "MD" },
  "shipTo": { "countryCode": "US", "postalCode": "30005", "city": "Alpharetta", "stateProvinceCode": "GA" },
  "packages": [{ "weight": { "value": 1, "unit": "LB" }, "dimensions": { "length": 5, "width": 5, "height": 5, "unit": "IN" } }]
}
```

### Using the module

```ts
import {
  registerRateProvider,
  rateShopWithCarrier,
  createUpsRateProvider,
  getUpsConfigFromEnv,
  FetchHttpClient,
} from 'carrier-integration-service';
import type { RateRequest } from 'carrier-integration-service';

const config = getUpsConfigFromEnv();
const http = new FetchHttpClient();
registerRateProvider('ups', createUpsRateProvider(http, config));

const request: RateRequest = { shipFrom, shipTo, packages };
const quotes = await rateShopWithCarrier('ups', request);
```

## Project structure

```
src/
  domain/       # models, Zod schemas, validateRateRequest
  errors/      # IntegrationError and helpers
  config/      # loadConfig, getUpsConfigFromEnv from env
  http/        # HttpClient, FetchHttpClient
  carriers/
    registry.ts, types.ts
    ups/        # upsConfig, upsSchemas, upsAuthClient, tokenManager, upsMappers, upsRateProvider
test/
  integration/ # upsRateProvider.integration.test.ts (stubbed HTTP)
  fixtures/    # oauth-token-200.json, ups-rate-response-200-shop.json, etc.
  helpers/     # FakeHttpClient
```

## If I had more time

- **Additional carriers:** FedEx/USPS/DHL adapters implementing `RateProvider`, plus registry registration.
- **More UPS operations:** Label purchase and tracking providers using the same `TokenManager` and `HttpClient`.
- **Resilience:** Retry with backoff for 429; circuit breaker for repeated 5xx; request idempotency (e.g. `transId`).
- **Observability:** Request IDs, structured logging (never logging secrets), metrics for latency and errors.
- **Token storage:** Optional Redis (or similar) for token cache across instances.
- **Docker:** Image and docker-compose for local runs with env file.

## License

MIT.
