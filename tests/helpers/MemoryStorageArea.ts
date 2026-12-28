import type { StorageAreaLike } from '../../src/shared/StorageArea';

export class MemoryStorageArea implements StorageAreaLike {
  readonly data: Record<string, unknown> = {};

  async get(keys: string | string[]): Promise<Record<string, unknown>> {
    const requested = Array.isArray(keys) ? keys : [keys];
    const result: Record<string, unknown> = {};
    for (const key of requested) {
      if (key in this.data) {
        result[key] = structuredClone(this.data[key]);
      }
    }
    return result;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    for (const [key, value] of Object.entries(items)) {
      this.data[key] = structuredClone(value);
    }
  }
}
