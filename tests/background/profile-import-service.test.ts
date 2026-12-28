import { describe, expect, it } from 'vitest';
import {
  MODEL_SECRETS_STORAGE_KEY,
  PROFILES_STORAGE_KEY,
  ProfileService,
} from '../../src/background/ProfileService';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

class CountingStorage extends MemoryStorageArea {
  setCalls = 0;

  override async set(items: Record<string, unknown>): Promise<void> {
    this.setCalls += 1;
    await super.set(items);
  }
}

function createService(storage = new CountingStorage()) {
  const settings = new SettingsRepository(storage);
  let nextId = 1;
  const service = new ProfileService(storage, settings, {
    idGenerator: () => `profile-${nextId++}`,
  });
  return { storage, settings, service };
}

function content(value: unknown): string {
  return JSON.stringify(value);
}

describe('ProfileService.importProfiles', () => {
  it('replaces same-name profiles in place, preserves unrelated profiles, and activates activeModel', async () => {
    const { storage, settings, service } = createService();
    const existing = await service.saveProfile({
      name: 'Gemini',
      provider: 'openai-compatible',
      modelId: 'old-model',
      baseUrl: 'https://old.example.com/v1',
      apiKey: 'old-import-secret',
    });
    const unrelated = await service.saveProfile({
      name: 'Local',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
      apiKey: 'local-secret',
    });
    await settings.setActiveModelId(unrelated.id);
    storage.setCalls = 0;

    await service.importProfiles(
      content({
        activeModel: 'Gemini',
        models: [
          {
            name: ' gemini ',
            provider: 'openai',
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
            model: 'gemini-3.5-flash',
            apiKey: 'new-import-secret',
          },
          {
            name: 'New Model',
            provider: 'openai-compatible',
            baseUrl: 'http://127.0.0.1:8080/v1',
            model: 'new-model',
          },
        ],
      }),
    );

    expect(storage.setCalls).toBe(1);
    const profiles = await service.listProfiles();
    expect(profiles).toHaveLength(3);
    const replaced = profiles.find((profile) => profile.name.toLowerCase() === 'gemini');
    expect(replaced).toEqual({
      id: existing.id,
      name: 'gemini',
      provider: 'openai-compatible',
      modelId: 'gemini-3.5-flash',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      hasApiKey: true,
    });
    expect(profiles.find((profile) => profile.id === unrelated.id)).toEqual(unrelated);
    expect(await service.getApiKey(replaced!.id)).toBe('new-import-secret');
    expect(await service.getApiKey(unrelated.id)).toBe('local-secret');
    expect(await settings.getActiveModelId()).toBe(existing.id);
    expect(JSON.stringify(profiles)).not.toContain('new-import-secret');
    expect(JSON.stringify(storage.data[PROFILES_STORAGE_KEY])).not.toContain(
      'new-import-secret',
    );
  });

  it('clears a previously stored key when the imported entry omits or blanks it', async () => {
    const { storage, settings, service } = createService();
    const existing = await service.saveProfile({
      name: 'Local',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
      apiKey: 'stored-local-secret',
    });
    await settings.setActiveModelId(existing.id);

    await service.importProfiles(
      content({
        models: [
          {
            name: 'LOCAL',
            provider: 'openai',
            baseUrl: 'http://localhost:11434/v1',
            model: 'llama3.3',
            apiKey: '   ',
          },
        ],
      }),
    );

    const updated = await service.getProfile(existing.id);
    expect(updated).toMatchObject({ name: 'LOCAL', modelId: 'llama3.3', hasApiKey: false });
    expect(await service.getApiKey(existing.id)).toBeNull();
    expect(await settings.getActiveModelId()).toBe(existing.id);
    expect(storage.data[MODEL_SECRETS_STORAGE_KEY]).toEqual({});
  });

  it('leaves stored profiles and settings unchanged when any import validation fails', async () => {
    const { storage, settings, service } = createService();
    const existing = await service.saveProfile({
      name: 'Existing',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'existing-secret',
    });
    await settings.setActiveModelId(existing.id);
    storage.setCalls = 0;
    const beforeStorage = structuredClone(storage.data);
    const beforeSettings = await settings.get();

    const invalidImports = [
      '{',
      content({ models: [{ name: 'A', provider: 'gemini', model: 'm' }] }),
      content({
        models: [
          { name: 'Same', provider: 'gemini', model: 'm', apiKey: 'k' },
          { name: 'same', provider: 'gemini', model: 'm', apiKey: 'k' },
        ],
      }),
      content({
        models: [
          {
            name: 'Remote',
            provider: 'openai',
            baseUrl: 'http://models.example.com/v1',
            model: 'm',
            apiKey: 'should-not-leak-key',
          },
        ],
      }),
      content({
        activeModel: 'Missing',
        models: [{ name: 'Known', provider: 'gemini', model: 'm', apiKey: 'k' }],
      }),
    ];

    for (const invalidContent of invalidImports) {
      await expect(service.importProfiles(invalidContent)).rejects.toMatchObject({
        code: 'validation',
      });
    }

    expect(storage.setCalls).toBe(0);
    expect(storage.data).toEqual(beforeStorage);
    expect(await settings.get()).toEqual(beforeSettings);
    expect(await service.listProfiles()).toHaveLength(1);
    expect(JSON.stringify(await service.listProfiles())).not.toContain('should-not-leak-key');
  });
});
