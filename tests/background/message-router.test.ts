import { describe, expect, it } from 'vitest';
import { FillRequestService } from '../../src/background/FillRequestService';
import { MessageRouter } from '../../src/background/MessageRouter';
import { ModelClientFactory } from '../../src/background/ModelClientFactory';
import { ProfileService } from '../../src/background/ProfileService';
import { SourceFileService } from '../../src/background/SourceFileService';
import type { BackgroundResponse, BootstrapData } from '../../src/shared/contracts';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { SourceFileRepository } from '../../src/shared/SourceFileRepository';
import { FetchMock } from '../helpers/FetchMock';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

async function setupHarness() {
  const storage = new MemoryStorageArea();
  const sessionStorage = new MemoryStorageArea();
  const settings = new SettingsRepository(storage);
  const profiles = new ProfileService(storage, settings);
  const sourceFiles = new SourceFileRepository(sessionStorage);
  const sourceFileService = new SourceFileService({ settings, sourceFiles });
  const fetchMock = new FetchMock();
  const clientFactory = new ModelClientFactory({ fetchImpl: fetchMock.fetch });
  const fillRequests = new FillRequestService({
    settings,
    profiles,
    sourceFiles,
    clientFactory,
  });
  const router = new MessageRouter({
    settings,
    profiles,
    sourceFiles,
    sourceFileService,
    fillRequests,
  });
  return { storage, sessionStorage, settings, profiles, sourceFiles, fetchMock, router };
}

function expectBootstrap(response: BackgroundResponse<unknown>): BootstrapData {
  expect(response.ok).toBe(true);
  if (!response.ok) {
    throw new Error(`Expected ok response, got ${response.error.code}`);
  }
  return response.data as BootstrapData;
}

describe('MessageRouter', () => {
  it('returns empty bootstrap and reconciles stale active source/model ids', async () => {
    const harness = await setupHarness();
    const initial = expectBootstrap(await harness.router.handle({ type: 'getBootstrap' }));
    expect(initial).toEqual({
      files: [],
      activeSourceId: null,
      profiles: [],
      activeModelId: null,
    });

    await harness.settings.setActiveSourceId('ghost-source');
    await harness.settings.setActiveModelId('ghost-model');
    const reconciled = expectBootstrap(
      await harness.router.handle({ type: 'getBootstrap' }),
    );
    expect(reconciled.activeSourceId).toBeNull();
    expect(reconciled.activeModelId).toBeNull();
    expect(await harness.settings.get()).toEqual({ activeSourceId: null, activeModelId: null });
  });

  it('saves, lists, rejects duplicates, and deletes profiles with sanitized responses', async () => {
    const harness = await setupHarness();
    const secret = 'router-secret-key-alpha';
    const savedResponse = await harness.router.handle({
      type: 'saveProfile',
      input: {
        name: 'Work Gemini',
        provider: 'gemini',
        modelId: 'gemini-2.5-flash',
        apiKey: secret,
      },
    });
    const saved = expectBootstrap(savedResponse);
    expect(JSON.stringify(savedResponse)).not.toContain(secret);
    expect(saved.profiles).toHaveLength(1);
    const gemini = saved.profiles[0];
    expect(gemini).toEqual({
      id: expect.any(String),
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      hasApiKey: true,
    });
    expect('apiKey' in gemini).toBe(false);

    const localResponse = await harness.router.handle({
      type: 'saveProfile',
      input: {
        name: 'Local model',
        provider: 'openai-compatible',
        modelId: 'llama3.2',
        baseUrl: 'http://127.0.0.1:8080/v1/',
      },
    });
    const local = expectBootstrap(localResponse);
    expect(local.profiles).toHaveLength(2);
    const localProfile = local.profiles.find((profile) => profile.name === 'Local model');
    expect(localProfile).toMatchObject({
      provider: 'openai-compatible',
      baseUrl: 'http://127.0.0.1:8080/v1',
      hasApiKey: false,
    });
    expect(JSON.stringify(localResponse)).not.toContain(secret);

    const duplicate = await harness.router.handle({
      type: 'saveProfile',
      input: {
        name: ' local MODEL ',
        provider: 'openai-compatible',
        modelId: 'other',
        baseUrl: 'https://models.example.com/v1',
      },
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error.code).toBe('validation');
      expect(duplicate.error.fieldErrors?.name).toBeTruthy();
    }
    expect(JSON.stringify(duplicate)).not.toContain(secret);

    const noKey = await harness.router.handle({
      type: 'saveProfile',
      input: { name: 'No key', provider: 'gemini', modelId: 'gemini-2.5-pro', apiKey: '' },
    });
    expect(noKey).toMatchObject({
      ok: false,
      error: { code: 'validation', fieldErrors: { apiKey: expect.any(String) } },
    });

    await harness.settings.setActiveModelId(gemini.id);
    const deleted = expectBootstrap(
      await harness.router.handle({ type: 'deleteProfile', profileId: gemini.id }),
    );
    expect(deleted.profiles.map((profile) => profile.id)).toEqual([localProfile!.id]);
    expect(deleted.activeModelId).toBeNull();
    expect(await harness.profiles.getApiKey(gemini.id)).toBeNull();

    const missing = await harness.router.handle({
      type: 'deleteProfile',
      profileId: 'missing',
    });
    expect(missing).toMatchObject({ ok: false, error: { code: 'not-found' } });
  });

  it('imports profiles through background and returns a sanitized bootstrap', async () => {
    const harness = await setupHarness();
    const secret = 'import-router-secret-key';
    const response = await harness.router.handle({
      type: 'importProfiles',
      content: JSON.stringify({
        activeModel: 'Imported',
        models: [
          {
            name: 'Imported',
            provider: 'openai',
            baseUrl: 'http://127.0.0.1:11434/v1',
            model: 'llama3.2',
            apiKey: secret,
          },
        ],
      }),
    });
    const imported = expectBootstrap(response);
    expect(JSON.stringify(response)).not.toContain(secret);
    expect(imported.profiles).toEqual([
      {
        id: expect.any(String),
        name: 'Imported',
        provider: 'openai-compatible',
        modelId: 'llama3.2',
        baseUrl: 'http://127.0.0.1:11434/v1',
        hasApiKey: true,
      },
    ]);
    expect(imported.activeModelId).toBe(imported.profiles[0].id);
    expect(await harness.profiles.getApiKey(imported.profiles[0].id)).toBe(secret);
  });

  it('rejects malformed requests with typed errors', async () => {
    const harness = await setupHarness();
    const badRequests: unknown[] = [
      null,
      {},
      { type: 'unknown' },
      { type: 'deleteProfile' },
      { type: 'importProfiles' },
      { type: 'importProfiles', content: 42 },
      { type: 'saveProfile', input: 'nope' },
      { type: 'saveProfile', input: { name: 7, provider: 'gemini', modelId: 'x' } },
      { type: 'generateFills', fields: 'nope' },
      {
        type: 'generateFills',
        fields: [{ fieldId: 'f1', kind: 'text', label: 'Name', required: 'yes' }],
      },
    ];
    for (const request of badRequests) {
      expect(await harness.router.handle(request)).toMatchObject({
        ok: false,
        error: { code: 'invalid-request' },
      });
    }
  });
});
