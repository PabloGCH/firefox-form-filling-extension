import type { SourceFileMetadata } from './contracts';
import type { StorageAreaLike } from './StorageArea';

export const SOURCE_FILES_METADATA_KEY = 'sourceFiles';
export const SOURCE_FILES_CONTENT_KEY = 'sourceContents';

type StoredContents = Record<string, string>;

export class SourceFileRepository {
  constructor(private readonly storage: StorageAreaLike) {}

  async save(metadata: SourceFileMetadata, text: string): Promise<void> {
    if (typeof text !== 'string') {
      throw new Error('Source file content must be a string.');
    }
    const stored = await this.storage.get([
      SOURCE_FILES_METADATA_KEY,
      SOURCE_FILES_CONTENT_KEY,
    ]);
    const files = parseMetadataList(stored[SOURCE_FILES_METADATA_KEY]);
    const contents = parseContents(stored[SOURCE_FILES_CONTENT_KEY]);
    const nextFiles = [...files.filter((file) => file.id !== metadata.id), metadata];
    contents[metadata.id] = text;
    await this.storage.set({
      [SOURCE_FILES_METADATA_KEY]: nextFiles,
      [SOURCE_FILES_CONTENT_KEY]: contents,
    });
  }

  async list(): Promise<SourceFileMetadata[]> {
    const stored = await this.storage.get(SOURCE_FILES_METADATA_KEY);
    return parseMetadataList(stored[SOURCE_FILES_METADATA_KEY]).sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }

  async getContent(id: string): Promise<string | null> {
    const stored = await this.storage.get(SOURCE_FILES_CONTENT_KEY);
    const contents = parseContents(stored[SOURCE_FILES_CONTENT_KEY]);
    const text = contents[id];
    return typeof text === 'string' ? text : null;
  }

  async has(id: string): Promise<boolean> {
    const files = await this.list();
    return files.some((file) => file.id === id);
  }

  async delete(id: string): Promise<void> {
    const stored = await this.storage.get([
      SOURCE_FILES_METADATA_KEY,
      SOURCE_FILES_CONTENT_KEY,
    ]);
    const files = parseMetadataList(stored[SOURCE_FILES_METADATA_KEY]).filter(
      (file) => file.id !== id,
    );
    const contents = parseContents(stored[SOURCE_FILES_CONTENT_KEY]);
    delete contents[id];
    await this.storage.set({
      [SOURCE_FILES_METADATA_KEY]: files,
      [SOURCE_FILES_CONTENT_KEY]: contents,
    });
  }
}

function parseMetadataList(raw: unknown): SourceFileMetadata[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const files: SourceFileMetadata[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const record = item as Record<string, unknown>;
    if (
      typeof record.id !== 'string' ||
      typeof record.name !== 'string' ||
      typeof record.extension !== 'string' ||
      typeof record.size !== 'number' ||
      !Number.isFinite(record.size) ||
      typeof record.uploadedAt !== 'string'
    ) {
      continue;
    }
    files.push({
      id: record.id,
      name: record.name,
      extension: record.extension,
      size: record.size,
      uploadedAt: record.uploadedAt,
    });
  }
  return files;
}

function parseContents(raw: unknown): StoredContents {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {};
  }
  const contents: StoredContents = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string') {
      contents[id] = value;
    }
  }
  return contents;
}
