import type { ModelProfile, ModelPrompt } from '../../shared/contracts';
import { EndpointPolicy } from '../../shared/EndpointPolicy';
import { AppError } from '../../shared/errors';
import {
  ModelProvider,
  type ModelProviderOptions,
  type ProviderHttpRequest,
} from './ModelProvider';

export class OpenAiCompatibleProvider extends ModelProvider {
  private readonly endpointPolicy: EndpointPolicy;

  constructor(options: ModelProviderOptions & { endpointPolicy?: EndpointPolicy } = {}) {
    const { endpointPolicy, ...providerOptions } = options;
    super(providerOptions);
    this.endpointPolicy = endpointPolicy ?? new EndpointPolicy();
  }

  protected buildRequest(
    profile: ModelProfile,
    apiKey: string | null,
    prompt: ModelPrompt,
  ): ProviderHttpRequest {
    const baseUrl = this.endpointPolicy.resolveBaseUrl('openai-compatible', profile.baseUrl);
    if (!baseUrl) {
      throw new AppError('not-configured', 'Base URL is missing for this OpenAI-compatible profile.');
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    return {
      url: `${baseUrl}/chat/completions`,
      headers,
      body: {
        model: profile.modelId,
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
        temperature: 0,
        stream: false,
      },
    };
  }

  protected extractText(payload: unknown): string {
    if (!this.isRecord(payload) || !Array.isArray(payload.choices)) {
      throw new AppError('parse', 'The model endpoint response did not contain any text.');
    }
    const first = payload.choices[0];
    if (!this.isRecord(first) || !this.isRecord(first.message)) {
      throw new AppError('parse', 'The model endpoint response did not contain any text.');
    }
    const content = first.message.content;
    if (typeof content === 'string' && content.length > 0) {
      return content;
    }
    if (Array.isArray(content)) {
      const text = content
        .map((part) => {
          if (typeof part === 'string') {
            return part;
          }
          if (this.isRecord(part) && typeof part.text === 'string') {
            return part.text;
          }
          return '';
        })
        .join('');
      if (text.length > 0) {
        return text;
      }
    }
    throw new AppError('parse', 'The model endpoint response did not contain any text.');
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
