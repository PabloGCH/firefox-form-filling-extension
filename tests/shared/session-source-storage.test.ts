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

function setup(local: MemoryStorageArea, session: MemoryStorageArea) {
  const settings = new SettingsRepository(local);
  const profiles = new ProfileService(local, settings);
  const sourceFiles = new SourceFileRepository(session);
  const sourceFileService = new SourceFileService({ settings, sourceFiles });
  const fillRequests = new FillRequestService({
    settings,
    profiles,
    sourceFiles,
    clientFactory: new ModelClientFactory({ fetchImpl: new FetchMock().fetch }),
  });
  const router = new MessageRouter({
    settings,
    profiles,
    sourceFiles,
    sourceFileService,
    fillRequests,
  });
  return { settings, sourceFiles, router };
}

function expectBootstrap(response: BackgroundResponse<unknown>): BootstrapData {
  if (!response.ok) {
    throw new Error(`Expected ok response, got ${response.error.code}`);
  }
  return response.data as BootstrapData;
}

describe('session source storage', () => {
  it('persists files across extension context reopen with the same session storage', async () => {
    const local = new MemoryStorageArea();
    const session = new MemoryStorageArea();
    const text = 'Session-only source text';
    const first = setup(local, session);
    const saved = expectBootstrap(
      await first.router.handle({
        type: 'saveSourceFile',
        name: 'notes.txt',
        content: text,
      }),
    );
    const sourceId = saved.files[0].id;

    const reopened = setup(local, session);
    const bootstrap = expectBootstrap(await reopened.router.handle({ type: 'getBootstrap' }));
    expect(bootstrap.files).toEqual(saved.files);
    expect(bootstrap.activeSourceId).toBe(sourceId);
    expect(JSON.stringify(bootstrap)).not.toContain(text);
    expect(JSON.stringify(local.data)).not.toContain(text);
    expect(await reopened.sourceFiles.getContent(sourceId)).toBe(text);
  });

  it('clears files when a new empty session storage replaces the previous session', async () => {
    const local = new MemoryStorageArea();
    const firstSession = new MemoryStorageArea();
    const first = setup(local, firstSession);
    expectBootstrap(
      await first.router.handle({
        type: 'saveSourceFile',
        name: 'notes.md',
        content: 'cleared on restart',
      }),
    );
    expect(await first.settings.getActiveSourceId()).toBeTypeOf('string');

    const restartedSession = new MemoryStorageArea();
    const restarted = setup(local, restartedSession);
    const bootstrap = expectBootstrap(await restarted.router.handle({ type: 'getBootstrap' }));
    expect(bootstrap.files).toEqual([]);
    expect(bootstrap.activeSourceId).toBeNull();
    expect(await restarted.settings.getActiveSourceId()).toBeNull();
    expect(JSON.stringify(restartedSession.data)).not.toContain('cleared on restart');
  });

  it('removes files from session storage when deleted', async () => {
    const local = new MemoryStorageArea();
    const session = new MemoryStorageArea();
    const context = setup(local, session);
    const first = expectBootstrap(
      await context.router.handle({
        type: 'saveSourceFile',
        name: 'first.txt',
        content: 'first text',
      }),
    );
    const second = expectBootstrap(
      await context.router.handle({
        type: 'saveSourceFile',
        name: 'second.txt',
        content: 'second text',
      }),
    );
    const firstId = first.activeSourceId!;
    const secondId = second.activeSourceId!;
    await context.settings.setActiveSourceId(secondId);
    expect(first.files).toHaveLength(1);

    await context.router.handle({
      type: 'deleteSourceFile',
      sourceId: firstId,
    });
    expect(await context.sourceFiles.getContent(firstId)).toBeNull();
    expect(await context.settings.getActiveSourceId()).toBe(secondId);
    expect(JSON.stringify(session.data)).not.toContain('first text');

    await context.router.handle({
      type: 'deleteSourceFile',
      sourceId: secondId,
    });
    expect(await context.settings.getActiveSourceId()).toBeNull();
    expect(JSON.stringify(session.data)).not.toContain('second text');
  });
});
