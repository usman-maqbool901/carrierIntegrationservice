#!/usr/bin/env node
/**
 * Optional CLI: run rate shop for UPS from a JSON request file.
 * Usage: npm run cli -- path/to/request.json
 * Requires: UPS_CLIENT_ID, UPS_CLIENT_SECRET, UPS_BASE_URL (or copy .env.example to .env and set).
 */
import { readFileSync } from 'fs';
import { getUpsConfigFromEnv } from './config/index.js';
import { registerRateProvider, rateShopWithCarrier } from './carriers/registry.js';
import { createUpsRateProvider } from './carriers/ups/upsRateProvider.js';
import { FetchHttpClient } from './http/fetchHttpClient.js';
import { validateRateRequest } from './domain/schemas.js';
import type { RateRequest } from './domain/models.js';

function main(): void {
  const pathArg = process.argv[2];
  if (!pathArg) {
    console.error('Usage: npm run cli -- <path-to-request.json>');
    process.exit(1);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(pathArg, 'utf-8'));
  } catch (e) {
    console.error('Failed to read or parse request file:', e);
    process.exit(1);
  }

  let request: RateRequest;
  try {
    request = validateRateRequest(raw);
  } catch (e) {
    console.error('Invalid rate request:', e);
    process.exit(1);
  }

  const config = getUpsConfigFromEnv();
  const http = new FetchHttpClient();
  const provider = createUpsRateProvider(http, config);
  registerRateProvider('ups', provider);

  rateShopWithCarrier('ups', request)
    .then((quotes) => {
      console.log(JSON.stringify({ quotes }, null, 2));
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      if (err && typeof err === 'object' && 'code' in err) {
        console.error('Error code:', (err as { code: string }).code);
      }
      process.exit(1);
    });
}

main();
