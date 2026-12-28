import type { ModelProfile, ModelPrompt } from '../../shared/contracts';
import { AppError } from '../../shared/errors';

export const DEFAULT_MODEL_TIMEOUT_MS = 60_000;

export interface ProviderHttpRequest {
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface ModelProviderOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export abstract class ModelProvider {
  protected readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: ModelProviderOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.timeoutMs = options.timeoutMs ?? DEFAULT_MODEL_TIMEOUT_MS;
  }

  protected abstract buildRequest(
    profile: ModelProfile,
    apiKey: string | null,
    prompt: ModelPrompt,
  ): ProviderHttpRequest;

  protected abstract extractText(payload: unknown): string;

  async generate(
    profile: ModelProfile,
    apiKey: string | null,
    prompt: ModelPrompt,
  ): Promise<string> {
    const request = this.buildRequest(profile, apiKey, prompt);
    const controller = new AbortController();
    let timerId: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;

    const timeout = new Promise<never>((_, reject) => {
      timerId = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new AppError('timeout', 'The model request timed out.'));
      }, this.timeoutMs);
    });

    try {
      const text = await Promise.race([
        this.executeRequest(request, controller.signal),
        timeout,
      ]);
      if (text.trim() === '') {
        throw new AppError('parse', 'The model response did not contain any text.');
      }
      return text;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (timedOut || controller.signal.aborted) {
        throw new AppError('timeout', 'The model request timed out.', { cause: error });
      }
      throw new AppError('network', 'Could not reach the model endpoint.', { cause: error });
    } finally {
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
    }
  }

  private async executeRequest(
    request: ProviderHttpRequest,
    signal: AbortSignal,
  ): Promise<string> {
    const response = await this.fetchImpl(request.url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify(request.body),
      signal,
    });

    if (!response.ok) {
      throw this.httpError(response.status);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new AppError('parse', 'The model endpoint returned invalid JSON.', { cause: error });
    }
    return this.extractText(payload);
  }

  private httpError(status: number): AppError {
    if (status === 401 || status === 403) {
      return new AppError('auth', 'The model endpoint rejected the API credentials.');
    }
    return new AppError('http', `The model endpoint returned HTTP ${status}.`);
  }
}
