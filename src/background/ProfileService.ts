import type { ModelProfile, SaveProfileInput } from '../shared/contracts';
import { AppError } from '../shared/errors';
import { ProfileImportParser } from '../shared/ProfileImportParser';
import { ProfileValidator } from '../shared/ProfileValidator';
import type { SettingsRepository } from '../shared/SettingsRepository';
import type { StorageAreaLike } from '../shared/StorageArea';

export const PROFILES_STORAGE_KEY = 'profiles';
export const MODEL_SECRETS_STORAGE_KEY = 'modelSecrets';

interface StoredSecrets {
  [profileId: string]: string;
}

export interface ProfileServiceOptions {
  idGenerator?: () => string;
  validator?: ProfileValidator;
}

export class ProfileService {
  private readonly idGenerator: () => string;
  private readonly validator: ProfileValidator;
  private readonly importParser: ProfileImportParser;

  constructor(
    private readonly storage: StorageAreaLike,
    private readonly settings: SettingsRepository,
    options: ProfileServiceOptions = {},
  ) {
    this.idGenerator = options.idGenerator ?? (() => crypto.randomUUID());
    this.validator = options.validator ?? new ProfileValidator();
    this.importParser = new ProfileImportParser(this.validator);
  }

  async listProfiles(): Promise<ModelProfile[]> {
    const { profiles, secrets } = await this.readState();
    return profiles.map((profile) => this.sanitize(profile, secrets));
  }

  async getProfile(profileId: string): Promise<ModelProfile | null> {
    const profiles = await this.listProfiles();
    return profiles.find((profile) => profile.id === profileId) ?? null;
  }

  async getApiKey(profileId: string): Promise<string | null> {
    const { secrets } = await this.readState();
    const key = secrets[profileId];
    return typeof key === 'string' && key.length > 0 ? key : null;
  }

  async saveProfile(input: SaveProfileInput): Promise<ModelProfile> {
    const { profiles, secrets } = await this.readState();
    const existing = input.id
      ? profiles.find((profile) => profile.id === input.id)
      : undefined;
    if (input.id && !existing) {
      throw new AppError('not-found', 'Model profile was not found.');
    }

    const existingKey = existing ? secrets[existing.id] : undefined;
    const validation = this.validator.validate(input, profiles, Boolean(existingKey));
    if (!validation.ok) {
      throw new AppError('validation', 'Please fix the highlighted profile fields.', {
        fieldErrors: validation.fieldErrors,
      });
    }

    const value = validation.value;
    const id = existing?.id ?? this.idGenerator();
    const resolvedKey = value.apiKey ?? existingKey;
    const sanitized: ModelProfile = {
      id,
      name: value.name,
      provider: value.provider,
      modelId: value.modelId,
      ...(value.provider === 'openai-compatible' && value.baseUrl
        ? { baseUrl: value.baseUrl }
        : {}),
      hasApiKey: Boolean(resolvedKey),
    };

    const nextProfiles = existing
      ? profiles.map((profile) => (profile.id === id ? sanitized : this.stripName(profile)))
      : [...profiles.map((profile) => this.stripName(profile)), sanitized];
    const nextSecrets: StoredSecrets = { ...secrets };
    if (resolvedKey) {
      nextSecrets[id] = resolvedKey;
    } else {
      delete nextSecrets[id];
    }

    await this.storage.set({
      [PROFILES_STORAGE_KEY]: nextProfiles,
      [MODEL_SECRETS_STORAGE_KEY]: nextSecrets,
    });
    return sanitized;
  }

  async importProfiles(content: string): Promise<void> {
    const { profiles, secrets } = await this.readState();
    const bundle = this.importParser.parse(content);
    const nextProfiles = profiles.map((profile) => this.stripName(profile));
    const nextSecrets: StoredSecrets = { ...secrets };
    const idsByName = new Map<string, string>();

    for (const model of bundle.models) {
      const nameKey = model.name.trim().toLowerCase();
      const index = nextProfiles.findIndex(
        (profile) => profile.name.trim().toLowerCase() === nameKey,
      );
      const id = index >= 0 ? nextProfiles[index].id : this.idGenerator();
      const sanitized: ModelProfile = {
        id,
        name: model.name,
        provider: model.provider,
        modelId: model.modelId,
        ...(model.provider === 'openai-compatible' && model.baseUrl
          ? { baseUrl: model.baseUrl }
          : {}),
        hasApiKey: Boolean(model.apiKey),
      };
      if (index >= 0) {
        nextProfiles[index] = sanitized;
      } else {
        nextProfiles.push(sanitized);
      }
      if (model.apiKey) {
        nextSecrets[id] = model.apiKey;
      } else {
        delete nextSecrets[id];
      }
      idsByName.set(nameKey, id);
    }

    const payload: Record<string, unknown> = {
      [PROFILES_STORAGE_KEY]: nextProfiles,
      [MODEL_SECRETS_STORAGE_KEY]: nextSecrets,
    };
    if (bundle.activeModel !== undefined) {
      const activeId = idsByName.get(bundle.activeModel.trim().toLowerCase());
      if (!activeId) {
        throw new AppError('validation', 'activeModel: activeModel must match a model name in models.', {
          fieldErrors: { activeModel: 'activeModel must match a model name in models.' },
        });
      }
      const currentSettings = await this.settings.get();
      payload[this.settings.key] = { ...currentSettings, activeModelId: activeId };
    }

    try {
      await this.storage.set(payload);
    } catch {
      throw new AppError('storage', 'Could not save imported model profiles.');
    }
  }

  async deleteProfile(profileId: string): Promise<void> {
    const { profiles, secrets } = await this.readState();
    if (!profiles.some((profile) => profile.id === profileId)) {
      throw new AppError('not-found', 'Model profile was not found.');
    }

    const nextProfiles = profiles
      .filter((profile) => profile.id !== profileId)
      .map((profile) => this.stripName(profile));
    const nextSecrets: StoredSecrets = { ...secrets };
    delete nextSecrets[profileId];

    await this.storage.set({
      [PROFILES_STORAGE_KEY]: nextProfiles,
      [MODEL_SECRETS_STORAGE_KEY]: nextSecrets,
    });

    if ((await this.settings.getActiveModelId()) === profileId) {
      await this.settings.setActiveModelId(null);
    }
  }

  private async readState(): Promise<{
    profiles: ModelProfile[];
    secrets: StoredSecrets;
  }> {
    const stored = await this.storage.get([PROFILES_STORAGE_KEY, MODEL_SECRETS_STORAGE_KEY]);
    return {
      profiles: this.parseProfiles(stored[PROFILES_STORAGE_KEY]),
      secrets: this.parseSecrets(stored[MODEL_SECRETS_STORAGE_KEY]),
    };
  }

  private parseProfiles(raw: unknown): ModelProfile[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const profiles: ModelProfile[] = [];
    for (const item of raw) {
      if (typeof item !== 'object' || item === null) {
        continue;
      }
      const record = item as Record<string, unknown>;
      if (
        typeof record.id !== 'string' ||
        typeof record.name !== 'string' ||
        typeof record.modelId !== 'string' ||
        (record.provider !== 'gemini' && record.provider !== 'openai-compatible')
      ) {
        continue;
      }
      const profile: ModelProfile = {
        id: record.id,
        name: record.name,
        provider: record.provider,
        modelId: record.modelId,
        hasApiKey: record.hasApiKey === true,
        ...(typeof record.baseUrl === 'string' ? { baseUrl: record.baseUrl } : {}),
      };
      profiles.push(profile);
    }
    return profiles;
  }

  private parseSecrets(raw: unknown): StoredSecrets {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return {};
    }
    const secrets: StoredSecrets = {};
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value === 'string' && value.length > 0) {
        secrets[id] = value;
      }
    }
    return secrets;
  }

  private sanitize(profile: ModelProfile, secrets: StoredSecrets): ModelProfile {
    return {
      id: profile.id,
      name: profile.name,
      provider: profile.provider,
      modelId: profile.modelId,
      ...(profile.provider === 'openai-compatible' && profile.baseUrl
        ? { baseUrl: profile.baseUrl }
        : {}),
      hasApiKey: Boolean(secrets[profile.id]),
    };
  }

  private stripName(profile: ModelProfile): ModelProfile {
    return {
      id: profile.id,
      name: profile.name,
      provider: profile.provider,
      modelId: profile.modelId,
      ...(profile.provider === 'openai-compatible' && profile.baseUrl
        ? { baseUrl: profile.baseUrl }
        : {}),
      hasApiKey: profile.hasApiKey,
    };
  }
}
