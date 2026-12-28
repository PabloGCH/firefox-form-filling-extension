import { describe, expect, it } from 'vitest';
import type { SourceFileMetadata } from '../../src/shared/contracts';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import {
  SOURCE_FILES_CONTENT_KEY,
  SOURCE_FILES_METADATA_KEY,
  SourceFileRepository,
} from '../../src/shared/SourceFileRepository';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

class CountingStorage extends MemoryStorageArea {
  setCalls = 0;

  override async set(items: Record<string, unknown>): Promise<void> {
    this.setCalls += 1;
    await super.set(items);
  }
}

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

function metadata(id: string, name: string): SourceFileMetadata {
  return {
    id,
    name,
    extension: name.slice(name.lastIndexOf('.')),
    size: 12,
    uploadedAt: '2026-12-28T00:00:00.000Z',
  };
}

describe('SettingsRepository', () => {
  it('defaults to no active source or model and persists values across instances', async () => {
    const storage = new MemoryStorageArea();
    const settings = new SettingsRepository(storage);
    expect(await settings.get()).toEqual({ activeSourceId: null, activeModelId: null });

    await settings.setActiveSourceId('file-1');
    await settings.setActiveModelId('model-1');

    const reopened = new SettingsRepository(storage);
    expect(await reopened.getActiveSourceId()).toBe('file-1');
    expect(await reopened.getActiveModelId()).toBe('model-1');

    await reopened.setActiveModelId(null);
    expect(await settings.getActiveSourceId()).toBe('file-1');
    expect(await settings.getActiveModelId()).toBeNull();
  });

  it('ignores malformed stored settings', async () => {
    const storage = new MemoryStorageArea();
    storage.data.settings = { activeSourceId: 42, activeModelId: {} };
    const settings = new SettingsRepository(storage);
    expect(await settings.get()).toEqual({ activeSourceId: null, activeModelId: null });
  });

  it('reconciles a missing active source by resetting it to null', async () => {
    const storage = new MemoryStorageArea();
    const settings = new SettingsRepository(storage);
    await settings.setActiveSourceId('kept');
    await settings.setActiveModelId('model-1');

    expect(await settings.reconcileActiveSource(['kept', 'other'])).toBe('kept');
    expect(await settings.getActiveSourceId()).toBe('kept');

    expect(await settings.reconcileActiveSource(['other'])).toBeNull();
    expect(await settings.getActiveSourceId()).toBeNull();
    expect(await settings.getActiveModelId()).toBe('model-1');
    expect(storage.data.settings).toEqual({ activeSourceId: null, activeModelId: 'model-1' });
  });

  it('reconciles a missing active model by resetting it to null', async () => {
    const storage = new MemoryStorageArea();
    const settings = new SettingsRepository(storage);
    await settings.setActiveModelId('missing');

    expect(await settings.reconcileActiveModel([])).toBeNull();
    expect(await settings.getActiveModelId()).toBeNull();
  });
});

describe('SourceFileRepository', () => {
  it('writes metadata and content together in one storage operation and lists metadata only', async () => {
    const storage = new CountingStorage();
    const repo = new SourceFileRepository(storage);
    const first = metadata('f1', 'b-notes.txt');
    const second = metadata('f2', 'a-form.md');

    await repo.save(first, 'first content');
    expect(storage.setCalls).toBe(1);
    await repo.save(second, 'second content');
    expect(storage.setCalls).toBe(2);
    expect(Object.keys(storage.data).sort()).toEqual([
      SOURCE_FILES_CONTENT_KEY,
      SOURCE_FILES_METADATA_KEY,
    ]);

    const files = await repo.list();
    expect(files).toEqual([second, first]);
    for (const file of files) {
      expect(Object.keys(file).sort()).toEqual(
        ['extension', 'id', 'name', 'size', 'uploadedAt'].sort(),
      );
    }
    expect(JSON.stringify(files)).not.toContain('content');
    expect(await repo.getContent('f1')).toBe('first content');
    expect(await repo.getContent('f2')).toBe('second content');
    expect(await repo.getContent('missing')).toBeNull();
    expect(await repo.has('f1')).toBe(true);
    expect(await repo.has('missing')).toBe(false);
  });

  it('keeps metadata and content consistent when a storage write fails', async () => {
    const storage = new FailingStorage();
    const repo = new SourceFileRepository(storage);
    await repo.save(metadata('f1', 'kept.txt'), 'kept content');

    storage.failNextSet = true;
    await expect(repo.save(metadata('f2', 'broken.txt'), 'new content')).rejects.toThrow(
      'Quota exceeded',
    );
    expect(await repo.list()).toEqual([metadata('f1', 'kept.txt')]);
    expect(await repo.getContent('f1')).toBe('kept content');
    expect(await repo.getContent('f2')).toBeNull();
  });

  it('deletes metadata and content together and shares storage between instances', async () => {
    const storage = new MemoryStorageArea();
    const repo = new SourceFileRepository(storage);
    await repo.save(metadata('f1', 'first.txt'), 'first content');
    await repo.save(metadata('f2', 'second.txt'), 'second content');

    await repo.delete('f1');
    expect(await repo.list()).toEqual([metadata('f2', 'second.txt')]);
    expect(await repo.getContent('f1')).toBeNull();

    const reopened = new SourceFileRepository(storage);
    expect(await reopened.list()).toEqual([metadata('f2', 'second.txt')]);
    expect(await reopened.getContent('f2')).toBe('second content');
  });
});
