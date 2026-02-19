/**
 * Fetch-based HTTP client with AbortController timeout. All external calls go through HttpClient.
 */
import type { HttpClient, HttpRequestOptions, HttpResponse } from './httpClient.js';

export class FetchHttpClient implements HttpClient {
  async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
    const { url, method, headers = {}, body, timeoutMs = 8000 } = options;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const init: RequestInit = {
      method,
      headers: this.normalizeHeaders(headers),
      signal: controller.signal,
    };

    if (body !== undefined) {
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
      if (typeof body !== 'string' && !headers['Content-Type']) {
        (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
      }
    }

    let response: Response;
    try {
      response = await fetch(url, init);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        throw err; // Caller maps to timeoutError
      }
      throw err; // Caller maps to networkError
    } finally {
      clearTimeout(timeoutId);
    }

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key.toLowerCase()] = value;
    });

    const contentType = responseHeaders['content-type'] ?? '';
    let data: T | string;
    const text = await response.text();

    if (contentType.includes('application/json') && text) {
      try {
        data = JSON.parse(text) as T;
      } catch {
        data = text as T & string;
      }
    } else {
      data = text as T & string;
    }

    return {
      status: response.status,
      headers: responseHeaders,
      data: data as T,
    };
  }

  private normalizeHeaders(headers: Record<string, string>): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      if (v !== undefined && v !== '') out[k] = v;
    }
    return out;
  }
}
