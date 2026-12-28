import { describe, expect, it } from 'vitest';
import { FillRequestService } from '../../src/background/FillRequestService';
import { MessageRouter } from '../../src/background/MessageRouter';
import { ModelClientFactory } from '../../src/background/ModelClientFactory';
import { ProfileService } from '../../src/background/ProfileService';
import { SourceFileService } from '../../src/background/SourceFileService';
import type { BackgroundResponse, BootstrapData, FieldDescriptor } from '../../src/shared/contracts';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { SourceFileRepository } from '../../src/shared/SourceFileRepository';
import { FetchMock, jsonResponse } from '../helpers/FetchMock';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

const fields: FieldDescriptor[] = [
  { fieldId: 'f1', kind: 'text', label: 'Full name', required: true },
];

function expectBootstrap(response: BackgroundResponse<unknown>): BootstrapData {
  if (!response.ok) {
    throw new Error(`Expected ok response, got ${response.error.code}`);
  }
  return response.data as BootstrapData;
}

describe('MessageRouter fill command', () => {
  it('routes fill requests through background services and wraps failures', async () => {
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

    await sourceFiles.save(
      {
        id: 'src-1',
        name: 'applicant.txt',
        extension: '.txt',
        size: 14,
        uploadedAt: '2026-12-28T00:00:00.000Z',
      },
      'Applicant: Ada',
    );
    await settings.setActiveSourceId('src-1');

    const bootstrap = expectBootstrap(await router.handle({ type: 'getBootstrap' }));
    expect(bootstrap.files).toHaveLength(1);
    expect(bootstrap.files[0]).toMatchObject({ id: 'src-1', name: 'applicant.txt' });
    expect(JSON.stringify(bootstrap)).not.toContain('Applicant: Ada');

    const saved = expectBootstrap(
      await router.handle({
        type: 'saveProfile',
        input: {
          name: 'Local model',
          provider: 'openai-compatible',
          modelId: 'llama3.2',
          baseUrl: 'http://localhost:11434/v1',
        },
      }),
    );
    await settings.setActiveModelId(saved.profiles[0].id);
    fetchMock.handler = async () =>
      jsonResponse({
        choices: [{ message: { content: '{"fills":[{"fieldId":"f1","value":"Ada"}]}' } }],
      });

    expect(await router.handle({ type: 'generateFills', fields })).toEqual({
      ok: true,
      data: [{ fieldId: 'f1', value: 'Ada' }],
    });
    expect(fetchMock.calls).toHaveLength(1);
    expect(fetchMock.calls[0].url).toBe('http://localhost:11434/v1/chat/completions');

    await settings.setActiveSourceId(null);
    expect(await router.handle({ type: 'generateFills', fields })).toMatchObject({
      ok: false,
      error: { code: 'not-configured' },
    });
  });
});
