import type { StorageAreaLike } from './StorageArea';

export interface AppSettings {
  activeSourceId: string | null;
  activeModelId: string | null;
}

const SETTINGS_KEY = 'settings';

const DEFAULT_SETTINGS: AppSettings = {
  activeSourceId: null,
  activeModelId: null,
};

export class SettingsRepository {
  constructor(
    private readonly storage: StorageAreaLike,
    readonly key: string = SETTINGS_KEY,
  ) {}

  async get(): Promise<AppSettings> {
    const stored = await this.storage.get(this.key);
    return this.normalize(stored[this.key]);
  }

  async getActiveSourceId(): Promise<string | null> {
    return (await this.get()).activeSourceId;
  }

  async setActiveSourceId(activeSourceId: string | null): Promise<void> {
    const current = await this.get();
    await this.write({ ...current, activeSourceId });
  }

  async getActiveModelId(): Promise<string | null> {
    return (await this.get()).activeModelId;
  }

  async setActiveModelId(activeModelId: string | null): Promise<void> {
    const current = await this.get();
    await this.write({ ...current, activeModelId });
  }

  async reconcileActiveSource(availableIds: Iterable<string>): Promise<string | null> {
    const current = await this.get();
    if (current.activeSourceId === null) {
      return null;
    }
    const available = new Set(availableIds);
    if (available.has(current.activeSourceId)) {
      return current.activeSourceId;
    }
    await this.write({ ...current, activeSourceId: null });
    return null;
  }

  async reconcileActiveModel(availableIds: Iterable<string>): Promise<string | null> {
    const current = await this.get();
    if (current.activeModelId === null) {
      return null;
    }
    const available = new Set(availableIds);
    if (available.has(current.activeModelId)) {
      return current.activeModelId;
    }
    await this.write({ ...current, activeModelId: null });
    return null;
  }

  private async write(settings: AppSettings): Promise<void> {
    await this.storage.set({ [this.key]: settings });
  }

  private normalize(raw: unknown): AppSettings {
    if (typeof raw !== 'object' || raw === null) {
      return { ...DEFAULT_SETTINGS };
    }
    const record = raw as Record<string, unknown>;
    return {
      activeSourceId:
        typeof record.activeSourceId === 'string' ? record.activeSourceId : null,
      activeModelId: typeof record.activeModelId === 'string' ? record.activeModelId : null,
    };
  }
}
