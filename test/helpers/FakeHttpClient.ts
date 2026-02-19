/**
 * Stubbed HTTP client for integration tests. Returns scripted responses in order.
 */
import type { HttpClient, HttpRequestOptions, HttpResponse } from '../../src/http/httpClient.js';

export type ScriptedResponse =
  | { status: number; data?: unknown; headers?: Record<string, string> }
  | { reject: Error };

export class FakeHttpClient implements HttpClient {
  private responses: ScriptedResponse[] = [];
  private requests: Array<{ url: string; method: string; body?: unknown }> = [];

  constructor(responses: ScriptedResponse[] = []) {
    this.responses = [...responses];
  }

  /** Queue a response (or reject) for the next request. */
  queue(response: ScriptedResponse): void {
    this.responses.push(response);
  }

  /** Get all requests made so far. */
  getRequests(): ReadonlyArray<{ url: string; method: string; body?: unknown }> {
    return this.requests;
  }

  /** Clear request log and optionally reset responses. */
  reset(responses?: ScriptedResponse[]): void {
    this.requests = [];
    if (responses !== undefined) this.responses = [...responses];
  }

  async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
    const { url, method, body } = options;
    this.requests.push({ url, method, body });

    const next = this.responses.shift();
    if (next === undefined) {
      throw new Error('FakeHttpClient: no scripted response left');
    }

    if ('reject' in next) {
      throw next.reject;
    }

    return {
      status: next.status,
      headers: next.headers ?? {},
      data: (next.data ?? null) as T,
    };
  }
}
