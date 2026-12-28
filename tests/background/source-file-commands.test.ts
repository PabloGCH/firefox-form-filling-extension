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

function setupRouter() {
  const local = new MemoryStorageArea();
  const session = new MemoryStorageArea();
  const settings = new SettingsRepository(local);
  const profiles = new ProfileService(local, settings);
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
  return { local, session, settings, sourceFiles, router };
}

function expectBootstrap(response: BackgroundResponse<unknown>): BootstrapData {
  if (!response.ok) {
    throw new Error(`Expected ok response, got ${response.error.code}`);
  }
  return response.data as BootstrapData;
}

describe('MessageRouter source file commands', () => {
  it('saves and deletes source files without exposing source text in bootstrap responses', async () => {
    const harness = setupRouter();
    const text = 'Secret source text for fill only';

    const saved = expectBootstrap(
      await harness.router.handle({
        type: 'saveSourceFile',
        name: 'details.txt',
        content: text,
      }),
    );
    expect(saved.files).toHaveLength(1);
    expect(saved.activeSourceId).toBe(saved.files[0].id);
    expect(saved.files[0]).toMatchObject({
      name: 'details.txt',
      extension: '.txt',
      size: new TextEncoder().encode(text).byteLength,
    });
    expect(JSON.stringify(saved)).not.toContain(text);
    expect(JSON.stringify(harness.local.data)).not.toContain(text);
    expect(await harness.sourceFiles.getContent(saved.files[0].id)).toBe(text);

    const deleted = expectBootstrap(
      await harness.router.handle({
        type: 'deleteSourceFile',
        sourceId: saved.files[0].id,
      }),
    );
    expect(deleted.files).toEqual([]);
    expect(deleted.activeSourceId).toBeNull();
    expect(await harness.sourceFiles.getContent(saved.files[0].id)).toBeNull();
  });

  it('returns typed errors for invalid source requests and unknown ids', async () => {
    const harness = setupRouter();
    expect(
      await harness.router.handle({ type: 'saveSourceFile', name: 'bad.exe', content: 'x' }),
    ).toMatchObject({
      ok: false,
      error: { code: 'validation', fieldErrors: { name: expect.any(String) } },
    });
    expect(await harness.router.handle({ type: 'deleteSourceFile', sourceId: 'missing' })).toMatchObject({
      ok: false,
      error: { code: 'not-found' },
    });
    for (const badRequest of [
      { type: 'saveSourceFile', name: 'a.txt' },
      { type: 'saveSourceFile', name: 42, content: 'x' },
      { type: 'deleteSourceFile', sourceId: 7 },
    ]) {
      expect(await harness.router.handle(badRequest)).toMatchObject({
        ok: false,
        error: { code: 'invalid-request' },
      });
    }
  });
});
