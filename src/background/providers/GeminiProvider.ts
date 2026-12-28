import type { ModelProfile, ModelPrompt } from '../../shared/contracts';
import { EndpointPolicy } from '../../shared/EndpointPolicy';
import { AppError } from '../../shared/errors';
import {
  ModelProvider,
  type ModelProviderOptions,
  type ProviderHttpRequest,
} from './ModelProvider';

export class GeminiProvider extends ModelProvider {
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
    if (!apiKey) {
      throw new AppError('not-configured', 'Gemini API key is missing for this profile.');
    }
    const baseUrl = this.endpointPolicy.resolveBaseUrl('gemini');
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(profile.modelId)}:generateContent`;
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: {
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: prompt.responseSchema,
          temperature: 0,
        },
      },
    };
  }

  protected extractText(payload: unknown): string {
    if (!this.isRecord(payload) || !Array.isArray(payload.candidates)) {
      throw new AppError('parse', 'The Gemini response did not contain any text.');
    }
    const texts: string[] = [];
    for (const candidate of payload.candidates) {
      if (!this.isRecord(candidate) || !this.isRecord(candidate.content)) {
        continue;
      }
      const parts = candidate.content.parts;
      if (!Array.isArray(parts)) {
        continue;
      }
      for (const part of parts) {
        if (this.isRecord(part) && typeof part.text === 'string') {
          texts.push(part.text);
        }
      }
    }
    const text = texts.join('');
    if (!text) {
      throw new AppError('parse', 'The Gemini response did not contain any text.');
    }
    return text;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
