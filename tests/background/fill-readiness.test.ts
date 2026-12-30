import { describe, expect, it } from 'vitest';
import { FillRequestService } from '../../src/background/FillRequestService';
import { MessageRouter } from '../../src/background/MessageRouter';
import { ModelClientFactory } from '../../src/background/ModelClientFactory';
import { ProfileService } from '../../src/background/ProfileService';
import { SourceFileService } from '../../src/background/SourceFileService';
import type { BackgroundResponse, FillReadiness } from '../../src/shared/contracts';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { SourceFileRepository } from '../../src/shared/SourceFileRepository';
import { FetchMock } from '../helpers/FetchMock';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

function createHarness() {
  const local = new MemoryStorageArea();
  const session = new MemoryStorageArea();
  const settings = new SettingsRepository(local);
  const profiles = new ProfileService(local, settings, {
    idGenerator: () => `profile-${Math.random().toString(16).slice(2)}`,
  });
  const sourceFiles = new SourceFileRepository(session);
  const sourceFileService = new SourceFileService({ settings, sourceFiles });
  const fetchMock = new FetchMock();
  const fillRequests = new FillRequestService({
    settings,
    profiles,
    sourceFiles,
    clientFactory: new ModelClientFactory({ fetchImpl: fetchMock.fetch }),
  });
  const router = new MessageRouter({
    settings,
    profiles,
    sourceFiles,
    sourceFileService,
    fillRequests,
  });
  return { local, session, settings, profiles, sourceFiles, fillRequests, router, fetchMock };
}

function expectReadiness(response: BackgroundResponse<unknown>): FillReadiness {
  expect(response.ok).toBe(true);
  if (!response.ok) {
    throw new Error(`Expected ok response, got ${response.error.code}`);
  }
  return response.data as FillReadiness;
}

describe('fill readiness', () => {
  it('reports ready only when active source and model both exist', async () => {
    const harness = createHarness();
    await harness.sourceFiles.save(
      {
        id: 'src-1',
        name: 'source.txt',
        extension: '.txt',
        size: 12,
        uploadedAt: '2026-12-29T00:00:00.000Z',
      },
      'source text',
    );
    const profile = await harness.profiles.saveProfile({
      name: 'Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'secret-key',
    });
    await harness.settings.setActiveSourceId('src-1');
    await harness.settings.setActiveModelId(profile.id);

    expect(await harness.fillRequests.getReadiness()).toEqual({ ready: true, missing: [] });
    expect(harness.fetchMock.calls).toHaveLength(0);
  });

  it('reports missing source, missing model, both missing, and stale active ids', async () => {
    const harness = createHarness();
    expect(await harness.fillRequests.getReadiness()).toEqual({
      ready: false,
      missing: ['source', 'model'],
    });

    const profile = await harness.profiles.saveProfile({
      name: 'Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'secret-key',
    });
    await harness.settings.setActiveModelId(profile.id);
    expect(await harness.fillRequests.getReadiness()).toEqual({
      ready: false,
      missing: ['source'],
    });

    await harness.sourceFiles.save(
      {
        id: 'src-1',
        name: 'source.txt',
        extension: '.txt',
        size: 12,
        uploadedAt: '2026-12-29T00:00:00.000Z',
      },
      'source text',
    );
    await harness.settings.setActiveSourceId('missing-source');
    await harness.settings.setActiveModelId('missing-model');
    expect(await harness.fillRequests.getReadiness()).toEqual({
      ready: false,
      missing: ['source', 'model'],
    });

    await harness.settings.setActiveSourceId('src-1');
    expect(await harness.fillRequests.getReadiness()).toEqual({
      ready: false,
      missing: ['model'],
    });
  });

  it('returns a sanitized bootstrap-safe readiness response through the message router', async () => {
    const harness = createHarness();
    const profile = await harness.profiles.saveProfile({
      name: 'Top Secret Profile',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'secret-key-value',
    });
    await harness.sourceFiles.save(
      {
        id: 'src-1',
        name: 'private-source.txt',
        extension: '.txt',
        size: 12,
        uploadedAt: '2026-12-29T00:00:00.000Z',
      },
      'private source text',
    );
    await harness.settings.setActiveSourceId('src-1');
    await harness.settings.setActiveModelId(profile.id);

    const response = await harness.router.handle({ type: 'getFillReadiness' });
    expect(response).toEqual({ ok: true, data: { ready: true, missing: [] } });
    expect(Object.keys(expectReadiness(response)).sort()).toEqual(['missing', 'ready']);
    const serialized = JSON.stringify(response);
    expect(serialized).not.toContain('secret-key-value');
    expect(serialized).not.toContain('private source text');
    expect(serialized).not.toContain('private-source.txt');
    expect(serialized).not.toContain('Top Secret Profile');
  });
});
