/**
 * Token cache + refresh with safety window and in-flight refresh deduplication.
 */
import type { UpsAuthClient } from './upsAuthClient.js';

const DEFAULT_SAFETY_WINDOW_MS = 30_000;

export class TokenManager {
  private accessToken: string | null = null;
  private expiresAt: number = 0;
  private inFlightRefreshPromise: Promise<string> | null = null;

  constructor(
    private readonly authClient: UpsAuthClient,
    private readonly safetyWindowMs: number = DEFAULT_SAFETY_WINDOW_MS
  ) {}

  async getValidToken(): Promise<string> {
    const now = Date.now();
    if (this.accessToken && now < this.expiresAt - this.safetyWindowMs) {
      return this.accessToken;
    }

    if (this.inFlightRefreshPromise) {
      return this.inFlightRefreshPromise;
    }

    this.inFlightRefreshPromise = this.doRefresh();
    try {
      const token = await this.inFlightRefreshPromise;
      return token;
    } finally {
      this.inFlightRefreshPromise = null;
    }
  }

  private async doRefresh(): Promise<string> {
    const result = await this.authClient.fetchToken();
    this.accessToken = result.accessToken;
    this.expiresAt = Date.now() + result.expiresInSeconds * 1000;
    return result.accessToken;
  }

  /** Force clear cache (e.g. after 401 to force refresh on next call) */
  clear(): void {
    this.accessToken = null;
    this.expiresAt = 0;
    this.inFlightRefreshPromise = null;
  }
}
