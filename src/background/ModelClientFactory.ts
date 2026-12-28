import type { ModelProfile } from '../shared/contracts';
import { EndpointPolicy } from '../shared/EndpointPolicy';
import { AppError } from '../shared/errors';
import { GeminiProvider } from './providers/GeminiProvider';
import { OpenAiCompatibleProvider } from './providers/OpenAiCompatibleProvider';
import type { ModelProvider } from './providers/ModelProvider';

export interface ModelClientFactoryOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  endpointPolicy?: EndpointPolicy;
}

export class ModelClientFactory {
  constructor(private readonly options: ModelClientFactoryOptions = {}) {}

  create(profile: ModelProfile): ModelProvider {
    const shared = {
      fetchImpl: this.options.fetchImpl,
      timeoutMs: this.options.timeoutMs,
      endpointPolicy: this.options.endpointPolicy,
    };
    if (profile.provider === 'gemini') {
      return new GeminiProvider(shared);
    }
    if (profile.provider === 'openai-compatible') {
      return new OpenAiCompatibleProvider(shared);
    }
    throw new AppError(
      'not-configured',
      `Unsupported model provider "${String(profile.provider)}".`,
    );
  }
}
