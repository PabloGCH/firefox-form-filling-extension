import type { ModelProfile, ProviderType, SaveProfileInput } from './contracts';
import { EndpointPolicy } from './EndpointPolicy';

export interface ValidatedProfileInput {
  name: string;
  provider: ProviderType;
  modelId: string;
  baseUrl?: string;
  apiKey?: string;
}

export type ProfileValidationResult =
  | { ok: true; value: ValidatedProfileInput }
  | { ok: false; fieldErrors: Record<string, string> };

export class ProfileValidator {
  constructor(private readonly endpointPolicy: EndpointPolicy = new EndpointPolicy()) {}

  validate(
    input: SaveProfileInput,
    existingProfiles: ModelProfile[],
    hasExistingKey: boolean,
  ): ProfileValidationResult {
    const fieldErrors: Record<string, string> = {};

    const name = (input.name ?? '').trim();
    if (!name) {
      fieldErrors.name = 'Display name is required.';
    } else if (
      existingProfiles.some(
        (profile) =>
          profile.id !== input.id &&
          profile.name.trim().toLowerCase() === name.toLowerCase(),
      )
    ) {
      fieldErrors.name = 'A profile with this display name already exists.';
    }

    const provider = input.provider;
    if (provider !== 'gemini' && provider !== 'openai-compatible') {
      fieldErrors.provider = 'Choose Gemini or OpenAI-compatible.';
    }

    const modelId = (input.modelId ?? '').trim();
    if (!modelId) {
      fieldErrors.modelId = 'Model identifier is required.';
    }

    let normalizedBaseUrl: string | undefined;
    if (provider === 'openai-compatible') {
      const urlResult = this.endpointPolicy.validateBaseUrl(input.baseUrl ?? '');
      if (!urlResult.ok) {
        fieldErrors.baseUrl = urlResult.message;
      } else {
        normalizedBaseUrl = this.endpointPolicy.normalizeBaseUrl(input.baseUrl ?? '');
      }
    }

    const apiKey = (input.apiKey ?? '').trim();
    if (provider === 'gemini' && !apiKey && !hasExistingKey) {
      fieldErrors.apiKey = 'API key is required for Gemini profiles.';
    }

    if (Object.keys(fieldErrors).length > 0 || (provider !== 'gemini' && provider !== 'openai-compatible')) {
      return { ok: false, fieldErrors };
    }

    return {
      ok: true,
      value: {
        name,
        provider,
        modelId,
        ...(normalizedBaseUrl ? { baseUrl: normalizedBaseUrl } : {}),
        ...(apiKey ? { apiKey } : {}),
      },
    };
  }
}
