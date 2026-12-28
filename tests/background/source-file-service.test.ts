import { describe, expect, it } from 'vitest';
import { SourceFileService } from '../../src/background/SourceFileService';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { SourceFileRepository } from '../../src/shared/SourceFileRepository';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

function createHarness() {
  const local = new MemoryStorageArea();
  const session = new MemoryStorageArea();
  const settings = new SettingsRepository(local);
  const sourceFiles = new SourceFileRepository(session);
  let nextId = 1;
  const service = new SourceFileService({
    settings,
    sourceFiles,
    idGenerator: () => `source-${nextId++}`,
    now: () => '2026-12-28T12:00:00.000Z',
  });
  return { local, session, settings, sourceFiles, service };
}

describe('SourceFileService', () => {
  it('validates and stores source metadata and content in session storage as active', async () => {
    const { settings, sourceFiles, service } = createHarness();
    const text = 'Ada Lovelace\nEmail: ada@example.com';

    await service.saveSourceFile('details.md', text);

    expect(await settings.getActiveSourceId()).toBe('source-1');
    expect(await sourceFiles.list()).toEqual([
      {
        id: 'source-1',
        name: 'details.md',
        extension: '.md',
        size: new TextEncoder().encode(text).byteLength,
        uploadedAt: '2026-12-28T12:00:00.000Z',
      },
    ]);
    expect(await sourceFiles.getContent('source-1')).toBe(text);
  });

  it('rejects unsupported and oversized source files without saving or changing active source', async () => {
    const { settings, sourceFiles, service } = createHarness();
    await settings.setActiveSourceId('existing');

    await expect(service.saveSourceFile('script.exe', 'data')).rejects.toMatchObject({
      code: 'validation',
      fieldErrors: { name: expect.stringContaining('Unsupported file type') },
    });
    await expect(
      service.saveSourceFile('large.txt', 'x'.repeat(1024 * 1024 + 1)),
    ).rejects.toMatchObject({
      code: 'validation',
      fieldErrors: { size: expect.stringContaining('1 MiB') },
    });

    expect(await settings.getActiveSourceId()).toBe('existing');
    expect(await sourceFiles.list()).toEqual([]);
  });

  it('deletes active and non-active files with the right active-source behavior', async () => {
    const { settings, sourceFiles, service } = createHarness();
    await service.saveSourceFile('first.txt', 'first');
    await service.saveSourceFile('second.txt', 'second');
    await settings.setActiveSourceId('source-1');

    await service.deleteSourceFile('source-2');
    expect(await settings.getActiveSourceId()).toBe('source-1');
    expect(await sourceFiles.getContent('source-2')).toBeNull();

    await service.deleteSourceFile('source-1');
    expect(await settings.getActiveSourceId()).toBeNull();
    expect(await sourceFiles.list()).toEqual([]);
    expect(await sourceFiles.getContent('source-1')).toBeNull();

    await expect(service.deleteSourceFile('missing')).rejects.toMatchObject({
      code: 'not-found',
    });
  });

  it('reports quota/storage failures without leaving an active or rollback-inconsistent file', async () => {
    class FailingStorage extends MemoryStorageArea {
      failNextSet = false;

      override async set(items: Record<string, unknown>): Promise<void> {
        if (this.failNextSet) {
          this.failNextSet = false;
          throw new Error('Quota exceeded');
        }
        await super.set(items);
      }
    }

    const local = new MemoryStorageArea();
    const session = new FailingStorage();
    const settings = new SettingsRepository(local);
    await settings.setActiveSourceId('existing');
    const sourceFiles = new SourceFileRepository(session);
    const service = new SourceFileService({ settings, sourceFiles });

    session.failNextSet = true;
    await expect(service.saveSourceFile('notes.txt', 'content')).rejects.toMatchObject({
      code: 'storage',
      message: expect.stringContaining('Session storage'),
    });
    expect(await settings.getActiveSourceId()).toBe('existing');
    expect(await sourceFiles.list()).toEqual([]);

    const rollbackSession = new MemoryStorageArea();
    const rollbackFiles = new SourceFileRepository(rollbackSession);
    const failingSettings = {
      getActiveSourceId: async () => 'existing',
      setActiveSourceId: async () => {
        throw new Error('settings write failed');
      },
    };
    const rollbackService = new SourceFileService({
      settings: failingSettings,
      sourceFiles: rollbackFiles,
    });
    await expect(rollbackService.saveSourceFile('notes.txt', 'content')).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await rollbackFiles.list()).toEqual([]);
    expect(await rollbackFiles.getContent('source-1')).toBeNull();
  });
});
