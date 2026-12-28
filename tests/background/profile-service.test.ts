import { describe, expect, it } from 'vitest';
import {
  MODEL_SECRETS_STORAGE_KEY,
  PROFILES_STORAGE_KEY,
  ProfileService,
} from '../../src/background/ProfileService';
import type { SaveProfileInput } from '../../src/shared/contracts';
import { AppError } from '../../src/shared/errors';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

function createService(storage = new MemoryStorageArea()) {
  const settings = new SettingsRepository(storage);
  let nextId = 1;
  const service = new ProfileService(storage, settings, {
    idGenerator: () => `profile-${nextId++}`,
  });
  return { storage, settings, service };
}

const geminiInput: SaveProfileInput = {
  name: 'Work Gemini',
  provider: 'gemini',
  modelId: 'gemini-2.5-flash',
  apiKey: 'gemini-secret-key',
};

const localInput: SaveProfileInput = {
  name: 'Local Llama',
  provider: 'openai-compatible',
  modelId: 'llama3.2',
  baseUrl: 'http://localhost:11434/v1/',
};

describe('ProfileService', () => {
  it('creates profiles and keeps secrets separate from sanitized profiles', async () => {
    const { storage, service } = createService();
    const saved = await service.saveProfile(geminiInput);

    expect(saved).toEqual({
      id: 'profile-1',
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      hasApiKey: true,
    });
    expect('apiKey' in saved).toBe(false);

    const listed = await service.listProfiles();
    expect(listed).toEqual([saved]);
    expect(JSON.stringify(listed)).not.toContain('gemini-secret-key');
    expect(JSON.stringify(storage.data[PROFILES_STORAGE_KEY])).not.toContain('gemini-secret-key');
    expect(storage.data[MODEL_SECRETS_STORAGE_KEY]).toEqual({
      'profile-1': 'gemini-secret-key',
    });
    expect(await service.getApiKey('profile-1')).toBe('gemini-secret-key');
    expect(await service.getProfile('profile-1')).toEqual(saved);
  });

  it('creates a local OpenAI-compatible profile without an API key', async () => {
    const { service } = createService();
    const saved = await service.saveProfile(localInput);
    expect(saved).toEqual({
      id: 'profile-1',
      name: 'Local Llama',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
      hasApiKey: false,
    });
    expect(await service.getApiKey('profile-1')).toBeNull();
    expect(await service.getApiKey('unknown')).toBeNull();
  });

  it('rejects duplicate names and missing Gemini keys with field errors', async () => {
    const { service } = createService();
    await service.saveProfile(geminiInput);

    await expect(
      service.saveProfile({
        name: ' work gemini ',
        provider: 'openai-compatible',
        modelId: 'other',
        baseUrl: 'https://models.example.com/v1',
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      fieldErrors: { name: expect.stringContaining('already exists') },
    });

    await expect(
      service.saveProfile({
        name: 'Another Gemini',
        provider: 'gemini',
        modelId: 'gemini-2.5-pro',
        apiKey: '   ',
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      fieldErrors: { apiKey: expect.stringContaining('required') },
    });
    expect(await service.listProfiles()).toHaveLength(1);
  });

  it('preserves the existing key on blank edit and replaces it when a new key is given', async () => {
    const { storage, service } = createService();
    const created = await service.saveProfile(geminiInput);

    const updated = await service.saveProfile({
      id: created.id,
      name: 'Renamed Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-pro',
      apiKey: '   ',
    });
    expect(updated).toEqual({
      id: created.id,
      name: 'Renamed Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-pro',
      hasApiKey: true,
    });
    expect(await service.getApiKey(created.id)).toBe('gemini-secret-key');
    expect(JSON.stringify(storage.data[PROFILES_STORAGE_KEY])).not.toContain('gemini-secret-key');
    expect(JSON.stringify(await service.listProfiles())).not.toContain('gemini-secret-key');

    await service.saveProfile({
      id: created.id,
      name: 'Renamed Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-pro',
      apiKey: 'replacement-key',
    });
    expect(await service.getApiKey(created.id)).toBe('replacement-key');
    expect(JSON.stringify(storage.data[MODEL_SECRETS_STORAGE_KEY])).not.toContain(
      'gemini-secret-key',
    );
    expect(JSON.stringify(storage.data[MODEL_SECRETS_STORAGE_KEY])).toContain('replacement-key');
  });

  it('rejects editing a missing profile with not-found', async () => {
    const { service } = createService();
    await expect(
      service.saveProfile({ ...geminiInput, id: 'missing' }),
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('deletes profiles, removes secrets, and clears only the active deleted model', async () => {
    const { storage, settings, service } = createService();
    const first = await service.saveProfile(geminiInput);
    const second = await service.saveProfile({
      ...localInput,
      name: 'Second',
    });

    await settings.setActiveModelId(first.id);
    await service.deleteProfile(second.id);
    expect(await settings.getActiveModelId()).toBe(first.id);
    expect((await service.listProfiles()).map((profile) => profile.id)).toEqual([first.id]);

    await service.deleteProfile(first.id);
    expect(await settings.getActiveModelId()).toBeNull();
    expect(await service.listProfiles()).toEqual([]);
    expect(storage.data[MODEL_SECRETS_STORAGE_KEY]).toEqual({});
    expect(await service.getApiKey(first.id)).toBeNull();

    await expect(service.deleteProfile('missing')).rejects.toBeInstanceOf(AppError);
  });
});
