import type { StorageAreaLike } from '../shared/StorageArea';
import { SettingsRepository } from '../shared/SettingsRepository';
import { SourceFileRepository } from '../shared/SourceFileRepository';
import { FillRequestService } from './FillRequestService';
import { MessageRouter } from './MessageRouter';
import { ModelClientFactory } from './ModelClientFactory';
import { ProfileService } from './ProfileService';
import { SourceFileService } from './SourceFileService';

export interface BackgroundBrowserApi {
  storage: {
    local: {
      get(keys: string | string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    session: {
      get(keys: string | string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
  runtime: {
    onMessage: {
      addListener(listener: (message: unknown) => Promise<unknown> | void): void;
    };
  };
}

export function installBackground(api: BackgroundBrowserApi): MessageRouter {
  const localStorage: StorageAreaLike = {
    get: (keys) => api.storage.local.get(keys),
    set: (items) => api.storage.local.set(items),
  };
  const sessionStorage: StorageAreaLike = {
    get: (keys) => api.storage.session.get(keys),
    set: (items) => api.storage.session.set(items),
  };
  const settings = new SettingsRepository(localStorage);
  const profiles = new ProfileService(localStorage, settings);
  const sourceFiles = new SourceFileRepository(sessionStorage);
  const sourceFileService = new SourceFileService({ settings, sourceFiles });
  const clientFactory = new ModelClientFactory();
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
  api.runtime.onMessage.addListener((message: unknown) => router.handle(message));
  return router;
}

if (typeof browser !== 'undefined') {
  installBackground(browser);
}
