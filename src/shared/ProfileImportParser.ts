import type { ModelProfile, ProviderType } from './contracts';
import { AppError } from './errors';
import { ProfileValidator } from './ProfileValidator';

export const MAX_PROFILE_IMPORT_BYTES = 1024 * 1024;

const TOP_LEVEL_KEYS = new Set(['activeModel', 'models']);
const MODEL_KEYS = new Set(['name', 'provider', 'baseUrl', 'model', 'apiKey']);
const PROVIDER_ALIASES: Record<string, ProviderType> = {
  openai: 'openai-compatible',
  'openai-compatible': 'openai-compatible',
  gemini: 'gemini',
};

export interface ImportedProfileInput {
  name: string;
  provider: ProviderType;
  modelId: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface ProfileImportBundle {
  activeModel?: string;
  models: ImportedProfileInput[];
}

export class ProfileImportParser {
  constructor(private readonly validator: ProfileValidator = new ProfileValidator()) {}

  parse(content: string): ProfileImportBundle {
    if (new TextEncoder().encode(content).byteLength > MAX_PROFILE_IMPORT_BYTES) {
      throw this.fail({ content: 'Profile file must be 1 MiB or smaller.' });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw this.fail({ content: 'Profile file must contain valid JSON.' });
    }
    if (!isRecord(parsed)) {
      throw this.fail({ content: 'Profile file must contain a JSON object.' });
    }

    const errors: Record<string, string> = {};
    for (const key of Object.keys(parsed)) {
      if (!TOP_LEVEL_KEYS.has(key)) {
        errors[key] = 'Unsupported property.';
      }
    }

    let activeModel: string | undefined;
    if (parsed.activeModel !== undefined) {
      if (typeof parsed.activeModel !== 'string' || parsed.activeModel.trim() === '') {
        errors.activeModel = 'activeModel must be a non-empty string.';
      } else {
        activeModel = parsed.activeModel.trim();
      }
    }

    if (!Array.isArray(parsed.models) || parsed.models.length === 0) {
      errors.models = 'models must be a non-empty array.';
      throw this.fail(errors);
    }

    const models: ImportedProfileInput[] = [];
    const knownProfiles: ModelProfile[] = [];

    parsed.models.forEach((raw, index) => {
      const path = `models[${index}]`;
      if (!isRecord(raw)) {
        errors[path] = 'Each model must be an object.';
        return;
      }
      for (const key of Object.keys(raw)) {
        if (!MODEL_KEYS.has(key)) {
          errors[`${path}.${key}`] = 'Unsupported property.';
        }
      }
      let hasTypeError = false;
      for (const key of ['name', 'provider', 'model', 'baseUrl', 'apiKey'] as const) {
        const value = raw[key];
        if (value !== undefined && typeof value !== 'string') {
          errors[`${path}.${key}`] = `${key} must be a string.`;
          hasTypeError = true;
        }
      }
      if (hasTypeError) {
        return;
      }

      const rawProvider = typeof raw.provider === 'string' ? raw.provider.trim() : '';
      const mappedProvider =
        PROVIDER_ALIASES[rawProvider.toLowerCase()] ?? (rawProvider as ProviderType);
      const validation = this.validator.validate(
        {
          name: typeof raw.name === 'string' ? raw.name : '',
          provider: mappedProvider,
          modelId: typeof raw.model === 'string' ? raw.model : '',
          ...(typeof raw.baseUrl === 'string' ? { baseUrl: raw.baseUrl } : {}),
          ...(typeof raw.apiKey === 'string' ? { apiKey: raw.apiKey } : {}),
        },
        knownProfiles,
        false,
      );
      if (!validation.ok) {
        for (const [field, message] of Object.entries(validation.fieldErrors)) {
          const fileField = field === 'modelId' ? 'model' : field;
          errors[`${path}.${fileField}`] = message;
        }
        return;
      }

      const value = validation.value;
      const model: ImportedProfileInput = {
        name: value.name,
        provider: value.provider,
        modelId: value.modelId,
        ...(value.baseUrl !== undefined ? { baseUrl: value.baseUrl } : {}),
        ...(value.apiKey !== undefined ? { apiKey: value.apiKey } : {}),
      };
      models.push(model);
      knownProfiles.push({
        id: `import-${index}`,
        name: model.name,
        provider: model.provider,
        modelId: model.modelId,
        ...(model.baseUrl !== undefined ? { baseUrl: model.baseUrl } : {}),
        hasApiKey: Boolean(model.apiKey),
      });
    });

    if (
      activeModel !== undefined &&
      !knownProfiles.some(
        (profile) => profile.name.toLowerCase() === activeModel!.toLowerCase(),
      )
    ) {
      errors.activeModel = 'activeModel must match a model name in models.';
    }

    if (Object.keys(errors).length > 0) {
      throw this.fail(errors);
    }

    return {
      ...(activeModel !== undefined ? { activeModel } : {}),
      models,
    };
  }

  private fail(fieldErrors: Record<string, string>): AppError {
    const message = Object.entries(fieldErrors)
      .map(([field, error]) => `${field}: ${error}`)
      .join(' ');
    return new AppError('validation', message, { fieldErrors });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
