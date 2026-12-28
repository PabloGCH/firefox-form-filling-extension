export interface FetchCall {
  url: string;
  init?: RequestInit;
}

export class FetchMock {
  calls: FetchCall[] = [];
  handler: (url: string, init?: RequestInit) => Promise<Response> = async () =>
    jsonResponse({});

  readonly fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    this.calls.push({ url, init });
    return this.handler(url, init);
  }) as typeof fetch;
}

export function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}
