/**
 * UPS OAuth 2.0 client-credentials: token acquisition via injectable HttpClient.
 */
import type { HttpClient } from '../../http/httpClient.js';
import type { UpsConfig } from './upsConfig.js';
import { upsTokenResponseSchema } from './upsSchemas.js';
import { authError } from '../../errors/index.js';

export interface TokenResult {
  accessToken: string;
  expiresInSeconds: number;
}

export class UpsAuthClient {
  constructor(
    private readonly http: HttpClient,
    private readonly config: UpsConfig
  ) {}

  async fetchToken(): Promise<TokenResult> {
    const url = `${this.config.baseUrl.replace(/\/$/, '')}${this.config.oauthPath.startsWith('/') ? '' : '/'}${this.config.oauthPath}`;
    const auth = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64');

    const res = await this.http.request<unknown>({
      url,
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'x-merchant-id': this.config.clientId,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
      timeoutMs: this.config.timeoutMs,
    });

    if (res.status !== 200) {
      const details: Record<string, unknown> = { httpStatus: res.status };
      if (typeof res.data === 'object' && res.data !== null) details.body = res.data;
      throw authError(`UPS OAuth failed: ${res.status}`, {
        carrier: 'ups',
        operation: 'auth',
        httpStatus: res.status,
        details,
      });
    }

    const parsed = upsTokenResponseSchema.safeParse(res.data);
    if (!parsed.success) {
      throw authError('Invalid UPS token response', {
        carrier: 'ups',
        operation: 'auth',
        details: { parseErrors: parsed.error.flatten() },
      });
    }

    return {
      accessToken: parsed.data.access_token,
      expiresInSeconds: parsed.data.expires_in,
    };
  }
}
